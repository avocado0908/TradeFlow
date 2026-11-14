"use client";
import { useTranslation } from "./language";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { assetPath } from "@/lib/paths";
function PDFPageCanvas({
  pdf,
  pageNumber,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
}) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(holder);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let task: { cancel: () => void } | undefined;
    async function render() {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const viewport = page.getViewport({ scale: 1.5 });
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas is unavailable.");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
        });
        task = renderTask;
        await renderTask.promise;
      } catch (e) {
        if (!cancelled) setError(t("Open the PDF to view this page."));
      }
    }
    void render();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, pageNumber, visible]);
  return (
    <div className="pdf-page" ref={holderRef}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={t("Page {v0} of {v1}", {
          v0: pageNumber,
          v1: pdf.numPages,
        })}
      />
      {error ? <p>{error}</p> : null}
      <span className="pdf-page-count">
        {pageNumber} / {pdf.numPages}
      </span>
    </div>
  );
}
export default function PDFCanvas({ blob }: { blob: Blob }) {
  const { t } = useTranslation();
  const [pdf, setPDF] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    async function load() {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = assetPath("/pdf.worker.min.mjs");
        const data = new Uint8Array(await blob.arrayBuffer());
        if (cancelled) return;
        const task = pdfjs.getDocument({ data });
        destroy = () => {
          void task.destroy();
        };
        const document = await task.promise;
        if (cancelled) {
          await task.destroy();
          return;
        }
        setPDF(document);
      } catch {
        if (!cancelled)
          setError(
            t(
              "This browser could not display the preview. Use Open PDF or Download below.",
            ),
          );
      }
    }
    void load();
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [blob]);
  if (error) return <p className="pdf-render-error">{error}</p>;
  if (!pdf)
    return (
      <div className="pdf-canvas-loading">
        <span className="loading-orbit" />
        {t("Rendering your pages…")}
      </div>
    );
  return (
    <div className="pdf-pages">
      {Array.from({ length: pdf.numPages }, (_, i) => (
        <PDFPageCanvas key={i} pdf={pdf} pageNumber={i + 1} />
      ))}
    </div>
  );
}
