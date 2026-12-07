package com.upohar.khata;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Minimal PDF 1.4 writer: one full-page JPEG image per A4 page (DCTDecode, so the JPEG bytes are embedded
 * as-is and the file stays small). Pure java.io — no Android API, no hidden API, unit-testable on a JVM.
 * Pages are streamed to the OutputStream as they are added, so only one page image is ever in memory.
 */
public final class JpegPdfWriter {
    public static final float A4_W = 595.28f, A4_H = 841.89f; // points

    private static final Charset LATIN1 = Charset.forName("ISO-8859-1");
    private final OutputStream out;
    private long pos = 0;
    private final List<Long> offsets = new ArrayList<>(); // index = object number - 1
    private final List<Integer> pageObjs = new ArrayList<>();
    private boolean closed = false;

    public JpegPdfWriter(OutputStream out) throws IOException {
        this.out = out;
        // objects 1 (catalog) and 2 (pages) are written at the end; reserve their numbers
        offsets.add(-1L); offsets.add(-1L);
        raw("%PDF-1.4\n");
        bytes(new byte[]{'%', (byte) 0xE2, (byte) 0xE3, (byte) 0xCF, (byte) 0xD3, '\n'});
    }

    private void raw(String s) throws IOException { bytes(s.getBytes(LATIN1)); }
    private void bytes(byte[] b) throws IOException { out.write(b); pos += b.length; }
    private int newObj() { offsets.add(-1L); return offsets.size(); }
    private void begin(int num) throws IOException { offsets.set(num - 1, pos); raw(num + " 0 obj\n"); }
    private static String f(float v) { return String.format(Locale.US, "%.2f", v); }

    public int pageCount() { return pageObjs.size(); }

    /** Adds one A4 page showing the whole JPEG (pxW × pxH pixels) stretched over the page. */
    public void addJpegPage(byte[] jpeg, int pxW, int pxH) throws IOException {
        if (closed) throw new IOException("writer closed");
        if (jpeg == null || jpeg.length < 4 || (jpeg[0] & 0xFF) != 0xFF || (jpeg[1] & 0xFF) != 0xD8) throw new IOException("not a JPEG");
        int img = newObj();
        begin(img);
        raw("<< /Type /XObject /Subtype /Image /Width " + pxW + " /Height " + pxH +
                " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpeg.length + " >>\nstream\n");
        bytes(jpeg);
        raw("\nendstream\nendobj\n");
        byte[] content = ("q " + f(A4_W) + " 0 0 " + f(A4_H) + " 0 0 cm /Im0 Do Q\n").getBytes(LATIN1);
        int cont = newObj();
        begin(cont);
        raw("<< /Length " + content.length + " >>\nstream\n");
        bytes(content);
        raw("endstream\nendobj\n");
        int page = newObj();
        begin(page);
        raw("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + f(A4_W) + " " + f(A4_H) + "] /Resources << /XObject << /Im0 " + img +
                " 0 R >> >> /Contents " + cont + " 0 R >>\nendobj\n");
        pageObjs.add(page);
    }

    /** UTF-16BE hex string, so Bangla/Arabic titles survive. */
    private static String pdfText(String s) {
        StringBuilder b = new StringBuilder("<FEFF");
        for (char c : s.toCharArray()) b.append(String.format(Locale.US, "%04X", (int) c));
        return b.append('>').toString();
    }

    /** Writes the page tree, catalog, info, xref and trailer. Does not close the underlying stream. */
    public void finish(String title) throws IOException {
        if (closed) return;
        if (pageObjs.isEmpty()) throw new IOException("no pages");
        closed = true;
        begin(2);
        StringBuilder kids = new StringBuilder();
        for (int p : pageObjs) kids.append(p).append(" 0 R ");
        raw("<< /Type /Pages /Kids [" + kids + "] /Count " + pageObjs.size() + " >>\nendobj\n");
        begin(1);
        raw("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
        int info = newObj();
        begin(info);
        raw("<< /Producer (Upohar Khata) /Title " + pdfText(title == null ? "" : title) + " >>\nendobj\n");
        long xref = pos;
        raw("xref\n0 " + (offsets.size() + 1) + "\n0000000000 65535 f \n");
        for (long o : offsets) raw(String.format(Locale.US, "%010d 00000 n \n", o));
        raw("trailer\n<< /Size " + (offsets.size() + 1) + " /Root 1 0 R /Info " + info + " 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
        out.flush();
    }
}
