package com.upohar.khata;

import android.app.Application;

/** v2.3: installs the crash logger before any activity, receiver or WebView code runs. */
public class App extends Application {
    @Override public void onCreate() {
        super.onCreate();
        CrashLog.install(this);
    }
}
