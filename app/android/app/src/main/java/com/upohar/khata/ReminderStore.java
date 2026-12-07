package com.upohar.khata;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/** Keeps the reminder schedule in SharedPreferences so it survives reboots, and arms AlarmManager. */
public final class ReminderStore {
    private static final String PREFS = "reminders";
    private static final String KEY = "list";

    private ReminderStore() {}

    private static PendingIntent pi(Context c, String id, String title, String body, int flags) {
        Intent i = new Intent(c, ReminderReceiver.class);
        i.setAction("com.upohar.khata.REMINDER." + id);
        i.putExtra("id", id);
        if (title != null) i.putExtra("title", title);
        if (body != null) i.putExtra("body", body);
        int f = flags | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(c, id.hashCode(), i, f);
    }

    /** Replace the whole schedule with the given JSON array [{id, at, title, body}]. */
    public static synchronized void sync(Context c, String json) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray old = new JSONArray(sp.getString(KEY, "[]"));
            for (int i = 0; i < old.length(); i++) {
                PendingIntent p = pi(c, old.getJSONObject(i).getString("id"), null, null, PendingIntent.FLAG_NO_CREATE);
                if (p != null) { am.cancel(p); p.cancel(); }
            }
        } catch (Exception ignored) {}
        sp.edit().putString(KEY, json == null ? "[]" : json).apply();
        armAll(c);
    }

    /** Arm every stored reminder that is still in the future (used after sync and on boot). */
    public static synchronized void armAll(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        try {
            JSONArray arr = new JSONArray(sp.getString(KEY, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                long at = o.optLong("at", 0);
                if (at <= now) continue;
                PendingIntent p = pi(c, o.getString("id"), o.optString("title"), o.optString("body"), PendingIntent.FLAG_UPDATE_CURRENT);
                if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
                else am.set(AlarmManager.RTC_WAKEUP, at, p);
            }
        } catch (Exception ignored) {}
    }
}
