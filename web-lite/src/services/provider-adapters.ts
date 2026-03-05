import { LiteProviderAdapter, LiteProviderBuildContext, LiteProviderField } from "@/types/domain";

const BASE_MODEL_FIELDS: LiteProviderField[] = [
  {
    key: "model_type",
    label: "Model type",
    type: "select",
    required: true,
    options: [
      { label: "Chat", value: "chat" },
      { label: "Embedding", value: "embedding" },
      { label: "Rerank", value: "rerank" },
      { label: "Image2Text", value: "image2text" },
      { label: "Speech2Text", value: "speech2text" },
      { label: "TTS", value: "tts" },
      { label: "OCR", value: "ocr" },
    ],
    advanced: true,
  },
  {
    key: "llm_name",
    label: "Model name",
    type: "text",
    required: true,
    placeholder: "model id/name",
    advanced: true,
  },
  {
    key: "api_base",
    label: "Base URL",
    type: "text",
    placeholder: "https://api.example.com/v1",
    advanced: true,
  },
  {
    key: "max_tokens",
    label: "Max tokens",
    type: "number",
    placeholder: "8192",
    advanced: true,
  },
];

const SET_API_KEY_FIELDS: LiteProviderField[] = [
  {
    key: "api_key",
    label: "API key",
    type: "password",
    required: true,
    placeholder: "Paste API key",
  },
  {
    key: "base_url",
    label: "Base URL",
    type: "text",
    placeholder: "Optional custom endpoint",
    advanced: true,
  },
];

function addLlmPayload(context: LiteProviderBuildContext): Record<string, unknown> {
  const { factory, values, defaultModelName, defaultModelType } = context;
  return {
    ...values,
    llm_factory: factory,
    model_type: values.model_type || defaultModelType || "chat",
    llm_name: values.llm_name || defaultModelName || "default-model",
    api_key: values.api_key || "",
    api_base: values.api_base || "",
    max_tokens: Number(values.max_tokens || 8192),
  };
}

function setApiKeyPayload(context: LiteProviderBuildContext): Record<string, unknown> {
  const { factory, values } = context;
  return {
    llm_factory: factory,
    api_key: values.api_key || "",
    base_url: values.base_url || "",
  };
}

function createAdapter(
  factory: string,
  mode: "set_api_key" | "add_llm",
  fields: LiteProviderField[],
  buildPayload?: (context: LiteProviderBuildContext) => Record<string, unknown>,
): LiteProviderAdapter {
  return {
    factory,
    mode,
    fields,
    buildPayload: buildPayload ?? (mode === "add_llm" ? addLlmPayload : setApiKeyPayload),
  };
}

const adapters: LiteProviderAdapter[] = [
  createAdapter("VolcEngine", "add_llm", [
    { key: "api_key", label: "ARK API key", type: "password", required: true },
    { key: "endpoint_id", label: "Endpoint ID", type: "text", required: true, advanced: true },
    ...BASE_MODEL_FIELDS,
  ], ({ factory, values, defaultModelName, defaultModelType }) => ({
    llm_factory: factory,
    model_type: values.model_type || defaultModelType || "chat",
    llm_name: values.llm_name || defaultModelName || "doubao-pro",
    ark_api_key: values.api_key || "",
    endpoint_id: values.endpoint_id || "",
    api_base: values.api_base || "",
    max_tokens: Number(values.max_tokens || 8192),
  })),
  createAdapter("Tencent Cloud", "add_llm", [
    { key: "tencent_cloud_sid", label: "Secret ID", type: "password", required: true },
    { key: "tencent_cloud_sk", label: "Secret Key", type: "password", required: true },
    ...BASE_MODEL_FIELDS,
  ]),
  createAdapter("Bedrock", "add_llm", [
    {
      key: "auth_mode",
      label: "Auth mode",
      type: "select",
      required: true,
      options: [
        { label: "Access key / secret", value: "access_key_secret" },
        { label: "IAM role", value: "iam_role" },
        { label: "Assume role", value: "assume_role" },
      ],
      advanced: true,
    },
    { key: "bedrock_ak", label: "Access key ID", type: "password", advanced: true },
    { key: "bedrock_sk", label: "Secret access key", type: "password", advanced: true },
    { key: "bedrock_region", label: "Region", type: "text", placeholder: "us-east-1", advanced: true },
    { key: "aws_role_arn", label: "Role ARN", type: "text", advanced: true },
    ...BASE_MODEL_FIELDS,
  ]),
  createAdapter("XunFei Spark", "add_llm", [
    { key: "spark_api_password", label: "Spark API password", type: "password", required: true },
    { key: "spark_app_id", label: "Spark APP ID", type: "text", advanced: true },
    { key: "spark_api_secret", label: "Spark API Secret", type: "password", advanced: true },
    { key: "spark_api_key", label: "Spark API Key", type: "password", advanced: true },
    ...BASE_MODEL_FIELDS,
  ]),
  createAdapter("BaiduYiyan", "add_llm", [
    { key: "yiyan_ak", label: "Baidu AK", type: "password", required: true },
    { key: "yiyan_sk", label: "Baidu SK", type: "password", required: true },
    ...BASE_MODEL_FIELDS,
  ]),
  createAdapter("Fish Audio", "add_llm", [
    { key: "fish_audio_ak", label: "Fish Audio key", type: "password", required: true },
    { key: "fish_audio_refid", label: "Reference ID", type: "text", advanced: true },
    ...BASE_MODEL_FIELDS,
  ]),
  createAdapter("Google Cloud", "add_llm", [
    { key: "google_project_id", label: "Project ID", type: "text", required: true },
    { key: "google_region", label: "Region", type: "text", required: true, placeholder: "us-central1" },
    {
      key: "google_service_account_key",
      label: "Service account JSON",
      type: "textarea",
      required: true,
      advanced: true,
    },
    ...BASE_MODEL_FIELDS,
  ]),
  createAdapter("Azure-OpenAI", "add_llm", [
    { key: "api_key", label: "API key", type: "password", required: true },
    { key: "api_version", label: "API version", type: "text", required: true, advanced: true, placeholder: "2024-02-15-preview" },
    { key: "api_base", label: "Endpoint", type: "text", required: true, placeholder: "https://xxx.openai.azure.com" },
    ...BASE_MODEL_FIELDS,
  ]),
  createAdapter("OpenRouter", "add_llm", [
    { key: "api_key", label: "API key", type: "password", required: true },
    { key: "provider_order", label: "Provider order", type: "text", placeholder: "Groq,Fireworks", advanced: true },
    ...BASE_MODEL_FIELDS,
  ]),
  createAdapter("MinerU", "add_llm", [
    { key: "api_key", label: "API key", type: "password", required: true },
    { key: "provider_order", label: "Provider order", type: "text", advanced: true },
    {
      key: "model_type",
      label: "Model type",
      type: "select",
      required: true,
      options: [{ label: "OCR", value: "ocr" }],
      advanced: true,
    },
    {
      key: "llm_name",
      label: "Model name",
      type: "text",
      required: true,
      placeholder: "mineru-vlm",
      advanced: true,
    },
  ], ({ factory, values }) => ({
    llm_factory: factory,
    model_type: "ocr",
    llm_name: values.llm_name || "mineru-vlm",
    api_key: values.api_key || "",
    provider_order: values.provider_order || "",
    api_base: "",
    max_tokens: 0,
  })),
  createAdapter("PaddleOCR", "add_llm", [
    { key: "api_key", label: "API key", type: "password", required: true },
    { key: "provider_order", label: "Provider order", type: "text", advanced: true },
    {
      key: "model_type",
      label: "Model type",
      type: "select",
      required: true,
      options: [{ label: "OCR", value: "ocr" }],
      advanced: true,
    },
    {
      key: "llm_name",
      label: "Model name",
      type: "text",
      required: true,
      placeholder: "paddleocr",
      advanced: true,
    },
  ], ({ factory, values }) => ({
    llm_factory: factory,
    model_type: "ocr",
    llm_name: values.llm_name || "paddleocr",
    api_key: values.api_key || "",
    provider_order: values.provider_order || "",
    api_base: "",
    max_tokens: 0,
  })),
  createAdapter("LocalAI", "add_llm", [{ key: "api_key", label: "API key", type: "password" }, ...BASE_MODEL_FIELDS]),
  createAdapter("HuggingFace", "add_llm", [{ key: "api_key", label: "Token", type: "password", required: true }, ...BASE_MODEL_FIELDS]),
  createAdapter("OpenAI-API-Compatible", "add_llm", [{ key: "api_key", label: "API key", type: "password", required: true }, ...BASE_MODEL_FIELDS]),
  createAdapter("VLLM", "add_llm", [{ key: "api_key", label: "API key", type: "password" }, ...BASE_MODEL_FIELDS]),
];

const ADAPTER_MAP = new Map(adapters.map((adapter) => [adapter.factory, adapter]));

export function getProviderAdapter(factory: string): LiteProviderAdapter {
  return (
    ADAPTER_MAP.get(factory) ??
    createAdapter(factory, "set_api_key", SET_API_KEY_FIELDS)
  );
}
