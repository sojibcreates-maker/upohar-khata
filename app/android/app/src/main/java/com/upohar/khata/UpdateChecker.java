package com.upohar.khata;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * v2.4 update check. The only network use of the app: an unauthenticated GET of the public GitHub release JSON
 * (https://api.github.com/repos/sojibcreates-maker/upohar-khata/releases/latest). If the API is rate-limited or down,
 * the redirect of https://github.com/sojibcreates-maker/upohar-khata/releases/latest gives the tag. Nothing about the
 * user or the ledger is sent. A newer version → system notification "নতুন আপডেট এসেছে — উপহার খাতা vX" (once per version);
 * tapping it opens UpoharKhata-X.apk (or the release page) in the browser. The app never installs anything itself.
 */
public final class UpdateChecker {
    private UpdateChecker() {}

    static final String API = "https://api.github.com/repos/sojibcreates-maker/upohar-khata/releases/latest";
    static final String WEB = "https://github.com/sojibcreates-maker/upohar-khata/releases/latest";
    static final String RELEASES = "https://github.com/sojibcreates-maker/upohar-khata/releases";
    static final String CHANNEL = "app_updates";
    static final long SIX_H = 6L * 3600 * 1000;
    static final int NOTIF_ID = 0x5550;
    private static final String PREFS = "updates";
    private static volatile boolean checking = false;

    interface Done { void done(String stateJson); }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    static boolean isAuto(Context c) { return prefs(c).getBoolean("auto", true); }
    static void setAuto(Context c, boolean on) {
        prefs(c).edit().putBoolean("auto", on).apply();
        if (on) UpdateJobService.schedule(c); else UpdateJobService.cancel(c);
    }

    static String currentVersion(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Throwable t) { return "0"; }
    }

    /* ---------- semver (same rules as web/js/update_core.js) ---------- */
    private static final Pattern VER = Pattern.compile("^[vV]?(\\d+)(?:\\.(\\d+))?(?:\\.(\\d+))?(?:[-+]?([0-9A-Za-z.-]*))?$");
    static int[] parse(String v) {
        if (v == null) return null;
        Matcher m = VER.matcher(v.trim());
        if (!m.matches()) return null;
        return new int[]{Integer.parseInt(m.group(1)), m.group(2) == null ? 0 : Integer.parseInt(m.group(2)), m.group(3) == null ? 0 : Integer.parseInt(m.group(3)),
                m.group(4) == null || m.group(4).isEmpty() ? 1 : 0};   // last slot: 1 = release, 0 = pre-release
    }
    static int compare(String a, String b) {
        int[] x = parse(a), y = parse(b);
        if (x == null && y == null) return 0; if (x == null) return -1; if (y == null) return 1;
        for (int i = 0; i < 4; i++) if (x[i] != y[i]) return x[i] < y[i] ? -1 : 1;
        return 0;
    }
    static String clean(String tag) {
        int[] p = parse(tag); if (p == null) return tag;
        return p[0] + "." + p[1] + (p[2] != 0 ? "." + p[2] : "");
    }

    /* ---------- state for the web UI ---------- */
    static String state(Context c) {
        SharedPreferences p = prefs(c);
        JSONObject o = new JSONObject();
        try {
            String cur = currentVersion(c);
            o.put("current", cur);
            o.put("auto", p.getBoolean("auto", true));
            o.put("lastCheck", p.getLong("last_check", 0));
            JSONObject latest = null;
            try { String s = p.getString("latest", null); if (s != null) latest = new JSONObject(s); } catch (Throwable ignored) {}
            if (latest != null) o.put("latest", latest);
            String err = p.getString("error", "");
            String phase;
            if (checking) phase = "checking";
            else if (latest != null && compare(latest.optString("version"), cur) > 0) phase = "available";
            else if (!err.isEmpty()) phase = "error";
            else if (p.getLong("last_check", 0) > 0) phase = "uptodate";
            else phase = "idle";
            o.put("phase", phase);
            o.put("error", err);
            o.put("kind", "android");
        } catch (Throwable ignored) {}
        return o.toString();
    }

    /** App start: at most once per 6 h, only when auto-check is on. */
    static void onAppStart(final Context c, final Done cb) {
        try {
            if (isAuto(c)) UpdateJobService.schedule(c);
            if (isAuto(c) && System.currentTimeMillis() - prefs(c).getLong("last_check", 0) > SIX_H) checkAsync(c, true, cb);
        } catch (Throwable t) { CrashLog.diag(c, "update start", t); }
    }

    static void checkAsync(final Context ctx, final boolean notify, final Done cb) {
        final Context c = ctx.getApplicationContext();
        if (checking) return;
        checking = true;
        if (cb != null) cb.done(state(c));
        new Thread(() -> {
            try { checkNow(c, notify); }
            catch (Throwable t) { CrashLog.diag(c, "update check", t); }
            finally { checking = false; if (cb != null) cb.done(state(c)); }
        }, "update-check").start();
    }

    /** Blocking check (background thread / job). Returns true when a newer version is known. */
    static boolean checkNow(Context c, boolean notify) {
        SharedPreferences p = prefs(c);
        JSONObject latest = null;
        String err = "";
        try {
            latest = fromApi();
            if (latest == null) latest = fromRedirect();
        } catch (Throwable t) { err = String.valueOf(t.getMessage()); }
        if (latest == null && err.isEmpty()) err = "no release";
        SharedPreferences.Editor e = p.edit().putLong("last_check", System.currentTimeMillis()).putString("error", latest == null ? err : "");
        if (latest != null) e.putString("latest", latest.toString());
        e.apply();
        if (latest == null) return false;
        String v = latest.optString("version");
        boolean newer = compare(v, currentVersion(c)) > 0;
        if (newer && notify && !v.equals(p.getString("notified", ""))) {
            if (postNotification(c, latest)) p.edit().putString("notified", v).apply();
        }
        return newer;
    }

    private static HttpURLConnection open(String url, boolean follow) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(12000);
        h.setReadTimeout(15000);
        h.setInstanceFollowRedirects(follow);
        h.setUseCaches(false);
        h.setRequestProperty("User-Agent", "UpoharKhata-Android");
        return h;
    }
    private static String read(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[8192]; int n;
        while ((n = in.read(buf)) > 0) { b.write(buf, 0, n); if (b.size() > 2_000_000) break; }
        in.close();
        return b.toString("UTF-8");
    }

    /** GitHub API → {version, tag, notes, page, apk} or null (rate-limited / error → caller falls back). */
    static JSONObject fromApi() {
        HttpURLConnection h = null;
        try {
            h = open(API, true);
            h.setRequestProperty("Accept", "application/vnd.github+json");
            h.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
            int code = h.getResponseCode();
            if (code != 200) return null;
            return parseRelease(new JSONObject(read(h.getInputStream())));
        } catch (Throwable t) {
            return null;
        } finally { if (h != null) h.disconnect(); }
    }

    static JSONObject parseRelease(JSONObject j) throws Exception {
        if (j.optBoolean("draft") || j.optBoolean("prerelease")) return null;
        String tag = j.optString("tag_name", "");
        if (parse(tag) == null) return null;
        String v = clean(tag);
        String want = "UpoharKhata-" + v + ".apk", apk = "", anyApk = "";
        JSONArray as = j.optJSONArray("assets");
        if (as != null) for (int i = 0; i < as.length(); i++) {
            JSONObject a = as.optJSONObject(i); if (a == null) continue;
            String n = a.optString("name"), u = a.optString("browser_download_url");
            if (n.equalsIgnoreCase(want)) apk = u;
            else if (n.toLowerCase().endsWith(".apk") && anyApk.isEmpty()) anyApk = u;
        }
        JSONObject o = new JSONObject();
        o.put("version", v);
        o.put("tag", tag);
        o.put("notes", j.optString("body", ""));
        o.put("page", j.optString("html_url", RELEASES + "/tag/" + tag));
        o.put("apk", apk.isEmpty() ? anyApk : apk);
        o.put("published", j.optString("published_at", ""));
        return o;
    }

    /** Fallback: github.com/…/releases/latest answers 302 → …/releases/tag/vX. */
    static JSONObject fromRedirect() throws Exception {
        HttpURLConnection h = null;
        try {
            h = open(WEB, false);
            int code = h.getResponseCode();
            String loc = h.getHeaderField("Location");
            if (code / 100 != 3 || loc == null) throw new Exception("HTTP " + code);
            return parseRedirect(loc);
        } finally { if (h != null) h.disconnect(); }
    }
    static JSONObject parseRedirect(String loc) throws Exception {
        Matcher m = Pattern.compile("/releases/tag/([^/?#]+)").matcher(loc);
        if (!m.find()) throw new Exception("no tag");
        String tag = Uri.decode(m.group(1));
        if (parse(tag) == null) throw new Exception("bad tag " + tag);
        String v = clean(tag);
        JSONObject o = new JSONObject();
        o.put("version", v);
        o.put("tag", tag);
        o.put("notes", "");
        o.put("page", RELEASES + "/tag/" + tag);
        o.put("apk", RELEASES + "/download/" + tag + "/UpoharKhata-" + v + ".apk");
        return o;
    }

    /* ---------- notification ---------- */
    static String snippet(String md) {
        if (md == null) return "";
        String s = md.replaceAll("(?s)```.*?```", " ").replaceAll("!\\[[^\\]]*\\]\\([^)]*\\)", "").replaceAll("\\[([^\\]]+)\\]\\([^)]*\\)", "$1")
                .replaceAll("(?m)^#{1,6}\\s*", "").replaceAll("(?m)^\\s*[-*+]\\s+", "• ").replaceAll("[*_`>|]", "").replace("\r", "");
        StringBuilder b = new StringBuilder();
        for (String l : s.split("\n")) { l = l.trim(); if (l.isEmpty()) continue; if (b.length() > 0) b.append(" · "); b.append(l); }
        String out = b.toString();
        return out.length() > 240 ? out.substring(0, 239) + "…" : out;
    }

    static Intent viewIntent(JSONObject latest) {
        String url = latest.optString("apk", "");
        if (url.isEmpty()) url = latest.optString("page", WEB);
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        i.addCategory(Intent.CATEGORY_BROWSABLE);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return i;
    }

    static boolean postNotification(Context c, JSONObject latest) {
        try {
            if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return false;
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "অ্যাপ আপডেট", NotificationManager.IMPORTANCE_DEFAULT);
                ch.setDescription("New versions of Upohar Khata");
                nm.createNotificationChannel(ch);
            }
            String v = latest.optString("version");
            String title = "নতুন আপডেট এসেছে — উপহার খাতা v" + v;
            String text = snippet(latest.optString("notes"));
            if (text.isEmpty()) text = "ট্যাপ করে নতুন সংস্করণ ডাউনলোড করুন";
            PendingIntent pi = PendingIntent.getActivity(c, NOTIF_ID, viewIntent(latest),
                    PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
            b.setSmallIcon(R.drawable.ic_stat_gift).setContentTitle(title).setContentText(text)
                    .setStyle(new Notification.BigTextStyle().bigText(text)).setColor(0xFFC97B84)
                    .setAutoCancel(true).setContentIntent(pi);
            nm.notify(NOTIF_ID, b.build());
            return true;
        } catch (Throwable t) { CrashLog.diag(c, "update notification", t); return false; }
    }
}
