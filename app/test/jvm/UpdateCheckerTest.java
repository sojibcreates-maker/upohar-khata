import com.upohar.khata.UpdateCheckerAccess;
import org.json.JSONArray;
import org.json.JSONObject;

/** Plain-JVM test of the pure parts of UpdateChecker (version compare, release JSON parsing, notes snippet).
 *  Classpath: org.json jar BEFORE android.jar (android.jar's org.json is a stub). See app/README.md v2.4. */
public class UpdateCheckerTest {
    static int n = 0;
    static void ok(String name, boolean c) { n++; if (!c) throw new AssertionError("FAIL " + name); System.out.println("ok " + n + " " + name); }
    public static void main(String[] a) throws Exception {
        ok("2.4 > 2.3", UpdateCheckerAccess.compare("2.4", "2.3") > 0);
        ok("v2.4 == 2.4.0", UpdateCheckerAccess.compare("v2.4", "2.4.0") == 0);
        ok("2.10 > 2.9", UpdateCheckerAccess.compare("2.10", "2.9") > 0);
        ok("2.5-beta < 2.5", UpdateCheckerAccess.compare("2.5-beta.1", "2.5") < 0);
        ok("garbage lowest", UpdateCheckerAccess.compare("x", "1.0") < 0);
        ok("clean v2.4.0 → 2.4", "2.4".equals(UpdateCheckerAccess.clean("v2.4.0")));
        JSONObject rel = new JSONObject().put("tag_name", "v2.5").put("body", "## নতুন\n- আপডেট\n- **PDF**").put("html_url", "https://github.com/x/y/releases/tag/v2.5")
            .put("assets", new JSONArray()
                .put(new JSONObject().put("name", "UpoharKhata-2.5-Linux-x64.AppImage").put("browser_download_url", "https://g/a"))
                .put(new JSONObject().put("name", "UpoharKhata-2.5.apk").put("browser_download_url", "https://g/apk")));
        JSONObject p = UpdateCheckerAccess.parseRelease(rel);
        ok("parse version", "2.5".equals(p.getString("version")));
        ok("parse apk url", "https://g/apk".equals(p.getString("apk")));
        ok("draft ignored", UpdateCheckerAccess.parseRelease(new JSONObject(rel.toString()).put("draft", true)) == null);
        ok("prerelease ignored", UpdateCheckerAccess.parseRelease(new JSONObject(rel.toString()).put("prerelease", true)) == null);
        JSONObject noApk = new JSONObject(rel.toString()); noApk.put("assets", new JSONArray().put(new JSONObject().put("name", "other.apk").put("browser_download_url", "https://g/o")));
        ok("fallback any .apk", "https://g/o".equals(UpdateCheckerAccess.parseRelease(noApk).getString("apk")));
        String s = UpdateCheckerAccess.snippet(rel.getString("body"));
        ok("snippet plain: " + s, s.equals("নতুন · • আপডেট · • PDF"));
        System.out.println("ALL " + n + " UpdateChecker JVM tests passed");
    }
}
