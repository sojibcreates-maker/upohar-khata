package com.upohar.khata;

import org.json.JSONObject;

/** Test-only bridge to UpdateChecker's package-private helpers. */
public final class UpdateCheckerAccess {
    public static int compare(String a, String b) { return UpdateChecker.compare(a, b); }
    public static String clean(String v) { return UpdateChecker.clean(v); }
    public static JSONObject parseRelease(JSONObject j) throws Exception { return UpdateChecker.parseRelease(j); }
    public static String snippet(String md) { return UpdateChecker.snippet(md); }
}
