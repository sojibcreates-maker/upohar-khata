package com.upohar.khata;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Re-arms reminders after a reboot or app update (AlarmManager alarms do not survive either) and the daily update job. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a) || "android.intent.action.LOCKED_BOOT_COMPLETED".equals(a)) {
            ReminderStore.armAll(c);
            if (UpdateChecker.isAuto(c)) UpdateJobService.schedule(c);   // v2.4 daily update check
        }
    }
}
