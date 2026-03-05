import { LlmModelType } from "@/constants/domain";
import { buildLlmUuid, modelSupports } from "@/lib/llm";
import { getProviderAdapter } from "@/services/provider-adapters";
import { apiClient } from "@/services/api-client";
import { fetchTenantInfo, updateTenantInfo } from "@/services/user-service";
import { LiteFactory, LiteLLMModel, LiteTenantInfo } from "@/types/domain";

export async function listFactories(): Promise<LiteFactory[]> {
  const { data } = await apiClient.request<LiteFactory[]>({
    url: "/v1/llm/factories",
    method: "GET",
  });
  if (data.code !== 0) {
    throw new Error(data.message || "获取模型提供商失败");
  }
  return data.data ?? [];
}

export async function listModels(modelType?: string): Promise<Record<string, LiteLLMModel[]>> {
  const { data } = await apiClient.request<Record<string, LiteLLMModel[]>>({
    url: "/v1/llm/list",
    method: "GET",
    params: modelType
      ? {
          model_type: modelType,
        }
      : {},
  });
  if (data.code !== 0) {
    throw new Error(data.message || "获取模型列表失败");
  }
  return data.data ?? {};
}

export async function listMyLlms(): Promise<Record<string, { llm: Array<{ type: string; name: string; status: string }> }>> {
  const { data } = await apiClient.request<Record<string, { llm: Array<{ type: string; name: string; status: string }> }>>({
    url: "/v1/llm/my_llms",
    method: "GET",
  });
  if (data.code !== 0) {
    throw new Error(data.message || "获取已配置模型失败");
  }
  return data.data ?? {};
}

function flattenModels(models: Record<string, LiteLLMModel[]>): LiteLLMModel[] {
  return Object.values(models).flat();
}

function pickModel(
  models: LiteLLMModel[],
  modelType: LlmModelType,
  preferredFactory?: string,
): LiteLLMModel | undefined {
  const all = models.filter((model) => model.available && model.status === "1" && modelSupports(model, modelType));
  if (all.length === 0) {
    return undefined;
  }
  if (!preferredFactory) {
    return all[0];
  }
  return all.find((model) => model.fid === preferredFactory) ?? all[0];
}

function ensureTenantPayload(
  tenant: LiteTenantInfo,
  llmId: string,
  embdId: string,
): LiteTenantInfo {
  return {
    tenant_id: tenant.tenant_id,
    name: tenant.name,
    llm_id: llmId || tenant.llm_id,
    embd_id: embdId || tenant.embd_id,
    asr_id: tenant.asr_id || "",
    img2txt_id: tenant.img2txt_id || "",
  };
}

export async function connectProvider(
  factory: string,
  values: Record<string, string>,
  options?: {
    defaultModelName?: string;
    defaultModelType?: string;
  },
): Promise<void> {
  const adapter = getProviderAdapter(factory);
  const payload = adapter.buildPayload({
    factory,
    values,
    defaultModelName: options?.defaultModelName,
    defaultModelType: options?.defaultModelType,
  });

  const targetApi = adapter.mode === "set_api_key" ? "/v1/llm/set_api_key" : "/v1/llm/add_llm";
  const { data } = await apiClient.request<boolean>({
    url: targetApi,
    method: "POST",
    data: payload,
  });

  if (data.code !== 0) {
    throw new Error(data.message || "连接模型提供商失败");
  }

  await autoSelectTenantDefaults(factory);
}

export async function autoSelectTenantDefaults(preferredFactory?: string): Promise<void> {
  const [tenant, modelMap] = await Promise.all([fetchTenantInfo(), listModels()]);
  const models = flattenModels(modelMap);

  const chat = pickModel(models, LlmModelType.Chat, preferredFactory);
  const embedding = pickModel(models, LlmModelType.Embedding, preferredFactory);

  const nextPayload = ensureTenantPayload(
    tenant,
    chat ? buildLlmUuid(chat) : tenant.llm_id,
    embedding ? buildLlmUuid(embedding) : tenant.embd_id,
  );

  await updateTenantInfo(nextPayload);
}
