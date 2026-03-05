import { RunningStatus } from "@/constants/domain";
import { apiClient } from "@/services/api-client";
import { LiteDocument, LiteKB } from "@/types/domain";

export async function listKnowledgeBases(page = 1, pageSize = 200): Promise<LiteKB[]> {
  const { data } = await apiClient.request<{ kbs: LiteKB[]; total: number }>({
    url: "/v1/kb/list",
    method: "POST",
    params: {
      page,
      page_size: pageSize,
    },
    data: {},
  });

  if (data.code !== 0) {
    throw new Error(data.message || "获取知识库列表失败");
  }

  return data.data.kbs ?? [];
}

export async function createKnowledgeBase(name: string): Promise<string> {
  const { data } = await apiClient.request<{ kb_id: string }>({
    url: "/v1/kb/create",
    method: "POST",
    data: { name },
  });
  if (data.code !== 0) {
    throw new Error(data.message || "创建知识库失败");
  }
  return data.data.kb_id;
}

export async function uploadDocuments(kbId: string, files: File[]): Promise<LiteDocument[]> {
  const formData = new FormData();
  formData.append("kb_id", kbId);
  files.forEach((file) => formData.append("file", file));

  const { data } = await apiClient.upload<LiteDocument[]>("/v1/document/upload", formData);
  if (data.code !== 0 && data.code !== 500) {
    throw new Error(data.message || "上传文档失败");
  }
  return data.data ?? [];
}

export async function runDocuments(docIds: string[]): Promise<void> {
  const { data } = await apiClient.request<boolean>({
    url: "/v1/document/run",
    method: "POST",
    data: {
      doc_ids: docIds,
      run: 1,
    },
  });

  if (data.code !== 0) {
    throw new Error(data.message || "触发解析失败");
  }
}

export async function listDocuments(kbId: string, page = 1, pageSize = 500): Promise<LiteDocument[]> {
  const { data } = await apiClient.request<{ docs: LiteDocument[]; total: number }>({
    url: "/v1/document/list",
    method: "POST",
    params: {
      kb_id: kbId,
      page,
      page_size: pageSize,
    },
    data: {
      run_status: [],
      types: [],
      suffix: [],
    },
  });
  if (data.code !== 0) {
    throw new Error(data.message || "获取文档列表失败");
  }
  return data.data.docs ?? [];
}

export function summarizeKbReadiness(documents: LiteDocument[]) {
  if (documents.length === 0) {
    return { state: "empty" as const, readyCount: 0, failedCount: 0 };
  }
  const readyCount = documents.filter((doc) => doc.run === RunningStatus.DONE && doc.status === "1").length;
  const parsingCount = documents.filter((doc) => doc.run === RunningStatus.RUNNING).length;
  const failedCount = documents.filter((doc) => doc.run === RunningStatus.FAIL).length;

  if (parsingCount > 0 && readyCount === 0) {
    return { state: "parsing" as const, readyCount, failedCount };
  }
  if (readyCount > 0) {
    return { state: "ready" as const, readyCount, failedCount };
  }
  if (failedCount > 0) {
    return { state: "error" as const, readyCount, failedCount };
  }
  return { state: "parsing" as const, readyCount, failedCount };
}

export async function pollUntilParsed(
  kbId: string,
  targetDocIds: string[],
  timeoutMs = 12 * 60_000,
  intervalMs = 3_000,
): Promise<LiteDocument[]> {
  const begin = Date.now();
  while (Date.now() - begin < timeoutMs) {
    const docs = await listDocuments(kbId);
    const target = docs.filter((doc) => targetDocIds.includes(doc.id));
    if (target.length > 0) {
      const allDone = target.every((doc) =>
        [RunningStatus.DONE, RunningStatus.FAIL, RunningStatus.CANCEL].includes(doc.run as RunningStatus),
      );
      if (allDone) {
        return docs;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error("文档解析超时，请稍后刷新重试");
}
