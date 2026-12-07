import com.upohar.khata.JpegPdfWriter;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.file.*;
import javax.imageio.ImageIO;
// Plain-JVM test: feeds JPEG pages (made from the Chromium page renders; v2.3 = 1654x2339 @200 dpi) through JpegPdfWriter.
public class JpegPdfWriterTest {
    public static void main(String[] a) throws Exception {
        String out = a[0];
        try (FileOutputStream fo = new FileOutputStream(out)) {
            JpegPdfWriter w = new JpegPdfWriter(fo);
            for (int i = 1; i < a.length; i++) {
                BufferedImage im = ImageIO.read(new File(a[i]));
                w.addJpegPage(Files.readAllBytes(Paths.get(a[i])), im.getWidth(), im.getHeight());
            }
            boolean threw = false;
            try { w.addJpegPage(new byte[]{1, 2, 3, 4}, 1, 1); } catch (IOException e) { threw = true; }
            if (!threw) throw new AssertionError("non-JPEG accepted");
            w.finish("রাকিবের বিয়ে_হিসাব — تقرير");
            System.out.println("pages=" + w.pageCount());
        }
        try { new JpegPdfWriter(new ByteArrayOutputStream()).finish("x"); throw new AssertionError("empty doc accepted"); }
        catch (IOException e) { System.out.println("empty doc rejected: " + e.getMessage()); }
    }
}
