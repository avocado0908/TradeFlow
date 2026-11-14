"use client";
import { useTranslation, TranslatedText } from "./language";
import { useEffect, useState } from "react";
import { assetPath } from "@/lib/paths";
import dynamic from "next/dynamic";
const PDFCanvas = dynamic(() => import("./pdf-canvas"), {
  ssr: false,
  loading: () => (
    <div className="pdf-canvas-loading">
      <TranslatedText text="Loading the preview…" />
    </div>
  ),
});
import { Download, ExternalLink, FileText, RefreshCw } from "lucide-react";
import { Sheet } from "./ui/sheet";
import { Button } from "./ui/button";
import { useWorkspace } from "./workspace-provider";
import { paidCents, type BusinessDocument } from "@/lib/model";
import { documentPDFFilename } from "@/pdf/filename";
export async function fetchPDF(doc: BusinessDocument, signal?: AbortSignal) {
  if (signal?.aborted)
    throw new DOMException("PDF generation cancelled", "AbortError");
  const { pdfRequestSchema } = await import("@/lib/validation");
  const parsed = pdfRequestSchema.parse({
    kind: doc.kind,
    data:
      doc.kind === "invoice"
        ? { ...doc.data, amountPaidCents: paidCents(doc) }
        : doc.data,
    business: doc.business,
  });
  const { generateBrowserPDF } = await import("@/pdf/browser");
  const blob = await generateBrowserPDF(
    parsed.kind,
    parsed.data,
    parsed.business,
    assetPath("/jpglass-logo.png?v=balustrades-20261113"),
  );
  if (signal?.aborted)
    throw new DOMException("PDF generation cancelled", "AbortError");
  return blob;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function pdfFilename(doc: BusinessDocument) {
  return documentPDFFilename(doc.kind, doc.data);
}
export function PDFPreview({
  doc,
  onClose,
}: {
  doc: BusinessDocument;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    let objectURL = "";
    setError("");
    setBlob(null);
    setUrl("");
    fetchPDF(doc, abort.signal)
      .then((b) => {
        if (abort.signal.aborted) return;
        objectURL = URL.createObjectURL(b);
        setBlob(b);
        setUrl(objectURL);
      })
      .catch((e) => {
        if (!abort.signal.aborted)
          setError(
            e instanceof Error ? e.message : t("Unable to generate PDF."),
          );
      });
    return () => {
      abort.abort();
      if (objectURL) URL.revokeObjectURL(objectURL);
    };
  }, [doc, retry]);
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("PDF preview")}
      description={t("{v0} · Original JP Glass document design", {
        v0: doc.data.number,
      })}
      wide
      layout="preview"
    >
      <div className="pdf-preview">
        {error ? (
          <div className="empty-state">
            <FileText size={30} />
            <h3>{t("We couldn’t prepare this PDF.")}</h3>
            <p>{error}</p>
            <Button onClick={() => setRetry(retry + 1)}>
              <RefreshCw size={15} />
              {t("Try again")}
            </Button>
          </div>
        ) : url ? (
          <>
            <div className="pdf-mobile-hint">
              <FileText size={18} />
              <p>
                {t("Your PDF is ready.")}
                <small>
                  {t("On a phone, use “Open PDF” for the best view.")}
                </small>
              </p>
            </div>
            <div className="pdf-canvas-container">
              {blob ? <PDFCanvas blob={blob} /> : null}
            </div>
            <div className="pdf-actions">
              <Button asChild variant="secondary">
                <a href={url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={16} />
                  {t("Open PDF")}
                </a>
              </Button>
              <Button
                onClick={() => {
                  if (blob) downloadBlob(blob, pdfFilename(doc));
                }}
              >
                <Download size={16} />
                {t("Download PDF")}
              </Button>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <span className="loading-orbit" />
            <h3>{t("Preparing your document…")}</h3>
            <p>{t("Checking the numbers and putting everything in place.")}</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}
