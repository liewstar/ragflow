import { Authorization } from "@/constants/auth";
import { authStorage, redirectToLogin } from "@/lib/auth-storage";

export interface DocumentPreviewResource {
  blob: Blob;
  contentType: string;
}

export async function fetchDocumentPreviewResource(
  documentId: string,
  signal?: AbortSignal,
): Promise<DocumentPreviewResource> {
  const token = authStorage.getAuthorization();
  const response = await fetch(`/v1/document/get/${documentId}`, {
    method: "GET",
    headers: {
      [Authorization]: token,
    },
    signal,
  });

  if (response.status === 401) {
    authStorage.clear();
    redirectToLogin();
    throw new Error("登录状态已失效");
  }
  if (!response.ok) {
    throw new Error(`获取源文档失败: ${response.status}`);
  }

  const blob = await response.blob();
  const contentType = response.headers.get("content-type") ?? blob.type ?? "";
  return { blob, contentType };
}
