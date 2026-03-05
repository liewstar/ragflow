import { KBReadyState } from "@/constants/domain";

export interface LiteUser {
  id?: string;
  email: string;
  nickname: string;
  avatar?: string;
  access_token?: string;
}

export interface LiteTenantInfo {
  tenant_id: string;
  name: string;
  llm_id: string;
  embd_id: string;
  asr_id: string;
  img2txt_id: string;
}

export interface LiteKB {
  id: string;
  name: string;
  description?: string;
  doc_num: number;
  chunk_num: number;
  status: string;
  embd_id?: string;
}

export interface LiteDocument {
  id: string;
  name: string;
  run: string;
  status: string;
  progress: number;
  progress_msg: string;
  update_time: number;
}

export interface LiteDialog {
  id: string;
  name: string;
  kb_ids: string[];
  llm_id?: string;
  icon?: string;
  prompt_config?: {
    prologue?: string;
    system?: string;
  };
}

export interface LiteMessage {
  id?: string;
  role: "user" | "assistant" | "system";
  content: string;
}

export interface LiteReferenceChunk {
  id?: string;
  content?: string | null;
  document_id?: string;
  document_name: string;
  dataset_id?: string;
  image_id?: string;
  similarity?: number;
  vector_similarity?: number;
  term_similarity?: number;
  positions?: number[] | number[][];
  doc_type?: string;
}

export interface LiteReferenceDocAgg {
  count?: number;
  doc_id: string;
  doc_name: string;
  url?: string;
}

export interface LiteReference {
  chunks: LiteReferenceChunk[];
  doc_aggs?: LiteReferenceDocAgg[] | Record<string, LiteReferenceDocAgg>;
  total?: number;
}

export interface LiteConversation {
  id: string;
  dialog_id: string;
  name: string;
  message: LiteMessage[];
  reference?: LiteReference[];
}

export interface LiteFactory {
  name: string;
  logo?: string;
  model_types?: string[];
}

export interface LiteLLMModel {
  llm_name: string;
  fid: string;
  model_type: string;
  available: boolean;
  status: string;
  max_tokens: number;
}

export interface LiteProviderField {
  key: string;
  label: string;
  type: "text" | "password" | "select" | "number" | "textarea";
  placeholder?: string;
  required?: boolean;
  options?: Array<{ label: string; value: string }>;
  advanced?: boolean;
}

export interface LiteProviderBuildContext {
  factory: string;
  values: Record<string, string>;
  defaultModelName?: string;
  defaultModelType?: string;
}

export interface LiteProviderAdapter {
  factory: string;
  mode: "set_api_key" | "add_llm";
  fields: LiteProviderField[];
  buildPayload: (context: LiteProviderBuildContext) => Record<string, unknown>;
}

export interface KBAvailability {
  state: KBReadyState;
  docs: LiteDocument[];
  readyCount: number;
  failedCount: number;
}
