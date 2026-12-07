package com.upohar.khata;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.Charset;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * v2.3 crash reporting, fully on-device. An uncaught exception on ANY thread writes filesDir/crash_log.txt
 * (app version, Android version, device, time, stack trace) and then hands over to the previous default
 * handler, so the app still closes as Android expects. Next launch, the web UI offers to share it.
 * Handled problems (PDF failures, WebView renderer gone, open failures) go to a small diag_log.txt.
 */
final class CrashLog {
    static final String CRASH = "crash_log.txt", LAST = "crash_log_last.txt", DIAG = "diag_log.txt";
    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static volatile boolean installed;

    private CrashLog() {}

    static void install(final Context app) {
        if (installed) return;
        installed = true;
        final Context c = app.getApplicationContext();
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            try {
                StringWriter sw = new StringWriter();
                PrintWriter pw = new PrintWriter(sw);
                pw.println(header(c));
                pw.println("Thread: " + t.getName());
                e.printStackTrace(pw);
                pw.flush();
                write(new File(c.getFilesDir(), CRASH), sw.toString(), false);
            } catch (Throwable ignored) {}
            if (prev != null) prev.uncaughtException(t, e);
            else { android.os.Process.killProcess(android.os.Process.myPid()); System.exit(10); }
        });
    }

    static String header(Context c) {
        String ver = "?";
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            ver = pi.versionName + " (" + (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode) + ")";
        } catch (Throwable ignored) {}
        return "উপহার খাতা crash report\nApp: " + ver + "\nAndroid: " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")" +
                "\nDevice: " + Build.MANUFACTURER + " " + Build.MODEL + " (" + Build.DEVICE + ")" +
                "\nTime: " + new SimpleDateFormat("yyyy-MM-dd HH:mm:ss Z", Locale.US).format(new Date());
    }

    /** Appends one line about a handled problem (keeps the file under ~16 KB). */
    static void diag(Context c, String what) {
        try {
            File f = new File(c.getFilesDir(), DIAG);
            String line = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date()) + "  " + what + "\n";
            if (f.length() > 16 * 1024) {
                String old = read(f);
                write(f, old.substring(old.length() / 2) + line, false);
            } else write(f, line, true);
        } catch (Throwable ignored) {}
    }

    static void diag(Context c, String what, Throwable t) {
        StringWriter sw = new StringWriter();
        try { t.printStackTrace(new PrintWriter(sw)); } catch (Throwable ignored) {}
        String s = sw.toString();
        diag(c, what + ": " + (s.length() > 1500 ? s.substring(0, 1500) + "…" : s));
    }

    static String read(File f) {
        if (f == null || !f.isFile()) return "";
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) Math.min(f.length(), 256 * 1024)];
            int n = 0, r;
            while (n < b.length && (r = in.read(b, n, b.length - n)) > 0) n += r;
            return new String(b, 0, n, UTF8);
        } catch (Throwable t) { return ""; }
    }

    static void write(File f, String s, boolean append) throws Exception {
        try (FileOutputStream o = new FileOutputStream(f, append)) { o.write(s.getBytes(UTF8)); }
    }
}
