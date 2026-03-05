import { ExternalLink, FileText, LocateFixed } from "lucide-react";
import { LiteReference, LiteReferenceChunk, LiteReferenceDocAgg } from "@/types/domain";

interface ReferenceDocItem {
  id: string;
  name: string;
  count: number;
  maxSimilarity: number;
  snippet: string;
  chunkIndex: number;
}

export interface SourceReferenceOpenPayload {
  docId: string;
  docName: string;
  chunkIndex?: number;
}

function toArrayDocAggs(
  docAggs: LiteReference["doc_aggs"],
): LiteReferenceDocAgg[] {
  if (!docAggs) {
    return [];
  }
  if (Array.isArray(docAggs)) {
    return docAggs;
  }
  return Object.values(docAggs);
}

function normalizeSnippet(value?: string | null): string {
  if (!value) {
    return "";
  }
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) {
    return "";
  }
  const limit = 140;
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

function buildReferenceDocs(reference: LiteReference): ReferenceDocItem[] {
  const docs = new Map<string, ReferenceDocItem>();
  const chunks = Array.isArray(reference.chunks) ? reference.chunks : [];

  const upsertDoc = (
    key: string,
    name: string,
    count = 0,
    similarity = 0,
    snippet = "",
    chunkIndex = -1,
  ) => {
    const existing = docs.get(key);
    if (!existing) {
      docs.set(key, {
        id: key,
        name,
        count,
        maxSimilarity: similarity,
        snippet,
        chunkIndex,
      });
      return;
    }
    existing.count = Math.max(existing.count, count);
    existing.maxSimilarity = Math.max(existing.maxSimilarity, similarity);
    if (!existing.snippet && snippet) {
      existing.snippet = snippet;
    }
    if (existing.chunkIndex < 0 && chunkIndex >= 0) {
      existing.chunkIndex = chunkIndex;
    }
  };

  toArrayDocAggs(reference.doc_aggs).forEach((item) => {
    const docId = item.doc_id || item.doc_name;
    if (!docId) {
      return;
    }
    upsertDoc(docId, item.doc_name || "未命名文档", item.count ?? 0, 0, "");
  });

  chunks.forEach((chunk: LiteReferenceChunk, index) => {
    const docId = chunk.document_id || chunk.document_name || chunk.id;
    if (!docId) {
      return;
    }
    const similarity = chunk.similarity ?? chunk.vector_similarity ?? chunk.term_similarity ?? 0;
    const snippet = normalizeSnippet(chunk.content);
    upsertDoc(docId, chunk.document_name || "未命名文档", 0, similarity, snippet, index);
    const target = docs.get(docId);
    if (target) {
      target.count += 1;
    }
  });

  return [...docs.values()]
    .filter((item) => item.name.trim())
    .sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      return b.maxSimilarity - a.maxSimilarity;
    });
}

export function SourceReferenceList({
  reference,
  onOpenReference,
}: {
  reference?: LiteReference;
  onOpenReference?: (payload: SourceReferenceOpenPayload) => void;
}) {
  if (!reference) {
    return null;
  }
  const docs = buildReferenceDocs(reference);
  if (docs.length === 0) {
    return null;
  }

  return (
    <section className="mt-4 rounded-2xl bg-[#f4f7fb] px-3.5 py-3">
      <div className="mb-2.5 flex items-center gap-1.5 text-[12px] text-text-secondary">
        <FileText className="size-3.5" />
        <span>来源文档</span>
      </div>
      <ul className="space-y-2">
        {docs.map((item) => (
          <li key={item.id}>
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                className="w-full rounded-xl bg-white/95 px-3 py-2.5 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06)] hover:bg-white"
                onClick={() =>
                  onOpenReference?.({
                    docId: item.id,
                    docName: item.name,
                    chunkIndex: item.chunkIndex >= 0 ? item.chunkIndex : undefined,
                  })
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-text-primary">{item.name}</p>
                  <span className="shrink-0 text-[11px] text-text-muted">命中 {item.count} 片段</span>
                </div>
                {item.snippet && (
                  <p className="mt-1.5 text-[12px] leading-5 text-text-secondary">
                    {item.snippet}
                  </p>
                )}
                <div className="mt-2 flex items-center gap-2 text-[11px] text-[#7b8594]">
                  {item.chunkIndex >= 0 ? (
                    <>
                      <LocateFixed className="size-3.5" />
                      <span>点击预览并定位片段</span>
                    </>
                  ) : (
                    <>
                      <ExternalLink className="size-3.5" />
                      <span>点击预览源文件</span>
                    </>
                  )}
                </div>
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
