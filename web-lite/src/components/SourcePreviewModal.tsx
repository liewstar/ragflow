import * as Dialog from "@radix-ui/react-dialog";
import {
  ExternalLink,
  FileText,
  LocateFixed,
  Loader2,
  SearchCode,
  X,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type PDFPageProxy, type RenderTask } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Button } from "@/components/ui/Button";
import { fetchDocumentPreviewResource } from "@/services/document-service";
import { LiteReferenceChunk } from "@/types/domain";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface SourcePreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  documentName: string;
  chunks: LiteReferenceChunk[];
  selectedChunkIndex: number;
  onSelectChunkIndex: (index: number) => void;
}

interface PdfRenderMetrics {
  viewportWidth: number;
  viewportHeight: number;
  baseWidth: number;
  baseHeight: number;
}

function normalizeSnippet(text?: string | null): string {
  if (!text) {
    return "无可显示片段";
  }
  const content = text.replace(/\s+/g, " ").trim();
  if (!content) {
    return "无可显示片段";
  }
  return content;
}

function normalizePositionRows(positions?: LiteReferenceChunk["positions"]): number[][] {
  if (!Array.isArray(positions) || positions.length === 0) {
    return [];
  }
  if (Array.isArray(positions[0])) {
    return (positions as number[][]).filter((row) => Array.isArray(row) && row.length >= 5);
  }
  if (typeof positions[0] === "number") {
    return [positions as number[]];
  }
  return [];
}

function getChunkPage(chunk?: LiteReferenceChunk): number | null {
  if (!chunk) {
    return null;
  }
  const rows = normalizePositionRows(chunk.positions);
  if (rows.length === 0) {
    return null;
  }
  const raw = Number(rows[0][0]);
  if (!Number.isFinite(raw)) {
    return null;
  }
  const page = Math.floor(raw);
  return page > 0 ? page : 1;
}

function getChunkPageText(chunk?: LiteReferenceChunk): string {
  const page = getChunkPage(chunk);
  return page ? `第 ${page} 页` : "未提供页码";
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function mapPositionToRect(position: number[], metrics: PdfRenderMetrics) {
  const x1 = Number(position[1] ?? 0);
  const x2 = Number(position[2] ?? 0);
  const y1 = Number(position[3] ?? 0);
  const y2 = Number(position[4] ?? 0);

  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);

  const left = (minX / metrics.baseWidth) * metrics.viewportWidth;
  const width = Math.max(2, ((maxX - minX) / metrics.baseWidth) * metrics.viewportWidth);
  let top = (minY / metrics.baseHeight) * metrics.viewportHeight;
  const height = Math.max(2, ((maxY - minY) / metrics.baseHeight) * metrics.viewportHeight);

  // Fallback for bottom-origin Y coordinates.
  const outOfTopBounds = top + height > metrics.viewportHeight + 8 || top < -8;
  if (outOfTopBounds) {
    top = metrics.viewportHeight - (maxY / metrics.baseHeight) * metrics.viewportHeight;
  }

  return { left, top, width, height };
}

export function SourcePreviewModal({
  open,
  onOpenChange,
  documentId,
  documentName,
  chunks,
  selectedChunkIndex,
  onSelectChunkIndex,
}: SourcePreviewModalProps) {
  const objectUrlRef = useRef("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const [resourceUrl, setResourceUrl] = useState("");
  const [contentType, setContentType] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [pdfDocVersion, setPdfDocVersion] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1.25);
  const [metrics, setMetrics] = useState<PdfRenderMetrics | null>(null);

  const selectedChunk = chunks[selectedChunkIndex];
  const selectedPage = getChunkPage(selectedChunk);
  const selectedChunkPositions = useMemo(
    () => normalizePositionRows(selectedChunk?.positions),
    [selectedChunk],
  );

  const hasChunks = chunks.length > 0;
  const isPdf =
    contentType.toLowerCase().includes("pdf") || documentName.toLowerCase().endsWith(".pdf");
  const isImage =
    contentType.toLowerCase().startsWith("image/") ||
    /\.(png|jpg|jpeg|gif|webp|bmp|svg)$/i.test(documentName);

  useEffect(() => {
    if (!open || !documentId) {
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");

    fetchDocumentPreviewResource(documentId, controller.signal)
      .then((resource) => {
        if (controller.signal.aborted) {
          return;
        }
        const url = URL.createObjectURL(resource.blob);
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
        }
        objectUrlRef.current = url;
        setResourceUrl(url);
        setContentType(resource.contentType);
      })
      .catch((reason) => {
        if (controller.signal.aborted) {
          return;
        }
        setError(reason instanceof Error ? reason.message : "预览加载失败");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [open, documentId]);

  useEffect(() => {
    if (!open || !isPdf || !resourceUrl) {
      return;
    }

    let disposed = false;
    setPdfLoading(true);
    setPdfError("");

    const loadingTask = getDocument(resourceUrl);
    loadingTask.promise
      .then((doc) => {
        if (disposed) {
          void doc.destroy();
          return;
        }
        pdfDocRef.current = doc;
        setPdfPageCount(doc.numPages);
        setPdfDocVersion((prev) => prev + 1);
        const initialPage = clamp(selectedPage ?? currentPage, 1, doc.numPages);
        setCurrentPage(initialPage);
      })
      .catch((reason) => {
        if (disposed) {
          return;
        }
        setPdfError(reason instanceof Error ? reason.message : "PDF 解析失败");
      })
      .finally(() => {
        if (!disposed) {
          setPdfLoading(false);
        }
      });

    return () => {
      disposed = true;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
      if (pdfDocRef.current) {
        void pdfDocRef.current.destroy();
      }
      pdfDocRef.current = null;
      setPdfPageCount(0);
      setPdfDocVersion(0);
      setMetrics(null);
      void loadingTask.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isPdf, resourceUrl]);

  useEffect(() => {
    if (!selectedPage || !isPdf) {
      return;
    }
    setCurrentPage(selectedPage);
  }, [selectedPage, selectedChunkIndex, isPdf]);

  useEffect(() => {
    if (!open || !isPdf) {
      return;
    }
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || currentPage < 1) {
      return;
    }

    let cancelled = false;
    const targetPage = clamp(currentPage, 1, Math.max(1, doc.numPages));
    if (targetPage !== currentPage) {
      setCurrentPage(targetPage);
      return;
    }

    setPdfLoading(true);
    setPdfError("");
    setMetrics(null);

    const render = async () => {
      try {
        const page: PDFPageProxy = await doc.getPage(targetPage);
        if (cancelled) {
          return;
        }

        const viewport = page.getViewport({ scale: zoom });
        const baseViewport = page.getViewport({ scale: 1 });
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("无法初始化 PDF 渲染上下文");
        }

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        renderTaskRef.current?.cancel();
        renderTaskRef.current = page.render({ canvasContext: context, viewport });
        await renderTaskRef.current.promise;
        if (cancelled) {
          return;
        }

        setMetrics({
          viewportWidth: viewport.width,
          viewportHeight: viewport.height,
          baseWidth: baseViewport.width,
          baseHeight: baseViewport.height,
        });
      } catch (reason) {
        if (cancelled) {
          return;
        }
        setPdfError(reason instanceof Error ? reason.message : "PDF 页面渲染失败");
      } finally {
        if (!cancelled) {
          setPdfLoading(false);
        }
      }
    };

    void render();

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
    };
  }, [open, isPdf, currentPage, zoom, pdfDocVersion]);

  useEffect(() => {
    return () => {
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
      if (pdfDocRef.current) {
        void pdfDocRef.current.destroy();
      }
      pdfDocRef.current = null;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const fallbackPreviewSrc = useMemo(() => {
    if (!resourceUrl) {
      return "";
    }
    if (isPdf && selectedPage) {
      return `${resourceUrl}#page=${selectedPage}&view=FitH`;
    }
    return resourceUrl;
  }, [isPdf, resourceUrl, selectedPage]);

  const currentPageHighlights = useMemo(() => {
    if (!metrics) {
      return [];
    }
    return selectedChunkPositions
      .filter((row) => Number(row[0]) === currentPage)
      .map((row) => mapPositionToRect(row, metrics));
  }, [selectedChunkPositions, metrics, currentPage]);

  const canFlipPage = pdfPageCount > 1;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0f172a]/34 backdrop-blur-[1.5px]" />
        <Dialog.Content className="fixed inset-0 z-[60] overflow-hidden bg-[#f8fafc] outline-none md:left-1/2 md:top-1/2 md:h-[86vh] md:w-[min(1320px,96vw)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:shadow-[0_28px_80px_rgba(15,23,42,0.32)]">
          <header className="flex h-12 md:h-14 items-center justify-between border-b border-[#e3e8f0] bg-white/92 px-3 md:px-4 backdrop-blur">
            <div className="min-w-0">
              <Dialog.Title className="truncate text-[13px] md:text-[14px] font-semibold text-text-primary">
                {documentName || "来源文档"}
              </Dialog.Title>
              <p className="mt-0.5 text-[11px] md:text-[12px] text-text-muted">
                {selectedChunk ? `定位到 ${getChunkPageText(selectedChunk)}` : "预览源文件"}
              </p>
            </div>

            <div className="flex items-center gap-1 md:gap-1.5">
              {isPdf && !loading && !error && (
                <div className="mr-0.5 md:mr-1 flex items-center gap-1 rounded-lg bg-[#f1f4f8] px-1 py-1">
                  <button
                    type="button"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-white disabled:opacity-45"
                    onClick={() => setCurrentPage((prev) => clamp(prev - 1, 1, pdfPageCount || 1))}
                    disabled={!canFlipPage || currentPage <= 1 || pdfLoading}
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <span className="min-w-[58px] md:min-w-[72px] text-center text-[10px] md:text-[11px] font-medium text-[#4b5565]">
                    {Math.max(1, currentPage)} / {Math.max(1, pdfPageCount)}
                  </span>
                  <button
                    type="button"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-white disabled:opacity-45"
                    onClick={() => setCurrentPage((prev) => clamp(prev + 1, 1, pdfPageCount || 1))}
                    disabled={!canFlipPage || currentPage >= pdfPageCount || pdfLoading}
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              )}

              {isPdf && !loading && !error && (
                <div className="mr-0.5 md:mr-1 hidden sm:flex items-center gap-1 rounded-lg bg-[#f1f4f8] px-1 py-1">
                  <button
                    type="button"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-white disabled:opacity-45"
                    onClick={() => setZoom((prev) => clamp(Number((prev - 0.1).toFixed(2)), 0.8, 2.2))}
                    disabled={pdfLoading}
                  >
                    <ZoomOut className="size-4" />
                  </button>
                  <span className="min-w-[48px] text-center text-[11px] font-medium text-[#4b5565]">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-text-secondary hover:bg-white disabled:opacity-45"
                    onClick={() => setZoom((prev) => clamp(Number((prev + 0.1).toFixed(2)), 0.8, 2.2))}
                    disabled={pdfLoading}
                  >
                    <ZoomIn className="size-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[11px] md:text-[12px] text-text-secondary hover:bg-[#f1f4f8] disabled:opacity-50"
                onClick={() => {
                  if (fallbackPreviewSrc) {
                    window.open(fallbackPreviewSrc, "_blank", "noopener,noreferrer");
                  }
                }}
                disabled={!fallbackPreviewSrc}
              >
                <ExternalLink className="size-3.5" />
                <span className="hidden sm:inline">新窗口打开</span>
              </button>

              <Dialog.Close asChild>
                <button
                  type="button"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-text-secondary hover:bg-[#f1f4f8]"
                >
                  <X className="size-4" />
                </button>
              </Dialog.Close>
            </div>
          </header>

          <div className="flex h-[calc(100dvh-48px)] min-h-0 flex-col md:h-[calc(86vh-56px)] md:flex-row">
            <aside className="w-full md:w-[330px] md:min-w-[270px] bg-[#f4f7fb] border-b border-[#e3e8f0] md:border-b-0 md:border-r md:border-[#e3e8f0]">
              <div className="flex items-center gap-2 px-4 py-3 text-[12px] font-medium text-[#5f6c7d]">
                <SearchCode className="size-3.5" />
                <span>命中片段</span>
              </div>
              <div className="max-h-[32vh] overflow-auto px-2.5 pb-3 md:h-[calc(86vh-56px-42px)] md:max-h-none">
                {hasChunks ? (
                  <ul className="space-y-1.5">
                    {chunks.map((chunk, index) => {
                      const active = index === selectedChunkIndex;
                      return (
                        <li key={`${chunk.id ?? chunk.document_id ?? "chunk"}-${index}`}>
                          <button
                            type="button"
                            className={`w-full rounded-xl px-3 py-2.5 text-left ${
                              active
                                ? "bg-white shadow-[0_2px_10px_rgba(15,23,42,0.08)]"
                                : "bg-transparent hover:bg-[#edf2f8]"
                            }`}
                            onClick={() => onSelectChunkIndex(index)}
                          >
                            <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[#7a8594]">
                              <LocateFixed className="size-3.5" />
                              <span>{getChunkPageText(chunk)}</span>
                            </div>
                            <p className="max-h-[72px] overflow-hidden text-[12px] leading-5 text-text-primary">
                              {normalizeSnippet(chunk.content)}
                            </p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="px-2 py-4 text-[12px] text-text-muted">当前回答没有返回可定位片段。</div>
                )}
              </div>
            </aside>

            <section className="min-w-0 flex-1 bg-[#eef2f7]">
              {loading ? (
                <div className="flex h-full items-center justify-center text-text-secondary">
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  正在加载源文件...
                </div>
              ) : error ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-text-secondary">
                  <FileText className="size-7 text-text-muted" />
                  <p className="max-w-[420px] text-sm">{error}</p>
                  <Button
                    type="button"
                    onClick={() => {
                      if (documentId) {
                        onOpenChange(false);
                        requestAnimationFrame(() => onOpenChange(true));
                      }
                    }}
                  >
                    重新加载
                  </Button>
                </div>
              ) : !resourceUrl ? (
                <div className="flex h-full items-center justify-center text-sm text-text-secondary">暂无可预览文件</div>
              ) : isImage ? (
                <div className="h-full overflow-auto p-3 md:p-5">
                  <img src={resourceUrl} alt={documentName} className="mx-auto max-w-full rounded-xl shadow-[0_12px_30px_rgba(15,23,42,0.12)]" />
                </div>
              ) : isPdf ? (
                <div className="h-full overflow-auto p-3 md:p-5">
                  {pdfError ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-text-secondary">
                      <FileText className="size-7 text-text-muted" />
                      <p>{pdfError}</p>
                    </div>
                  ) : (
                    <div className="relative mx-auto w-fit">
                      <canvas
                        ref={canvasRef}
                        data-role="pdf-canvas"
                        className={`block rounded-[10px] bg-white shadow-[0_16px_40px_rgba(15,23,42,0.18)] transition-opacity duration-150 ${
                          metrics ? "opacity-100" : "opacity-0"
                        }`}
                      />
                      {metrics && currentPageHighlights.length > 0 && (
                        <div
                          data-role="pdf-highlight-layer"
                          className="pointer-events-none absolute left-0 top-0"
                          style={{ width: `${metrics.viewportWidth}px`, height: `${metrics.viewportHeight}px` }}
                        >
                          {currentPageHighlights.map((rect, index) => (
                            <div
                              key={`hl-${index}`}
                              data-role="pdf-highlight-rect"
                              className="absolute rounded-[4px] border border-[#f59e0b] bg-[#fbbf24]/25 shadow-[0_0_0_1px_rgba(251,191,36,0.16)]"
                              style={{
                                left: `${rect.left}px`,
                                top: `${rect.top}px`,
                                width: `${rect.width}px`,
                                height: `${rect.height}px`,
                              }}
                            />
                          ))}
                        </div>
                      )}
                      {pdfLoading && (
                        <div className="absolute inset-0 flex items-center justify-center rounded-[10px] bg-white/76 backdrop-blur-[1px]">
                          <Loader2 className="mr-2 size-4 animate-spin text-text-secondary" />
                          <span className="text-sm text-text-secondary">渲染页面中...</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <iframe
                  title={documentName || "来源文档预览"}
                  src={resourceUrl}
                  className="h-full w-full border-0"
                />
              )}
            </section>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
