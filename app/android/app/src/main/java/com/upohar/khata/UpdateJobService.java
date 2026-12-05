package com.upohar.khata;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** v2.4: daily background update check (JobScheduler, needs any network, persisted across reboots;
 *  BootReceiver re-schedules it as well). Posts the update notification once per version. */
public class UpdateJobService extends JobService {
    static final int JOB_ID = 4201;
    static final long DAY = 24L * 3600 * 1000;

    static void schedule(Context c) {
        try {
            JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (js == null) return;
            if (js.getPendingJob(JOB_ID) != null) return;      // already scheduled: keep its timing
            JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(c, UpdateJobService.class))
                    .setPeriodic(DAY)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .build();
            js.schedule(job);
        } catch (Throwable t) { CrashLog.diag(c, "update schedule", t); }
    }

    static void cancel(Context c) {
        try { JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); if (js != null) js.cancel(JOB_ID); }
        catch (Throwable ignored) {}
    }

    @Override
    public boolean onStartJob(final JobParameters params) {
        if (!UpdateChecker.isAuto(this)) return false;
        final Context c = getApplicationContext();
        new Thread(() -> {
            try { UpdateChecker.checkNow(c, true); } catch (Throwable t) { CrashLog.diag(c, "update job", t); }
            jobFinished(params, false);
        }, "update-job").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) { return true; }
}
