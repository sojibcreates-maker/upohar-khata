package com.upohar.khata;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.ClipData;
import android.hardware.biometrics.BiometricPrompt;
import android.os.CancellationSignal;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.ContactsContract;
import android.provider.MediaStore;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.Charset;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.concurrent.ConcurrentHashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * v2.3 crash-hardening rules followed everywhere in this class:
 *  - @JavascriptInterface methods run on the "JavaBridge" thread: their whole body is in try/catch(Throwable) and
 *    every WebView / View / Dialog / Toast / startActivity call is posted to the main thread (onUi()).
 *  - Every main-thread runnable that can throw is wrapped (onUi() catches and logs) — an exception there would
 *    otherwise kill the process.
 *  - WebView renderer death is handled (onRenderProcessGone) for every WebView the app creates; unhandled, Android
 *    8+ kills the whole app ("Render process's crash wasn't handled by all associated webviews").
 *  - No WebView.saveState into the instance-state Bundle (TransactionTooLargeException in onStop when another app
 *    — e.g. a PDF viewer — comes to the front). The app's data lives in localStorage; the page is reloaded.
 *  - Files are shared only as FileProvider content:// Uris of cache/shared/ (covered by res/xml/file_paths.xml).
 */
public class MainActivity extends Activity {
    private static final String AUTH = "com.upohar.khata.fileprovider";
    private static final String HOME_URL = "file:///android_asset/web/index.html";
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private File cameraFile;               // v2.5: ACTION_IMAGE_CAPTURE target (cache/shared)
    private CancellationSignal bioCancel;
    private static final int REQ_FILE = 41;
    private static final int REQ_PERM = 42;
    private static final int REQ_CONTACT = 43;
    private static final int REQ_VOICE = 44;
    private static final int REQ_NOTIF = 45;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private PdfJob pdfJob;              // the PDF being made right now (null when idle)
    private WebView printWeb;           // kept alive while the system print dialog uses it
    private String lastReportHtml, lastReportName;
    private final Map<String, Saved> savedFiles = new ConcurrentHashMap<>();   // read from the JavaBridge thread too
    private String lastPdfId;
    private Runnable pendingGranted, pendingDenied;   // WRITE_EXTERNAL_STORAGE result (Android 7-9)
    private boolean pageReady = false;
    private boolean pendingOpenReminders = false;
    private volatile boolean destroyed = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        CrashLog.install(getApplication());   // also installed by App; harmless twice
        super.onCreate(null);                 // never restore a stale view-state bundle
        pendingOpenReminders = getIntent() != null && getIntent().getBooleanExtra("openReminders", false);
        web = buildMainWeb();
        setContentView(web);
        try { pruneCache(); } catch (Throwable ignored) {}
        web.loadUrl(HOME_URL);
        // v2.4: update check on start (max once per 6 h) + daily background job; result → window.onNativeUpdate(state)
        UpdateChecker.onAppStart(this, st -> js("onNativeUpdate", st));
    }

    private WebView buildMainWeb() {
        WebView w = new WebView(this);
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);   // file:///android_asset + the PDF page images in cache/shared (in-app viewer)
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(false);
        w.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                if (pendingOpenReminders) { pendingOpenReminders = false; main.postDelayed(() -> js("__openReminders", ""), 900); }
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url == null || url.startsWith("file://")) return false;
                try { startActivity(externalIntent(url)); } catch (Throwable ignored) {}
                return true;
            }
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                return onMainRendererGone(view, detail);
            }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) { try { fileCallback.onReceiveValue(null); } catch (Throwable ignored) {} }
                fileCallback = cb;
                cameraFile = null;
                boolean image = false;
                try { for (String a : params.getAcceptTypes()) if (a != null && a.startsWith("image")) image = true; } catch (Throwable ignored) {}
                // v2.5: photos on entries — camera (capture) or gallery (multiple)
                if (image && params.isCaptureEnabled()) {
                    try {
                        File f = new File(cacheDir(), "cam_" + System.currentTimeMillis() + ".jpg");
                        Uri out = providerUri(f);
                        Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        if (out != null && cam.resolveActivity(getPackageManager()) != null) {
                            cam.putExtra(MediaStore.EXTRA_OUTPUT, out);
                            cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            cameraFile = f;
                            startActivityForResult(cam, REQ_FILE);
                            return true;
                        }
                    } catch (Throwable e) { CrashLog.diag(MainActivity.this, "camera", e); cameraFile = null; }
                }
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(image ? "image/*" : "*/*");
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try { startActivityForResult(Intent.createChooser(i, image ? "ছবি" : "Backup"), REQ_FILE); }
                catch (Throwable e) { fileCallback = null; return false; }
                return true;
            }
        });
        w.addJavascriptInterface(new Bridge(), "Android");
        return w;
    }

    /** The shared WebView renderer died (OOM kill or crash). Return true for every WebView so the app survives. */
    private boolean onMainRendererGone(WebView view, RenderProcessGoneDetail detail) {
        boolean crashed = Build.VERSION.SDK_INT >= 26 && detail != null && detail.didCrash();
        CrashLog.diag(this, "WebView renderer gone (main, crashed=" + crashed + ")");
        if (pdfJob != null) failPdf(pdfJob, "render", "WebView renderer gone");
        if (view != web || destroyed) { safeDestroy(view); return true; }
        try {
            ViewGroup p = (ViewGroup) view.getParent();
            if (p != null) p.removeView(view);
        } catch (Throwable ignored) {}
        safeDestroy(view);
        web = null;
        pageReady = false;
        main.post(() -> {
            if (destroyed) return;
            try {
                web = buildMainWeb();
                setContentView(web);
                web.loadUrl(HOME_URL);
            } catch (Throwable t) { CrashLog.diag(this, "rebuild main WebView", t); recreate(); }
        });
        return true;
    }

    private static void safeDestroy(WebView w) {
        if (w == null) return;
        try { if (w.getParent() != null) ((ViewGroup) w.getParent()).removeView(w); } catch (Throwable ignored) {}
        try { w.stopLoading(); } catch (Throwable ignored) {}
        try { w.destroy(); } catch (Throwable ignored) {}
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        // v2.2 put web.saveState(out) here. That Bundle is sent to the system in onStop — i.e. exactly when the user
        // opens the PDF in another app — and a big one throws TransactionTooLargeException → crash. Nothing saved now.
        super.onSaveInstanceState(out);
        out.clear();
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        try { if (pdfJob != null) failPdf(pdfJob, "cancelled", "activity destroyed"); } catch (Throwable ignored) {}
        main.removeCallbacksAndMessages(null);
        if (fileCallback != null) { try { fileCallback.onReceiveValue(null); } catch (Throwable ignored) {} fileCallback = null; }
        safeDestroy(printWeb); printWeb = null;
        WebView w = web; web = null;
        safeDestroy(w);
        io.shutdown();
        super.onDestroy();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && intent.getBooleanExtra("openReminders", false)) {
            if (pageReady) js("__openReminders", ""); else pendingOpenReminders = true;
        }
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        js("__sysTheme", "");
    }

    /** Runs r on the main thread; an exception is logged, never thrown (it would kill the app). */
    private void onUi(final Runnable r) {
        Runnable safe = () -> {
            if (destroyed) return;
            try { r.run(); } catch (Throwable t) { CrashLog.diag(this, "ui task", t); }
        };
        if (Looper.myLooper() == Looper.getMainLooper()) safe.run(); else main.post(safe);
    }

    /** Calls window[fn](arg) on the UI thread if the page defines it. */
    private void js(final String fn, final String arg) {
        onUi(() -> { if (web != null) web.evaluateJavascript("window." + fn + "&&window." + fn + "(" + arg + ")", null); });
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        try {
            if (req == REQ_CONTACT) {
                if (res == RESULT_OK && data != null && data.getData() != null) {
                    try (Cursor c = getContentResolver().query(data.getData(), new String[]{ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER}, null, null, null)) {
                        if (c != null && c.moveToFirst()) {
                            JSONObject o = new JSONObject();
                            o.put("name", c.getString(0) == null ? "" : c.getString(0));
                            o.put("phone", c.getString(1) == null ? "" : c.getString(1));
                            js("onNativeContact", o.toString());
                        }
                    }
                }
                return;
            }
            if (req == REQ_VOICE) {
                ArrayList<String> r = (res == RESULT_OK && data != null) ? data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
                js("onNativeVoice", r == null ? "null" : new JSONArray(r).toString());
                return;
            }
            if (req == REQ_FILE) {
                ValueCallback<Uri[]> cb = fileCallback;
                fileCallback = null;
                if (cb != null) {
                    Uri[] r = null;
                    File cam = cameraFile; cameraFile = null;
                    if (cam != null) { if (res == RESULT_OK && cam.isFile() && cam.length() > 0) { Uri u = providerUri(cam); if (u != null) r = new Uri[]{u}; } }
                    else if (res == RESULT_OK && data != null && data.getClipData() != null) {
                        ClipData cd = data.getClipData(); r = new Uri[cd.getItemCount()];
                        for (int k = 0; k < r.length; k++) r[k] = cd.getItemAt(k).getUri();
                    } else if (res == RESULT_OK && data != null && data.getData() != null) r = new Uri[]{data.getData()};
                    cb.onReceiveValue(r);
                }
                return;
            }
        } catch (Throwable t) {
            CrashLog.diag(this, "onActivityResult " + req, t);
            if (req == REQ_CONTACT) toast("কন্টাক্ট পড়া যায়নি");
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        try {
            web.evaluateJavascript("(window.appBack?window.appBack():false)", value -> {
                if (!"true".equals(value) && !destroyed) { try { MainActivity.super.onBackPressed(); } catch (Throwable ignored) {} }
            });
        } catch (Throwable t) { super.onBackPressed(); }
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] p, int[] g) {
        if (req != REQ_PERM) return;
        Runnable ok = pendingGranted, no = pendingDenied;
        pendingGranted = null; pendingDenied = null;
        boolean granted = g != null && g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED;
        Runnable r = granted ? ok : no;
        if (r != null) onUi(r);
    }

    private void toast(final String m) { onUi(() -> Toast.makeText(this, m, Toast.LENGTH_SHORT).show()); }

    private static byte[] decode(String b64) {
        int c = b64.indexOf(',');
        if (b64.startsWith("data:") && c > 0) b64 = b64.substring(c + 1);
        return Base64.decode(b64, Base64.DEFAULT);
    }

    private File writeCache(String name, byte[] bytes) throws Exception {
        File f = new File(cacheDir(), sanitizeName(name, extOf(name)));
        try (FileOutputStream fo = new FileOutputStream(f)) { fo.write(bytes); }
        return f;
    }

    /** FileProvider Uri for a file in cache/shared/; null (logged) instead of IllegalArgumentException. */
    private Uri providerUri(File f) {
        try { return FileProvider.getUriForFile(this, AUTH, f); }
        catch (Throwable t) { CrashLog.diag(this, "FileProvider " + f, t); return null; }
    }

    private void shareFile(final File f, final String mime, final String text) {
        onUi(() -> {
            Uri uri = providerUri(f);
            if (uri == null) { toast("শেয়ার করা যায়নি"); return; }
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            if (text != null && text.length() > 0) send.putExtra(Intent.EXTRA_TEXT, text);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, "শেয়ার করুন");
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try { startActivity(chooser); } catch (Throwable e) { CrashLog.diag(this, "share", e); toast("শেয়ার করা যায়নি"); }
        });
    }

    /* =====================================================================================
     * File output. Only public APIs: offscreen (attached, hidden) WebView + View.draw into a Bitmap,
     * JPEG pages written by JpegPdfWriter, MediaStore (API 29+) / public Download dir (API 24-28),
     * FileProvider for open/share, PrintManager for printing. Every step reports to JS.
     * ===================================================================================== */

    /** A file the app produced: always a private cache copy (FileProvider, open/share), plus the public copy. */
    static final class Saved {
        String id, kind, name, mime, path;   // path shown to the user, e.g. Download/UpoharKhata/x.pdf
        File cache;                          // cache/shared/... (FileProvider)
        File pagesDir;                       // v2.3: cache/shared/pv_<id>/p<N>.jpg — the in-app viewer's pages
        int pages;
        Uri publicUri;                       // MediaStore uri on API 29+, null otherwise
        boolean savedPublic;
        String error;                        // why the public copy failed (if it did)
    }

    static final class PdfJob {
        String html, name, id;
        WebView web;
        int w, h, pages, page, quality;
        boolean softwareRetried, done, lowRes;
        Bitmap bmp;
        JpegPdfWriter writer;
        FileOutputStream fos;
        File out, pagesDir;
        Runnable watchdog;
    }

    /** A4 page at 200 dpi (v2.3, sharper print) and the 150 dpi fallback used after an OutOfMemoryError. */
    private static final int HI_W = 1654, HI_H = 2339, LO_W = 1240, LO_H = 1754;
    private static final float CSS_PAGE_W = 793.7f;   // 210 mm in CSS px

    private void jsObj(String fn, JSONObject o) { js(fn, o.toString()); }

    static String sanitizeName(String name, String ext) {
        String n = name == null ? "" : name;
        if (ext == null) ext = "";
        if (!ext.isEmpty() && n.toLowerCase(Locale.ROOT).endsWith(ext.toLowerCase(Locale.ROOT))) n = n.substring(0, n.length() - ext.length());
        n = n.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]+", "_").replaceAll("\\s+", " ").trim();
        while (n.startsWith(".")) n = n.substring(1);
        if (n.length() > 90) n = n.substring(0, 90).trim();
        if (n.isEmpty()) n = "UpoharKhata_" + new SimpleDateFormat("yyyyMMdd_HHmm", Locale.US).format(new Date());
        return n + ext;
    }

    private static String extOf(String name) {
        int i = name == null ? -1 : name.lastIndexOf('.');
        return i > 0 ? name.substring(i) : "";
    }

    /** cache/shared — the only directory file_paths.xml exposes. Never falls back to another root. */
    private File cacheDir() throws Exception {
        File dir = new File(getCacheDir(), "shared");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("cannot create " + dir);
        return dir;
    }

    private static void copy(InputStream in, OutputStream os) throws Exception {
        byte[] buf = new byte[32768]; int n;
        while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
    }

    private boolean needsLegacyPermission() {
        return Build.VERSION.SDK_INT < 29 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED;
    }

    /** Runs granted() once public storage is writable (asks WRITE_EXTERNAL_STORAGE on Android 7-9 only). Main thread. */
    private void withStoragePermission(Runnable granted, Runnable denied) {
        if (!needsLegacyPermission()) { granted.run(); return; }
        if (pendingDenied != null) { Runnable d = pendingDenied; pendingDenied = null; onUi(d); }   // an older request is superseded
        pendingGranted = granted; pendingDenied = denied;
        try { requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_PERM); }
        catch (Throwable t) { pendingGranted = null; pendingDenied = null; denied.run(); }
    }

    /** Copies the cache file into Download/UpoharKhata (or Pictures/UpoharKhata). Throws with a reason on failure. Worker thread. */
    private void publish(Saved s) throws Exception {
        boolean image = "image".equals(s.kind);
        String top = image ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS; // "Pictures" / "Download"
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver cr = getContentResolver();
            Uri col = image ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                            : MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, s.name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, s.mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, top + "/UpoharKhata");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri uri = cr.insert(col, v);
            if (uri == null) throw new Exception("MediaStore insert returned null");
            try (InputStream in = new FileInputStream(s.cache); OutputStream os = cr.openOutputStream(uri, "w")) {
                if (os == null) throw new Exception("openOutputStream returned null");
                copy(in, os);
            } catch (Exception e) {
                try { cr.delete(uri, null, null); } catch (Throwable ignored) {}
                throw e;
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, done, null, null);
            String shown = s.name;   // MediaStore renames on a clash ("x (1).pdf"): read the real name back
            try (Cursor c = cr.query(uri, new String[]{MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst() && c.getString(0) != null) shown = c.getString(0);
            } catch (Throwable ignored) {}
            s.publicUri = uri;
            s.path = top + "/UpoharKhata/" + shown;
        } else {
            File dir = new File(Environment.getExternalStoragePublicDirectory(top), "UpoharKhata");
            if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("cannot create " + dir);
            String ext = extOf(s.name), base = s.name.substring(0, s.name.length() - ext.length());
            File f = new File(dir, s.name);
            for (int i = 1; f.exists() && i < 1000; i++) f = new File(dir, base + " (" + i + ")" + ext);
            try (InputStream in = new FileInputStream(s.cache); OutputStream os = new FileOutputStream(f)) { copy(in, os); }
            try { MediaScannerConnection.scanFile(getApplicationContext(), new String[]{f.getAbsolutePath()}, new String[]{s.mime}, null); } catch (Throwable ignored) {}
            s.path = top + "/UpoharKhata/" + f.getName();
        }
        s.savedPublic = true;
    }

    private JSONObject savedJson(Saved s) {
        JSONObject o = new JSONObject();
        try {
            o.put("ok", true); o.put("id", s.id); o.put("kind", s.kind); o.put("name", s.name); o.put("mime", s.mime);
            o.put("saved", s.savedPublic); o.put("path", s.path == null ? "" : s.path);
            if (s.pages > 0) o.put("pages", s.pages);
            if (s.cache != null) o.put("size", s.cache.length());
            if (s.error != null) { o.put("code", s.error.startsWith("perm") ? "perm" : "save"); o.put("error", s.error); }
        } catch (Throwable ignored) {}
        return o;
    }

    private static JSONObject err(String code, String detail) {
        JSONObject o = new JSONObject();
        try { o.put("ok", false); o.put("code", code); o.put("error", detail == null ? "" : detail); } catch (Throwable ignored) {}
        return o;
    }

    /* ---- saved-file registry: survives the activity / process being killed while another app is in front ---- */

    private SharedPreferences reg() { return getSharedPreferences("saved_files", MODE_PRIVATE); }

    private void remember(Saved s) {
        savedFiles.put(s.id, s);
        try {
            JSONObject o = new JSONObject();
            o.put("kind", s.kind); o.put("name", s.name); o.put("mime", s.mime); o.put("path", s.path == null ? "" : s.path);
            o.put("cache", s.cache == null ? "" : s.cache.getAbsolutePath());
            o.put("pagesDir", s.pagesDir == null ? "" : s.pagesDir.getAbsolutePath());
            o.put("pages", s.pages);
            o.put("publicUri", s.publicUri == null ? "" : s.publicUri.toString());
            SharedPreferences.Editor e = reg().edit().putString(s.id, o.toString());
            if ("pdf".equals(s.kind)) e.putString("_lastPdf", s.id);
            e.apply();
        } catch (Throwable t) { CrashLog.diag(this, "remember", t); }
    }

    private Saved lookup(String id) {
        if (id == null) return null;
        Saved s = savedFiles.get(id);
        if (s != null) return s;
        try {
            String j = reg().getString(id, null);
            if (j == null) return null;
            JSONObject o = new JSONObject(j);
            s = new Saved();
            s.id = id; s.kind = o.optString("kind"); s.name = o.optString("name"); s.mime = o.optString("mime", "application/octet-stream");
            s.path = o.optString("path"); s.pages = o.optInt("pages");
            String c = o.optString("cache"); if (!c.isEmpty()) s.cache = new File(c);
            String p = o.optString("pagesDir"); if (!p.isEmpty()) s.pagesDir = new File(p);
            String u = o.optString("publicUri"); if (!u.isEmpty()) s.publicUri = Uri.parse(u);
            savedFiles.put(id, s);
            return s;
        } catch (Throwable t) { return null; }
    }

    /** Writes bytes to the cache, then (after the permission on Android 7-9) to public storage; reports via callback fn. */
    private void saveAndReport(final String kind, String name, final String mime, final byte[] bytes, final String callback) {
        final Saved s = new Saved();
        s.id = kind + "_" + System.currentTimeMillis();
        s.kind = kind; s.mime = mime == null ? "application/octet-stream" : mime; s.name = sanitizeName(name, extOf(name));
        try {
            s.cache = new File(cacheDir(), s.name);
            try (FileOutputStream fo = new FileOutputStream(s.cache)) { fo.write(bytes); }
        } catch (Throwable e) {
            CrashLog.diag(this, "save cache", e);
            jsObj(callback, err("write", e.toString()));
            return;
        }
        remember(s);
        publishAndReport(s, callback, -1);
    }

    /** Runs r on the io thread (inline if the executor is gone); never throws. */
    private void bg(final Runnable r) {
        Runnable safe = () -> { try { r.run(); } catch (Throwable t) { CrashLog.diag(this, "io task", t); } };
        try { io.execute(safe); } catch (Throwable t) { safe.run(); }
    }

    /** Main thread: permission (7-9) → copy on the io thread → JS callback. */
    private void publishAndReport(final Saved s, final String callback, final int pages) {
        withStoragePermission(() -> bg(() -> {
            try { publish(s); } catch (Throwable t) { s.error = "save: " + t; CrashLog.diag(this, "publish " + s.name, t); }
            remember(s);
            JSONObject o = savedJson(s);
            try { if (pages > 0) o.put("pages", pages); } catch (Throwable ignored) {}
            jsObj(callback, o);
        }), () -> {
            s.error = "perm: WRITE_EXTERNAL_STORAGE denied";
            JSONObject o = savedJson(s);
            try { if (pages > 0) o.put("pages", pages); } catch (Throwable ignored) {}
            jsObj(callback, o);
        });
    }

    /* ----------------------------- PDF ----------------------------- */

    /** JS interface of the hidden report WebView (called on the JavaBridge thread → everything goes to main). */
    final class PdfHost {
        final PdfJob job;
        PdfHost(PdfJob j) { job = j; }
        @JavascriptInterface public void ready(final int pages) { onUi(() -> onReportReady(job, pages)); }
        @JavascriptInterface public void fail(final String msg) { onUi(() -> failPdf(job, "render", msg)); }
    }

    private void pdfProgress(String stage, int page, int pages) {
        try {
            JSONObject o = new JSONObject();
            o.put("stage", stage); o.put("page", page); o.put("pages", pages);
            jsObj("onNativePdfProgress", o);
        } catch (Throwable ignored) {}
    }

    private void armWatchdog(final PdfJob job, long ms) {
        if (job.watchdog != null) main.removeCallbacks(job.watchdog);
        job.watchdog = () -> failPdf(job, "timeout", "no progress for " + (ms / 1000) + "s (page " + job.page + "/" + job.pages + ")");
        main.postDelayed(job.watchdog, ms);
    }

    /** Main thread. lowRes = the 150 dpi retry after an OutOfMemoryError at 200 dpi. */
    private void startPdf(String html, String name, boolean lowRes) {
        if (pdfJob != null) failPdf(pdfJob, "cancelled", "superseded by a new request");
        if (html == null || html.isEmpty()) { jsObj("onNativePdf", err("start", "empty report")); return; }
        lastReportHtml = html; lastReportName = name;
        final PdfJob job = new PdfJob();
        pdfJob = job;
        job.id = "pdf_" + System.currentTimeMillis();
        job.html = html;
        job.name = sanitizeName(name, ".pdf");
        job.lowRes = lowRes;
        job.w = lowRes ? LO_W : HI_W;
        job.h = lowRes ? LO_H : HI_H;
        job.quality = lowRes ? 85 : 90;
        // v2.3: the hidden WebView is exactly one page-bitmap big (1654×2339 px), not 793.7·density px. The report is
        // scaled to it with CSS zoom, injected BEFORE layout so the paginator measures the zoomed page. Draw is 1:1.
        float d = getResources().getDisplayMetrics().density;
        float zoom = (job.w / d) / CSS_PAGE_W;
        String zoomCss = "<style>html{zoom:" + String.format(Locale.US, "%.5f", zoom) + "}</style>";
        int hi = html.indexOf("<head>");
        String page = hi >= 0 ? html.substring(0, hi + 6) + zoomCss + html.substring(hi + 6) : zoomCss + html;
        WebView w = new WebView(this);
        job.web = w;
        WebSettings ps = w.getSettings();
        ps.setJavaScriptEnabled(true);
        ps.setAllowFileAccess(true);
        ps.setTextZoom(100);
        ps.setBuiltInZoomControls(false);
        ps.setSupportZoom(false);
        w.setVerticalScrollBarEnabled(false);
        w.setHorizontalScrollBarEnabled(false);
        w.setFocusable(false);
        w.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        w.setBackgroundColor(Color.WHITE);
        w.addJavascriptInterface(new PdfHost(job), "PdfHost");
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                CrashLog.diag(MainActivity.this, "WebView renderer gone (pdf)");
                failPdf(job, "render", "WebView renderer gone (low memory?)");
                if (job.web == v) job.web = null;
                safeDestroy(v);
                return true;
            }
        });
        // Attached to the window (so Chromium really lays out and rasterises it) but placed BEHIND the app's own
        // WebView, so the user never sees it. Exact LayoutParams give it an EXACTLY spec of one page.
        ViewGroup root = findViewById(android.R.id.content);
        if (root == null) throw new IllegalStateException("no content view");
        root.addView(w, 0, new FrameLayout.LayoutParams(job.w, job.h));
        armWatchdog(job, 60000);
        pdfProgress("layout", 0, 0);
        w.loadDataWithBaseURL("file:///android_asset/web/", page, "text/html", "UTF-8", null);
    }

    private void onReportReady(final PdfJob job, int pages) {
        if (job != pdfJob || job.done) return;
        if (pages <= 0) { failPdf(job, "render", "report has no pages"); return; }
        job.pages = pages;
        try {
            job.bmp = Bitmap.createBitmap(job.w, job.h, Bitmap.Config.ARGB_8888);
        } catch (OutOfMemoryError oom) {
            retryLowRes(job, "bitmap " + job.w + "x" + job.h);
            return;
        } catch (Throwable t) { failPdf(job, "write", t.toString()); return; }
        try {
            File dir = cacheDir();
            job.out = new File(dir, job.name);
            job.pagesDir = new File(dir, "pv_" + job.id);
            if (!job.pagesDir.isDirectory() && !job.pagesDir.mkdirs()) job.pagesDir = null;   // viewer then falls back to external
            job.fos = new FileOutputStream(job.out);
            job.writer = new JpegPdfWriter(job.fos);
        } catch (Throwable t) { failPdf(job, "write", t.toString()); return; }
        renderPage(job, 0);
    }

    /** OutOfMemoryError at 200 dpi: start again at 150 dpi (once). */
    private void retryLowRes(final PdfJob job, String what) {
        CrashLog.diag(this, "PDF OutOfMemoryError (" + what + ")" + (job.lowRes ? " at 150 dpi" : ", retrying at 150 dpi"));
        final String html = job.html, name = lastReportName;
        boolean wasLow = job.lowRes;
        failPdf(job, wasLow ? "write" : "cancelled", "out of memory: " + what);
        if (wasLow) return;
        System.gc();
        main.postDelayed(() -> {
            try { startPdf(html, name, true); }
            catch (Throwable t) { jsObj("onNativePdf", err("start", t.toString())); }
        }, 300);
    }

    private void renderPage(final PdfJob job, final int i) {
        if (job != pdfJob || job.done || job.web == null) return;
        if (i >= job.pages) { finishPdf(job); return; }
        job.page = i + 1;
        armWatchdog(job, 30000);
        pdfProgress("page", i + 1, job.pages);
        job.web.evaluateJavascript("window.__showPage(" + i + ")", v -> {
            if (job != pdfJob || job.done || job.web == null) return;
            final boolean[] fired = {false};
            final Runnable go = () -> { if (!fired[0]) { fired[0] = true; main.postDelayed(() -> capturePage(job, i), 80); } };
            // Public API (23+): fires once the new page state is ready to be drawn. Timer as a backstop.
            try {
                job.web.postVisualStateCallback(i, new WebView.VisualStateCallback() {
                    @Override public void onComplete(long requestId) { main.post(go); }
                });
            } catch (Throwable ignored) {}
            main.postDelayed(go, 1500);
        });
    }

    private static boolean isBlank(Bitmap b) {
        int first = b.getPixel(0, 0);
        for (int y = 8; y < b.getHeight(); y += 37) for (int x = 8; x < b.getWidth(); x += 29) if (b.getPixel(x, y) != first) return false;
        return true;
    }

    private void capturePage(final PdfJob job, final int i) {
        if (job != pdfJob || job.done || job.web == null || job.bmp == null) return;
        try {
            Canvas c = new Canvas(job.bmp);
            c.drawColor(Color.WHITE);
            int vw = job.web.getWidth();
            float sc = vw > 0 ? job.w / (float) vw : 1f;   // 1.0 when the view got its exact size
            c.save();
            if (Math.abs(sc - 1f) > 0.001f) c.scale(sc, sc);
            job.web.draw(c);
            c.restore();
            if (isBlank(job.bmp)) {
                if (!job.softwareRetried) {
                    // Some WebView builds draw nothing into a software canvas while hardware-layered: retry in software.
                    job.softwareRetried = true;
                    job.web.setLayerType(View.LAYER_TYPE_SOFTWARE, null);
                    main.postDelayed(() -> renderPage(job, i), 700);
                    return;
                }
                failPdf(job, "blank", "page " + (i + 1) + " rendered blank");
                return;
            }
            ByteArrayOutputStream jpg = new ByteArrayOutputStream(job.lowRes ? 400 * 1024 : 700 * 1024);
            if (!job.bmp.compress(Bitmap.CompressFormat.JPEG, job.quality, jpg)) throw new Exception("JPEG compress failed");
            byte[] bytes = jpg.toByteArray();
            jpg = null;
            job.writer.addJpegPage(bytes, job.w, job.h);
            if (job.pagesDir != null) {   // the in-app viewer shows these; a failure here only disables the viewer
                try (FileOutputStream o = new FileOutputStream(new File(job.pagesDir, "p" + (i + 1) + ".jpg"))) { o.write(bytes); }
                catch (Throwable t) { job.pagesDir = null; }
            }
        } catch (OutOfMemoryError oom) {
            retryLowRes(job, "page " + (i + 1));
            return;
        } catch (Throwable t) { failPdf(job, "render", "page " + (i + 1) + ": " + t); return; }
        main.post(() -> renderPage(job, i + 1));
    }

    private void finishPdf(final PdfJob job) {
        try {
            job.writer.finish(job.name);
            job.fos.close(); job.fos = null;
            if (job.out.length() < 200) throw new Exception("PDF too small: " + job.out.length());
        } catch (Throwable t) { failPdf(job, "write", t.toString()); return; }
        job.done = true;
        cleanupPdf(job);
        pdfProgress("save", job.pages, job.pages);
        Saved s = new Saved();
        s.id = job.id;
        s.kind = "pdf"; s.mime = "application/pdf"; s.name = job.name; s.cache = job.out;
        s.pagesDir = job.pagesDir; s.pages = job.pages;
        remember(s);
        lastPdfId = s.id;
        publishAndReport(s, "onNativePdf", job.pages);
    }

    private void failPdf(PdfJob job, String code, String detail) {
        if (job == null || job.done) return;
        job.done = true;
        try { if (job.fos != null) job.fos.close(); } catch (Throwable ignored) {}
        if (job.out != null) //noinspection ResultOfMethodCallIgnored
            job.out.delete();
        deleteTree(job.pagesDir);
        cleanupPdf(job);
        if (!"cancelled".equals(code)) {
            CrashLog.diag(this, "PDF failed: " + code + " — " + detail);
            jsObj("onNativePdf", err(code, detail));
        }
    }

    private void cleanupPdf(final PdfJob job) {
        if (job.watchdog != null) main.removeCallbacks(job.watchdog);
        if (job.bmp != null) { try { job.bmp.recycle(); } catch (Throwable ignored) {} job.bmp = null; }
        if (pdfJob == job) pdfJob = null;
        final WebView w = job.web;
        job.web = null;
        if (w != null) main.post(() -> safeDestroy(w));
    }

    /** Fallback the user can always reach: the system print dialog with the report HTML (public PrintManager API). */
    private void printReport() {
        if (lastReportHtml == null) { jsObj("onNativePrint", err("nohtml", "no report yet")); return; }
        final String job = sanitizeName(lastReportName, ".pdf").replaceAll("\\.pdf$", "");
        safeDestroy(printWeb);
        final WebView w = new WebView(this);
        printWeb = w;
        w.getSettings().setJavaScriptEnabled(true);
        w.getSettings().setAllowFileAccess(true);
        w.getSettings().setTextZoom(100);
        final boolean[] started = {false};
        final Runnable doPrint = () -> {
            if (started[0] || destroyed || printWeb != w) return;
            started[0] = true;
            try {
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                pm.print(job, w.createPrintDocumentAdapter(job), a4());
                JSONObject o = new JSONObject(); o.put("ok", true);
                jsObj("onNativePrint", o);
            } catch (Throwable t) { CrashLog.diag(this, "print html", t); jsObj("onNativePrint", err("print", t.toString())); }
        };
        w.addJavascriptInterface(new Object() {
            @JavascriptInterface public void ready(int n) { onUi(doPrint); }
            @JavascriptInterface public void fail(String m) { onUi(doPrint); }
        }, "PdfHost");
        w.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) { main.postDelayed(() -> onUi(doPrint), 8000); } // backstop
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                if (printWeb == v) printWeb = null;
                safeDestroy(v);
                jsObj("onNativePrint", err("print", "renderer gone"));
                return true;
            }
        });
        w.loadDataWithBaseURL("file:///android_asset/web/", lastReportHtml, "text/html", "UTF-8", null);
    }

    private static PrintAttributes a4() {
        return new PrintAttributes.Builder()
                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)   // ISO_A4 is portrait
                .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                .setMinMargins(PrintAttributes.Margins.NO_MARGINS).build();
    }

    /** v2.3 "প্রিন্ট": prints the generated PDF file itself (PdfFilePrintAdapter); falls back to the report HTML. */
    private void printSaved(String id) {
        Saved s = lookup(id == null || id.isEmpty() ? lastPdfId : id);
        if (s == null || s.cache == null || !s.cache.isFile()) { printReport(); return; }
        try {
            PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
            String jobName = s.name.replaceAll("\\.pdf$", "");
            pm.print(jobName, new PdfFilePrintAdapter(s.cache, s.name, s.pages), a4());
            JSONObject o = new JSONObject(); o.put("ok", true);
            jsObj("onNativePrint", o);
        } catch (Throwable t) {
            CrashLog.diag(this, "print pdf file", t);
            printReport();
        }
    }

    /* ----------------------------- open / share ----------------------------- */

    private Uri shareUri(Saved s) {
        if (s.cache != null && s.cache.isFile()) { Uri u = providerUri(s.cache); if (u != null) return u; }
        return s.publicUri;
    }

    private void openSaved(String id) {
        Saved s = lookup(id);
        Uri u = s == null ? null : shareUri(s);
        if (u == null) { toast("ফাইলটি পাওয়া যায়নি"); jsObj("onNativeOpenFail", openFail(id, "missing", s)); return; }
        String mime = s.mime == null || s.mime.isEmpty() ? "application/octet-stream" : s.mime;
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(u, mime);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        List<ResolveInfo> apps = null;
        try { apps = getPackageManager().queryIntentActivities(i, 0); } catch (Throwable ignored) {}
        if (apps == null || apps.isEmpty()) {
            toast("pdf".equals(s.kind) ? "PDF দেখার অ্যাপ নেই" : "ফাইলটি খোলার অ্যাপ নেই");
            jsObj("onNativeOpenFail", openFail(id, "noviewer", s));
            return;
        }
        Intent chooser = Intent.createChooser(i, "pdf".equals(s.kind) ? "PDF খুলুন" : "খুলুন");
        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(chooser); }
        catch (ActivityNotFoundException | SecurityException e) {
            CrashLog.diag(this, "open " + s.name, e);
            toast("pdf".equals(s.kind) ? "PDF দেখার অ্যাপ নেই" : "ফাইলটি খোলার অ্যাপ নেই");
            jsObj("onNativeOpenFail", openFail(id, "noviewer", s));
        } catch (Throwable e) {
            CrashLog.diag(this, "open " + s.name, e);
            jsObj("onNativeOpenFail", openFail(id, "noviewer", s));
        }
    }

    private JSONObject openFail(String id, String reason, Saved s) {
        JSONObject o = new JSONObject();
        try { o.put("id", id == null ? "" : id); o.put("reason", reason); o.put("kind", s == null ? "" : s.kind); } catch (Throwable ignored) {}
        return o;
    }

    private void shareSaved(String id) {
        Saved s = lookup(id);
        Uri u = s == null ? null : shareUri(s);
        if (u == null) { toast("ফাইলটি পাওয়া যায়নি"); return; }
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType(s.mime);
        send.putExtra(Intent.EXTRA_STREAM, u);
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(send, "শেয়ার করুন");
        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { startActivity(chooser); } catch (Throwable e) { CrashLog.diag(this, "share " + s.name, e); toast("শেয়ার করা যায়নি"); }
    }

    /** In-app viewer: {ok, name, pages:[file:///…/p1.jpg, …]}. A plain string for JS — no Uri leaves the app. */
    private String pdfPages(String id) {
        JSONObject o = new JSONObject();
        try {
            Saved s = lookup(id == null || id.isEmpty() ? reg().getString("_lastPdf", lastPdfId) : id);
            JSONArray arr = new JSONArray();
            if (s != null && s.pagesDir != null && s.pagesDir.isDirectory()) {
                for (int i = 1; i <= Math.max(s.pages, 1); i++) {
                    File f = new File(s.pagesDir, "p" + i + ".jpg");
                    if (!f.isFile()) { arr = new JSONArray(); break; }
                    arr.put("file://" + f.getAbsolutePath());
                }
            }
            o.put("ok", arr.length() > 0);
            o.put("name", s == null ? "" : s.name);
            o.put("pages", arr);
        } catch (Throwable t) { CrashLog.diag(this, "pdfPages", t); }
        return o.toString();
    }

    /** Fallback when the WebView refuses file:// images: one page as a data: URL. */
    private String pdfPageData(String id, int i) {
        try {
            Saved s = lookup(id);
            if (s == null || s.pagesDir == null) return "";
            File f = new File(s.pagesDir, "p" + (i + 1) + ".jpg");
            if (!f.isFile() || f.length() > 8 * 1024 * 1024) return "";
            byte[] b = new byte[(int) f.length()];
            try (FileInputStream in = new FileInputStream(f)) { int n = 0, r; while (n < b.length && (r = in.read(b, n, b.length - n)) > 0) n += r; }
            return "data:image/jpeg;base64," + Base64.encodeToString(b, Base64.NO_WRAP);
        } catch (Throwable t) { CrashLog.diag(this, "pdfPageData", t); return ""; }
    }

    private static void deleteTree(File f) {
        if (f == null) return;
        File[] k = f.listFiles();
        if (k != null) for (File c : k) deleteTree(c);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    /** Old shared files and page folders (older than 3 days) are removed at start-up, with their registry entries. */
    private void pruneCache() {
        File[] fs = new File(getCacheDir(), "shared").listFiles();
        long cut = System.currentTimeMillis() - 3L * 24 * 3600 * 1000;
        if (fs != null) for (File f : fs) if (f.lastModified() < cut) deleteTree(f);
        try {
            SharedPreferences sp = reg();
            SharedPreferences.Editor e = sp.edit();
            Iterator<String> it = sp.getAll().keySet().iterator();
            while (it.hasNext()) {
                String k = it.next();
                if (k.startsWith("_")) continue;
                Saved s = lookup(k);
                if (s == null || s.cache == null || !s.cache.isFile()) e.remove(k);
            }
            e.apply();
        } catch (Throwable ignored) {}
    }

    /* ----------------------------- crash report ----------------------------- */

    private String crashLog() {
        JSONObject o = new JSONObject();
        try {
            File f = new File(getFilesDir(), CrashLog.CRASH), l = new File(getFilesDir(), CrashLog.LAST);
            o.put("pending", f.isFile());
            o.put("text", CrashLog.read(f));
            o.put("last", f.isFile() ? CrashLog.read(f) : CrashLog.read(l));
            o.put("diag", CrashLog.read(new File(getFilesDir(), CrashLog.DIAG)));
        } catch (Throwable ignored) {}
        return o.toString();
    }

    /** v2.1: links always leave the app. tel: -> dialer, mailto: -> email apps (ACTION_SENDTO), everything else -> ACTION_VIEW. */
    private Intent externalIntent(String url) {
        Uri u = Uri.parse(url);
        Intent i;
        if (url.startsWith("tel:")) i = new Intent(Intent.ACTION_DIAL, u);
        else if (url.startsWith("mailto:")) i = new Intent(Intent.ACTION_SENDTO, u);
        else { i = new Intent(Intent.ACTION_VIEW, u); i.addCategory(Intent.CATEGORY_BROWSABLE); }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return i;
    }

    /** window.Android. Every method: JavaBridge thread, whole body guarded, UI work posted to main. */
    class Bridge {
        private void fail(String where, Throwable t) { CrashLog.diag(MainActivity.this, "bridge " + where, t); }

        @JavascriptInterface
        public void shareImage(String base64Png, String text) {
            try { shareFile(writeCache("thank_you_" + System.currentTimeMillis() + ".png", decode(base64Png)), "image/png", text); }
            catch (Throwable e) { fail("shareImage", e); toast("শেয়ার করা যায়নি"); }
        }

        /** Thank-you card → Pictures/UpoharKhata (MediaStore on 29+). Result: window.onNativeSaved({...}). */
        @JavascriptInterface
        public void saveImage(String base64Png) {
            try {
                final byte[] bytes = decode(base64Png);
                final String name = "upohar_card_" + new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(new Date()) + ".png";
                onUi(() -> saveAndReport("image", name, "image/png", bytes, "onNativeSaved"));
            } catch (Throwable e) { fail("saveImage", e); jsObj("onNativeSaved", err("decode", e.toString())); }
        }

        /** JSON backup / CSV → Download/UpoharKhata (MediaStore on 29+). Result: window.onNativeSaved({...}). */
        @JavascriptInterface
        public void saveFile(final String name, final String mime, String content) {
            try {
                final byte[] bytes = (content == null ? "" : content).getBytes(Charset.forName("UTF-8"));
                onUi(() -> saveAndReport("file", name, mime, bytes, "onNativeSaved"));
            } catch (Throwable e) { fail("saveFile", e); jsObj("onNativeSaved", err("write", e.toString())); }
        }

        @JavascriptInterface
        public void shareText(String name, String mime, String content) {
            try { shareFile(writeCache(name == null ? "upohar.txt" : name, (content == null ? "" : content).getBytes(Charset.forName("UTF-8"))), mime == null ? "text/plain" : mime, null); }
            catch (Throwable e) { fail("shareText", e); toast("শেয়ার করা যায়নি"); }
        }

        @JavascriptInterface
        public void shareMessage(final String text) {
            onUi(() -> {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                try { startActivity(Intent.createChooser(send, "শেয়ার করুন")); } catch (Throwable e) { toast("শেয়ার করা যায়নি"); }
            });
        }

        @JavascriptInterface
        public void toast(String m) { MainActivity.this.toast(m == null ? "" : m); }

        @JavascriptInterface
        public boolean isAndroid() { return true; }

        @JavascriptInterface
        public void pickContact() {
            onUi(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
                    startActivityForResult(i, REQ_CONTACT);
                } catch (Throwable e) { toast("কন্টাক্ট অ্যাপ পাওয়া যায়নি"); }
            });
        }

        @JavascriptInterface
        public void startVoice(final String langIn) {
            final String lang = langIn == null ? "bn-BD" : langIn;
            onUi(() -> {
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
                i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
                i.putExtra(RecognizerIntent.EXTRA_PROMPT, lang.startsWith("bn") ? "নাম, টাকা ও পদ্ধতি বলুন" : lang.startsWith("ar") ? "قل الاسم والمبلغ" : "Say name, amount and method");
                try { startActivityForResult(i, REQ_VOICE); }
                catch (Throwable e) { toast("এই ফোনে ভয়েস ইনপুট নেই"); js("onNativeVoice", "null"); }
            });
        }

        /** Report HTML (self-paginating, see js/report.js) → PDF in Download/UpoharKhata.
         *  Progress: window.onNativePdfProgress({stage,page,pages}); result: window.onNativePdf({ok,id,name,path,saved,pages,code,error}). */
        @JavascriptInterface
        public void savePdf(final String html, final String name) {
            onUi(() -> {
                try { startPdf(html, name, false); }
                catch (Throwable t) {
                    fail("savePdf", t);
                    if (pdfJob != null) failPdf(pdfJob, "start", t.toString()); else jsObj("onNativePdf", err("start", t.toString()));
                }
            });
        }

        /** Fallback: system print dialog with the last report HTML. Result: window.onNativePrint({ok}). */
        @JavascriptInterface
        public void printPdf() { onUi(MainActivity.this::printReport); }

        /** v2.3: print the saved PDF file (A4 portrait) through PrintManager. */
        @JavascriptInterface
        public void printSaved(final String id) { onUi(() -> MainActivity.this.printSaved(id)); }

        @JavascriptInterface
        public void openSaved(final String id) { onUi(() -> MainActivity.this.openSaved(id)); }

        @JavascriptInterface
        public void shareSaved(final String id) { onUi(() -> MainActivity.this.shareSaved(id)); }

        @JavascriptInterface
        public void openLastPdf() { onUi(() -> MainActivity.this.openSaved(lastPdfId)); }

        @JavascriptInterface
        public void shareLastPdf() { onUi(() -> MainActivity.this.shareSaved(lastPdfId)); }

        /** v2.3 in-app viewer (file I/O only, no UI — safe on this thread). */
        @JavascriptInterface
        public String pdfPages(String id) { try { return MainActivity.this.pdfPages(id); } catch (Throwable t) { fail("pdfPages", t); return "{\"ok\":false}"; } }

        @JavascriptInterface
        public String pdfPageData(String id, int i) { try { return MainActivity.this.pdfPageData(id, i); } catch (Throwable t) { fail("pdfPageData", t); return ""; } }

        /** v2.3 crash report: {pending, text, last, diag}. */
        @JavascriptInterface
        public String crashLog() { try { return MainActivity.this.crashLog(); } catch (Throwable t) { return "{}"; } }

        /** "ঠিক আছে": the pending log is dismissed (kept as the last log for Settings → ক্রাশ রিপোর্ট). */
        @JavascriptInterface
        public void crashSeen() {
            try {
                File f = new File(getFilesDir(), CrashLog.CRASH), l = new File(getFilesDir(), CrashLog.LAST);
                if (f.isFile()) { //noinspection ResultOfMethodCallIgnored
                    l.delete(); if (!f.renameTo(l)) //noinspection ResultOfMethodCallIgnored
                        f.delete(); }
            } catch (Throwable ignored) {}
        }

        @JavascriptInterface
        public void crashDelete() {
            try {
                for (String n : new String[]{CrashLog.CRASH, CrashLog.LAST, CrashLog.DIAG}) //noinspection ResultOfMethodCallIgnored
                    new File(getFilesDir(), n).delete();
            } catch (Throwable ignored) {}
        }

        @JavascriptInterface
        public void syncReminders(String json) {
            try { ReminderStore.sync(MainActivity.this, json); } catch (Throwable t) { fail("syncReminders", t); }
        }

        @JavascriptInterface
        public void requestNotifPermission() {
            try {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    onUi(() -> requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF));
                }
            } catch (Throwable t) { fail("requestNotifPermission", t); }
        }

        @JavascriptInterface
        public boolean isSystemDark() {
            try { return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES; }
            catch (Throwable t) { return false; }
        }

        @JavascriptInterface
        public void setBars(final String color, final boolean lightBg) {
            onUi(() -> {
                int c = Color.parseColor(color);
                getWindow().setStatusBarColor(c);
                getWindow().setNavigationBarColor(c);
                if (web != null) web.setBackgroundColor(c);
                int f = 0;
                if (lightBg && Build.VERSION.SDK_INT >= 23) f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (lightBg && Build.VERSION.SDK_INT >= 26) f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                getWindow().getDecorView().setSystemUiVisibility(f);
            });
        }

        /* ---------- v2.4 updates (GitHub Releases; see UpdateChecker) ---------- */
        @JavascriptInterface
        public String updState() { try { return UpdateChecker.state(MainActivity.this); } catch (Throwable t) { return "{}"; } }

        @JavascriptInterface
        public void updCheck() {
            try { UpdateChecker.checkAsync(MainActivity.this, true, st -> js("onNativeUpdate", st)); } catch (Throwable t) { fail("updCheck", t); }
        }

        @JavascriptInterface
        public void updSetAuto(boolean on) { try { UpdateChecker.setAuto(MainActivity.this, on); } catch (Throwable t) { fail("updSetAuto", t); } }

        /** Opens UpoharKhata-<ver>.apk (or the release page) in the browser; Android's own installer takes it from there. */
        @JavascriptInterface
        public void updOpen() {
            onUi(() -> {
                try {
                    String s = UpdateChecker.prefs(MainActivity.this).getString("latest", null);
                    org.json.JSONObject l = s == null ? new org.json.JSONObject().put("page", UpdateChecker.WEB) : new org.json.JSONObject(s);
                    startActivity(UpdateChecker.viewIntent(l));
                } catch (Throwable e) { toast("খোলা যায়নি"); }
            });
        }

        /* ---------- v2.5 ---------- */
        /** Binary file (Excel .xlsx) → Download/UpoharKhata. Result: window.onNativeSaved({...}). */
        @JavascriptInterface
        public void saveFileB64(final String name, final String mime, String b64) {
            try { final byte[] bytes = decode(b64); onUi(() -> saveAndReport("file", name, mime, bytes, "onNativeSaved")); }
            catch (Throwable e) { fail("saveFileB64", e); jsObj("onNativeSaved", err("decode", e.toString())); }
        }

        @JavascriptInterface public boolean photoPut(String id, String b64) { try { return V25Native.photoPut(MainActivity.this, id, b64); } catch (Throwable t) { return false; } }
        @JavascriptInterface public String photoGet(String id) { try { return V25Native.photoGet(MainActivity.this, id); } catch (Throwable t) { return ""; } }
        @JavascriptInterface public void photoDel(String id) { try { V25Native.photoDel(MainActivity.this, id); } catch (Throwable ignored) {} }

        /** "ok" | "none_enrolled" | "nohw" | "old" (Android < 9). */
        @JavascriptInterface public String bioAvailable() { try { return V25Native.bioState(MainActivity.this); } catch (Throwable t) { return "nohw"; } }

        /** Framework BiometricPrompt (API 28+). Result: window.onNativeBio({ok, err}). */
        @JavascriptInterface
        public void bioAuth(final String title, final String sub, final String negative) {
            onUi(() -> {
                if (Build.VERSION.SDK_INT < 28) { js("onNativeBio", "{\"ok\":false,\"err\":\"old\"}"); return; }
                try {
                    java.util.concurrent.Executor ex = getMainExecutor();
                    BiometricPrompt.Builder bb = new BiometricPrompt.Builder(MainActivity.this)
                        .setTitle(title == null ? "উপহার খাতা" : title)
                        .setNegativeButton(negative == null ? "PIN" : negative, ex, (d, w) -> js("onNativeBio", "{\"ok\":false,\"err\":\"cancel\"}"));
                    if (sub != null && !sub.isEmpty()) bb.setSubtitle(sub);
                    if (Build.VERSION.SDK_INT >= 29) bb.setConfirmationRequired(false);
                    BiometricPrompt bp = bb.build();
                    if (bioCancel != null) { try { bioCancel.cancel(); } catch (Throwable ignored) {} }
                    bioCancel = new CancellationSignal();
                    bp.authenticate(bioCancel, ex, new BiometricPrompt.AuthenticationCallback() {
                        @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { bioCancel = null; js("onNativeBio", "{\"ok\":true}"); }
                        @Override public void onAuthenticationError(int code, CharSequence msg) {
                            bioCancel = null;
                            String e = (code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || code == BiometricPrompt.BIOMETRIC_ERROR_CANCELED) ? "cancel" : "e" + code;
                            js("onNativeBio", "{\"ok\":false,\"err\":\"" + e + "\"}");
                        }
                        // onAuthenticationFailed = one wrong finger; the system prompt stays open and lets the user retry
                    });
                } catch (Throwable t) { fail("bioAuth", t); js("onNativeBio", "{\"ok\":false,\"err\":\"start\"}"); }
            });
        }

        /** Encrypted auto backup → Download/UpoharKhata/AutoBackup, keeps the newest {@code keep}. Result: window.onNativeAutoBackup({ok,name,path,removed}). */
        @JavascriptInterface
        public void autoBackupSave(final String name, final String content, final int keep) {
            onUi(() -> withStoragePermission(() -> bg(() -> jsObj("onNativeAutoBackup", V25Native.autoBackupSave(MainActivity.this, name, content == null ? "" : content, keep))),
                () -> jsObj("onNativeAutoBackup", err("perm", "WRITE_EXTERNAL_STORAGE denied"))));
        }
        @JavascriptInterface public String autoBackupList() { try { return V25Native.listJson(MainActivity.this); } catch (Throwable t) { return "[]"; } }
        @JavascriptInterface public String autoBackupRead(String name) { try { return V25Native.read(MainActivity.this, name); } catch (Throwable t) { return ""; } }
        @JavascriptInterface public String autoBackupFolder() { return V25Native.folderLabel(); }

        /** Home-screen widget data (labels already localised by the page). */
        @JavascriptInterface public void widgetUpdate(String json) { try { GiftWidget.save(MainActivity.this, json); } catch (Throwable t) { fail("widgetUpdate", t); } }

        /** Asks the launcher to pin the widget (Android 8+ launchers that support it). */
        @JavascriptInterface
        public void widgetPin() {
            onUi(() -> {
                try {
                    AppWidgetManager m = getSystemService(AppWidgetManager.class);
                    if (Build.VERSION.SDK_INT >= 26 && m != null && m.isRequestPinAppWidgetSupported()) m.requestPinAppWidget(new ComponentName(MainActivity.this, GiftWidget.class), null, null);
                    else toast("হোম স্ক্রিনে চেপে ধরে উইজেট যোগ করুন");
                } catch (Throwable t) { toast("উইজেট যোগ করা যায়নি"); }
            });
        }

        @JavascriptInterface
        public void openUrl(final String url) {
            onUi(() -> {
                try { startActivity(externalIntent(url)); } catch (Throwable e) { toast("খোলা যায়নি"); }
            });
        }
    }
}
