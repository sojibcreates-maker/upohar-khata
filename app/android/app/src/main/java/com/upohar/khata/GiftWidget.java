package com.upohar.khata;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.text.TextPaint;
import android.text.TextUtils;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** v2.5 home-screen widget: current event, total, today's collection, guests and countdown; tap opens the app.
 *  The page pushes a small JSON (labels already in the user's language) through Android.widgetUpdate(json).
 *  Drawn into a bitmap so the Bangla text uses Tiro Bangla (RemoteViews cannot load an asset font). */
public class GiftWidget extends AppWidgetProvider {
    static final String PREFS = "widget";

    static void save(Context c, String json) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("data", json == null ? "" : json).apply();
        updateAll(c);
    }

    static void updateAll(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            int[] ids = m.getAppWidgetIds(new ComponentName(c, GiftWidget.class));
            for (int id : ids) draw(c, m, id);
        } catch (Throwable t) { CrashLog.diag(c, "widget updateAll", t); }
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) draw(c, m, id); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { draw(c, m, id); }

    private static Typeface font(Context c, String file) { try { return Typeface.createFromAsset(c.getAssets(), "web/fonts/" + file); } catch (Throwable t) { return Typeface.DEFAULT; } }

    static void draw(Context c, AppWidgetManager m, int id) {
        try {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONObject o; try { o = new JSONObject(p.getString("data", "{}")); } catch (Throwable t) { o = new JSONObject(); }
            float dens = c.getResources().getDisplayMetrics().density;
            Bundle op = m.getAppWidgetOptions(id);
            int wDp = op != null ? op.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) : 250;
            int hDp = op != null ? op.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110) : 110;
            if (wDp < 110) wDp = 250; if (hDp < 60) hDp = 110;
            float scale = Math.min(dens, 2.6f);                         // keep the RemoteViews bitmap well under the binder limit
            int W = Math.round(wDp * scale), H = Math.round(Math.min(hDp, 200) * scale);
            Bitmap b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(b);
            int base = Color.parseColor("#C97B84");
            try { String col = o.optString("color", ""); if (col.matches("#[0-9A-Fa-f]{6}")) base = Color.parseColor(col); } catch (Throwable ignored) {}
            int light = blend(base, Color.WHITE, 0.32f);
            Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
            bg.setShader(new LinearGradient(0, 0, W, H, light, base, Shader.TileMode.CLAMP));
            float r = 22 * scale; cv.drawRoundRect(new RectF(0, 0, W, H), r, r, bg);
            String lang = o.optString("lang", "bn"); boolean rtl = o.optBoolean("rtl", false);
            Typeface tf = "ar".equals(lang) ? font(c, "NotoNaskhArabic.ttf") : "bn".equals(lang) ? font(c, "TiroBangla-Regular.ttf") : font(c, "Poppins-Medium.ttf");
            Typeface num = "en".equals(lang) ? font(c, "Poppins-SemiBold.ttf") : tf;
            float pad = 14 * scale; float x = rtl ? W - pad : pad;
            Paint.Align al = rtl ? Paint.Align.RIGHT : Paint.Align.LEFT;
            TextPaint small = tp(tf, 12.5f * scale, 0xEEFFFFFF, al), big = tp(num, 28 * scale, Color.WHITE, al), mid = tp(tf, 13.5f * scale, Color.WHITE, al);
            float avail = W - 2 * pad;
            String head = o.optString("event", "উপহার খাতা"); String kh = o.optString("khata", "");
            float y = pad + small.getTextSize();
            cv.drawText(ell(kh.isEmpty() ? o.optString("app", "উপহার খাতা") : o.optString("app", "") + " · " + kh, small, avail), x, y, small);
            y += mid.getTextSize() * 1.35f;
            cv.drawText(ell(head, mid, avail), x, y, mid);
            String total = o.optString("total", "");
            if (!total.isEmpty()) { y += big.getTextSize() * 1.15f; float bs = big.getTextSize(); while (big.measureText(total) > avail && bs > 14 * scale) { bs -= scale; big.setTextSize(bs); } cv.drawText(total, x, y, big); }
            // countdown is recomputed here so it stays right when the app is not opened for days
            String cd = o.optString("countdown", "");
            String evDate = o.optString("eventDate", ""), tpl = o.optString("cdTpl", "");
            if (!evDate.isEmpty() && !tpl.isEmpty()) {
                try {
                    SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
                    long d = Math.round((f.parse(evDate).getTime() - f.parse(f.format(new Date())).getTime()) / 86400000.0);
                    cd = d > 0 ? tpl.replace("{n}", digits(String.valueOf(d), lang)) : d == 0 ? o.optString("cdToday", "") : "";
                } catch (Throwable ignored) {}
            }
            String today = o.optString("today", "");
            if (!o.optString("todayDate", "").isEmpty() && !o.optString("todayDate", "").equals(new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()))) today = "";
            String line = join(join(today, o.optString("guests", "")), cd);
            if (!line.isEmpty() && y + small.getTextSize() * 1.6f <= H) { y += small.getTextSize() * 1.6f; cv.drawText(ell(line, small, avail), x, y, small); }
            RemoteViews rv = new RemoteViews(c.getPackageName(), R.layout.widget_gift);
            rv.setImageViewBitmap(R.id.w_img, b);
            rv.setContentDescription(R.id.w_img, head + " " + total);
            Intent open = new Intent(c, MainActivity.class); open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            rv.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 7001, open, fl));
            m.updateAppWidget(id, rv);
        } catch (Throwable t) { CrashLog.diag(c, "widget draw", t); }
    }
    private static String join(String a, String b) { if (a == null || a.isEmpty()) return b == null ? "" : b; if (b == null || b.isEmpty()) return a; return a + "  ·  " + b; }
    private static TextPaint tp(Typeface tf, float size, int color, Paint.Align al) { TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG); p.setTypeface(tf); p.setTextSize(size); p.setColor(color); p.setTextAlign(al); return p; }
    private static String ell(String s, TextPaint p, float w) { return TextUtils.ellipsize(s == null ? "" : s, p, w, TextUtils.TruncateAt.END).toString(); }
    private static int blend(int a, int b, float k) { return Color.rgb((int) (Color.red(a) * (1 - k) + Color.red(b) * k), (int) (Color.green(a) * (1 - k) + Color.green(b) * k), (int) (Color.blue(a) * (1 - k) + Color.blue(b) * k)); }
    static String digits(String s, String lang) {
        String d = "bn".equals(lang) ? "০১২৩৪৫৬৭৮৯" : "ar".equals(lang) ? "٠١٢٣٤٥٦٧٨٩" : null; if (d == null) return s;
        StringBuilder sb = new StringBuilder(); for (char ch : s.toCharArray()) sb.append(ch >= '0' && ch <= '9' ? d.charAt(ch - '0') : ch); return sb.toString();
    }
}
