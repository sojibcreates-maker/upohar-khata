package com.upohar.khata;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.hardware.biometrics.BiometricManager;
import android.hardware.fingerprint.FingerprintManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** v2.5 native helpers: entry photos (app-private files), encrypted auto backups in Download/UpoharKhata/AutoBackup,
 *  biometric availability. No network, public APIs only. */
final class V25Native {
    private V25Native() {}
    static final String AB_DIR = "UpoharKhata/AutoBackup";
    static final String AB_PREFIX = "UpoharKhata_auto_";
    private static final Charset UTF8 = Charset.forName("UTF-8");

    /* ---------------- photos: filesDir/photos/<id>.jpg ---------------- */
    private static File photoFile(Context c, String id) {
        String safe = id == null ? "" : id.replaceAll("[^A-Za-z0-9_\\-]", "");
        if (safe.isEmpty()) return null;
        File d = new File(c.getFilesDir(), "photos");
        if (!d.isDirectory()) //noinspection ResultOfMethodCallIgnored
            d.mkdirs();
        return new File(d, safe + ".jpg");
    }
    static boolean photoPut(Context c, String id, String b64) {
        try {
            File f = photoFile(c, id); if (f == null) return false;
            byte[] b = Base64.decode(b64, Base64.DEFAULT);
            if (b.length == 0 || b.length > 6 * 1024 * 1024) return false;
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(b); }
            return true;
        } catch (Throwable t) { CrashLog.diag(c, "photoPut", t); return false; }
    }
    static String photoGet(Context c, String id) {
        try {
            File f = photoFile(c, id); if (f == null || !f.isFile()) return "";
            return "data:image/jpeg;base64," + Base64.encodeToString(readAll(new FileInputStream(f)), Base64.NO_WRAP);
        } catch (Throwable t) { return ""; }
    }
    static void photoDel(Context c, String id) { try { File f = photoFile(c, id); if (f != null) //noinspection ResultOfMethodCallIgnored
        f.delete(); } catch (Throwable ignored) {} }

    static byte[] readAll(InputStream in) throws Exception {
        try (InputStream i = in; ByteArrayOutputStream bo = new ByteArrayOutputStream()) {
            byte[] buf = new byte[32768]; int n; while ((n = i.read(buf)) > 0) bo.write(buf, 0, n); return bo.toByteArray();
        }
    }

    /* ---------------- biometric availability ---------------- */
    @SuppressWarnings("deprecation")
    static String bioState(Context c) {
        try {
            if (Build.VERSION.SDK_INT < 28) return "old";
            if (Build.VERSION.SDK_INT >= 29) {
                BiometricManager bm = c.getSystemService(BiometricManager.class);
                if (bm == null) return "nohw";
                int r = Build.VERSION.SDK_INT >= 30 ? bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) : bm.canAuthenticate();
                if (r == BiometricManager.BIOMETRIC_SUCCESS) return "ok";
                if (r == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) return "none_enrolled";
                if (r == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE || r == BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE) return "nohw";
                return "nohw";
            }
            if (!c.getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)) return "nohw";
            FingerprintManager fm = c.getSystemService(FingerprintManager.class);
            if (fm == null || !fm.isHardwareDetected()) return "nohw";
            return fm.hasEnrolledFingerprints() ? "ok" : "none_enrolled";
        } catch (Throwable t) { return "nohw"; }
    }

    /* ---------------- auto backup ---------------- */
    static String folderLabel() { return Environment.DIRECTORY_DOWNLOADS + "/" + AB_DIR; }

    /** Writes the (already encrypted) backup text and keeps only the newest {@code keep}. Worker thread. */
    static JSONObject autoBackupSave(Context c, String name, String content, int keep) {
        JSONObject o = new JSONObject();
        try {
            String safe = MainActivity.sanitizeName(name, ".ukb");
            byte[] bytes = content.getBytes(UTF8);
            String path;
            if (Build.VERSION.SDK_INT >= 29) {
                ContentResolver cr = c.getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
                v.put(MediaStore.MediaColumns.MIME_TYPE, "application/octet-stream");
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, folderLabel());
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri uri = cr.insert(MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
                if (uri == null) throw new Exception("insert null");
                try (OutputStream os = cr.openOutputStream(uri, "w")) { if (os == null) throw new Exception("stream null"); os.write(bytes); }
                catch (Exception e) { try { cr.delete(uri, null, null); } catch (Throwable ignored) {} throw e; }
                ContentValues d = new ContentValues(); d.put(MediaStore.MediaColumns.IS_PENDING, 0); cr.update(uri, d, null, null);
                path = folderLabel() + "/" + safe;
            } else {
                File dir = legacyDir(); if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("mkdir " + dir);
                File f = new File(dir, safe);
                try (FileOutputStream fo = new FileOutputStream(f)) { fo.write(bytes); }
                try { MediaScannerConnection.scanFile(c.getApplicationContext(), new String[]{f.getAbsolutePath()}, null, null); } catch (Throwable ignored) {}
                path = folderLabel() + "/" + f.getName();
            }
            int removed = prune(c, Math.max(1, keep));
            o.put("ok", true); o.put("name", safe); o.put("path", path); o.put("removed", removed);
        } catch (Throwable t) {
            CrashLog.diag(c, "autoBackupSave", t);
            try { o.put("ok", false); o.put("error", t.toString()); } catch (Throwable ignored) {}
        }
        return o;
    }

    @SuppressWarnings("deprecation")
    private static File legacyDir() { return new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), AB_DIR); }

    static final class Item { String name; long time, size; Uri uri; File file; }

    static List<Item> list(Context c) {
        List<Item> out = new ArrayList<>();
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                Uri col = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                String sel = MediaStore.MediaColumns.RELATIVE_PATH + " LIKE ? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?";
                try (Cursor cu = c.getContentResolver().query(col, new String[]{MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.DATE_MODIFIED, MediaStore.MediaColumns.SIZE},
                        sel, new String[]{"%" + AB_DIR + "%", AB_PREFIX + "%"}, null)) {
                    while (cu != null && cu.moveToNext()) {
                        Item it = new Item(); it.uri = ContentUris.withAppendedId(col, cu.getLong(0)); it.name = cu.getString(1); it.time = cu.getLong(2) * 1000L; it.size = cu.getLong(3); out.add(it);
                    }
                }
            } else {
                File[] fs = legacyDir().listFiles();
                if (fs != null) for (File f : fs) if (f.getName().startsWith(AB_PREFIX)) { Item it = new Item(); it.file = f; it.name = f.getName(); it.time = f.lastModified(); it.size = f.length(); out.add(it); }
            }
        } catch (Throwable t) { CrashLog.diag(c, "autoBackupList", t); }
        Collections.sort(out, (a, b) -> b.name.compareTo(a.name));   // names carry yyyyMMdd_HHmm → newest first
        return out;
    }

    static int prune(Context c, int keep) {
        List<Item> l = list(c); int n = 0;
        for (int i = keep; i < l.size(); i++) {
            Item it = l.get(i);
            try { if (it.uri != null) { if (c.getContentResolver().delete(it.uri, null, null) > 0) n++; } else if (it.file != null && it.file.delete()) n++; }
            catch (Throwable t) { CrashLog.diag(c, "prune " + it.name, t); }
        }
        return n;
    }

    static String listJson(Context c) {
        JSONArray a = new JSONArray();
        for (Item it : list(c)) { try { a.put(new JSONObject().put("name", it.name).put("time", it.time).put("size", it.size)); } catch (Throwable ignored) {} }
        return a.toString();
    }

    static String read(Context c, String name) {
        for (Item it : list(c)) {
            if (!it.name.equals(name)) continue;
            try { return new String(readAll(it.uri != null ? c.getContentResolver().openInputStream(it.uri) : new FileInputStream(it.file)), UTF8); }
            catch (Throwable t) { CrashLog.diag(c, "autoBackupRead", t); return ""; }
        }
        return "";
    }
}
