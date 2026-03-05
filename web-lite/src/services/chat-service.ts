import { DEFAULT_DIALOG_SYSTEM_PROMPT } from "@/constants/domain";
import { apiClient } from "@/services/api-client";
import { LiteConversation, LiteDialog, LiteMessage } from "@/types/domain";

export interface DialogListResult {
  dialogs: LiteDialog[];
  total: number;
}

export async function listDialogs(page = 1, pageSize = 200): Promise<DialogListResult> {
  const { data } = await apiClient.request<DialogListResult>({
    url: "/v1/dialog/next",
    method: "POST",
    params: {
      page,
      page_size: pageSize,
      keywords: "",
    },
    data: {},
  });

  if (data.code !== 0) {
    throw new Error(data.message || "获取会话列表失败");
  }

  return data.data;
}

export async function createDialog(name: string, kbId: string, llmId?: string): Promise<LiteDialog> {
  const { data } = await apiClient.request<LiteDialog>({
    url: "/v1/dialog/set",
    method: "POST",
    data: {
      name,
      description: "A lightweight chat dialog",
      kb_ids: [kbId],
      llm_id: llmId ?? "",
      llm_setting: {},
      prompt_config: {
        prologue: "",
        system: DEFAULT_DIALOG_SYSTEM_PROMPT,
        quote: true,
        keyword: false,
        tts: false,
        refine_multiturn: true,
        use_kg: false,
        parameters: [{ key: "knowledge", optional: false }],
      },
      top_n: 8,
      top_k: 1024,
      similarity_threshold: 0.2,
      vector_similarity_weight: 0.3,
      meta_data_filter: {
        method: "disabled",
        manual: [],
      },
      rerank_id: "",
    },
  });
  if (data.code !== 0) {
    throw new Error(data.message || "创建会话失败");
  }
  return data.data;
}

function defaultPromptConfig() {
  return {
    prologue: "",
    system: DEFAULT_DIALOG_SYSTEM_PROMPT,
    quote: true,
    keyword: false,
    tts: false,
    refine_multiturn: true,
    use_kg: false,
    parameters: [{ key: "knowledge", optional: false }],
  };
}

export async function renameDialog(dialog: LiteDialog, name: string): Promise<void> {
  const safeName = name.trim().slice(0, 255);
  if (!safeName) {
    return;
  }
  const detail = dialog as LiteDialog & Record<string, unknown>;
  const { data } = await apiClient.request<boolean>({
    url: "/v1/dialog/set",
    method: "POST",
    data: {
      dialog_id: dialog.id,
      name: safeName,
      description: (detail.description as string) ?? "A lightweight chat dialog",
      kb_ids: dialog.kb_ids ?? [],
      llm_id: dialog.llm_id ?? "",
      llm_setting: (detail.llm_setting as Record<string, unknown>) ?? {},
      prompt_config: dialog.prompt_config ?? defaultPromptConfig(),
      top_n: (detail.top_n as number) ?? 8,
      top_k: (detail.top_k as number) ?? 1024,
      rerank_id: (detail.rerank_id as string) ?? "",
      similarity_threshold: (detail.similarity_threshold as number) ?? 0.2,
      vector_similarity_weight: (detail.vector_similarity_weight as number) ?? 0.3,
      meta_data_filter: (detail.meta_data_filter as Record<string, unknown>) ?? {
        method: "disabled",
        manual: [],
      },
      icon: dialog.icon ?? "",
    },
  });
  if (data.code !== 0) {
    throw new Error(data.message || "更新会话名称失败");
  }
}

export async function removeDialog(dialogId: string): Promise<void> {
  const { data } = await apiClient.request<boolean>({
    url: "/v1/dialog/rm",
    method: "POST",
    data: {
      dialog_ids: [dialogId],
    },
  });
  if (data.code !== 0) {
    throw new Error(data.message || "删除会话失败");
  }
}

export async function listConversations(dialogId: string): Promise<LiteConversation[]> {
  const { data } = await apiClient.request<LiteConversation[]>({
    url: "/v1/conversation/list",
    method: "GET",
    params: {
      dialog_id: dialogId,
    },
  });

  if (data.code !== 0) {
    throw new Error(data.message || "获取会话记录失败");
  }

  return data.data ?? [];
}

export async function getConversation(conversationId: string): Promise<LiteConversation> {
  const { data } = await apiClient.request<LiteConversation>({
    url: "/v1/conversation/get",
    method: "GET",
    params: {
      conversation_id: conversationId,
    },
  });

  if (data.code !== 0) {
    throw new Error(data.message || "获取对话详情失败");
  }

  return data.data;
}

export async function createConversation(dialogId: string, name: string, conversationId?: string): Promise<LiteConversation> {
  const nextId = (conversationId ?? crypto.randomUUID()).replace(/-/g, "");
  const { data } = await apiClient.request<LiteConversation>({
    url: "/v1/conversation/set",
    method: "POST",
    data: {
      dialog_id: dialogId,
      name,
      is_new: true,
      conversation_id: nextId,
      message: [],
    },
  });

  if (data.code !== 0) {
    throw new Error(data.message || "创建对话失败");
  }

  return data.data;
}

export interface StreamEvent {
  answer?: string;
  reference?: LiteConversation["reference"];
  id?: string;
  prompt?: string;
  start_to_think?: boolean;
  end_to_think?: boolean;
}

export async function streamCompletion(
  conversationId: string,
  messages: LiteMessage[],
  onDelta: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const result = await apiClient.ssePost<StreamEvent>(
    "/v1/conversation/completion",
    {
      conversation_id: conversationId,
      messages,
      stream: true,
    },
    (packet) => {
      if (packet.code !== 0) {
        throw new Error(packet.message || "流式响应失败");
      }
      if (typeof packet.data === "boolean") {
        return;
      }
      onDelta(packet.data);
    },
    signal,
  );

  if (result && result.code !== 0) {
    throw new Error(result.message || "生成回答失败");
  }
}
