package com.upohar.khata;

import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** v2.3: prints an existing PDF file through the public PrintManager API (the print spooler re-uses our pages as-is). */
final class PdfFilePrintAdapter extends PrintDocumentAdapter {
    private final File file;
    private final String name;
    private final int pages;

    PdfFilePrintAdapter(File file, String name, int pages) { this.file = file; this.name = name; this.pages = pages; }

    @Override
    public void onLayout(PrintAttributes oldA, PrintAttributes newA, CancellationSignal cancel, LayoutResultCallback cb, Bundle extras) {
        if (cancel != null && cancel.isCanceled()) { cb.onLayoutCancelled(); return; }
        if (file == null || !file.isFile()) { cb.onLayoutFailed("PDF file missing"); return; }
        PrintDocumentInfo info = new PrintDocumentInfo.Builder(name)
                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                .setPageCount(pages > 0 ? pages : PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                .build();
        cb.onLayoutFinished(info, oldA == null || !newA.equals(oldA));
    }

    @Override
    public void onWrite(PageRange[] range, ParcelFileDescriptor dest, CancellationSignal cancel, WriteResultCallback cb) {
        try (InputStream in = new FileInputStream(file); OutputStream out = new FileOutputStream(dest.getFileDescriptor())) {
            byte[] buf = new byte[32768]; int n;
            while ((n = in.read(buf)) > 0) {
                if (cancel != null && cancel.isCanceled()) { cb.onWriteCancelled(); return; }
                out.write(buf, 0, n);
            }
            out.flush();
            cb.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
        } catch (Throwable t) {
            cb.onWriteFailed(String.valueOf(t));
        }
    }
}
