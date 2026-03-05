import { FormEvent, useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Brain, Check, Database, KeyRound, LogOut, PlugZap, SlidersHorizontal, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { LlmModelType } from "@/constants/domain";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { buildLlmUuid, getRealModelName, modelSupports } from "@/lib/llm";
import { getProviderAdapter } from "@/services/provider-adapters";
import { connectProvider, listFactories, listModels, listMyLlms } from "@/services/provider-service";
import { fetchTenantInfo, updateTenantInfo } from "@/services/user-service";
import { LiteLLMModel } from "@/types/domain";

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogout: () => void;
}

function pickFirstModel(models?: LiteLLMModel[], modelType = "chat"): LiteLLMModel | undefined {
  if (!models) {
    return undefined;
  }
  const available = models.filter((model) => model.available && model.status === "1");
  return available.find((model) => model.model_type.includes(modelType)) ?? available[0];
}

export function SettingsModal({ open, onOpenChange, onLogout }: SettingsModalProps) {
  const [selectedFactory, setSelectedFactory] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [savingProvider, setSavingProvider] = useState(false);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [providerMessage, setProviderMessage] = useState("");
  const [defaultsMessage, setDefaultsMessage] = useState("");
  const [defaultsForm, setDefaultsForm] = useState({
    llm_id: "",
    embd_id: "",
  });

  const factoriesQuery = useQuery({
    queryKey: ["lite-factories-modal"],
    queryFn: listFactories,
    enabled: open,
  });
  const modelsQuery = useQuery({
    queryKey: ["lite-models-modal"],
    queryFn: () => listModels(),
    enabled: open,
  });
  const myLlmQuery = useQuery({
    queryKey: ["lite-my-llms-modal"],
    queryFn: listMyLlms,
    enabled: open,
  });
  const tenantQuery = useQuery({
    queryKey: ["lite-tenant-modal"],
    queryFn: fetchTenantInfo,
    enabled: open,
  });

  const factories = factoriesQuery.data ?? [];
  const modelMap = modelsQuery.data ?? {};
  const modelsInFactory = modelMap[selectedFactory] ?? [];
  const flatModels = useMemo(() => Object.values(modelMap).flat(), [modelMap]);

  useEffect(() => {
    if (!selectedFactory && factories.length > 0) {
      setSelectedFactory(factories[0].name);
    }
  }, [factories, selectedFactory]);

  const adapter = useMemo(() => getProviderAdapter(selectedFactory), [selectedFactory]);

  useEffect(() => {
    const candidate = pickFirstModel(modelsInFactory);
    setValues((prev) => ({
      model_type: prev.model_type || candidate?.model_type.split(",")[0] || "chat",
      llm_name: prev.llm_name || candidate?.llm_name || "",
      max_tokens: prev.max_tokens || String(candidate?.max_tokens || 8192),
      ...prev,
    }));
  }, [modelsInFactory]);

  useEffect(() => {
    if (!open || !tenantQuery.data) {
      return;
    }
    setDefaultsForm({
      llm_id: tenantQuery.data.llm_id || "",
      embd_id: tenantQuery.data.embd_id || "",
    });
  }, [open, tenantQuery.data]);

  const availableModels = useMemo(
    () => flatModels.filter((model) => model.available && model.status === "1"),
    [flatModels],
  );

  const modelLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    availableModels.forEach((model) => {
      map.set(buildLlmUuid(model), `${getRealModelName(model.llm_name)} · ${model.fid}`);
    });
    return map;
  }, [availableModels]);

  const chatModelOptions = useMemo(() => {
    const options = availableModels
      .filter((model) => modelSupports(model, LlmModelType.Chat) || modelSupports(model, LlmModelType.Image2text))
      .map((model) => ({
        label: `${getRealModelName(model.llm_name)} · ${model.fid}`,
        value: buildLlmUuid(model),
      }));
    if (defaultsForm.llm_id && !options.some((item) => item.value === defaultsForm.llm_id)) {
      options.unshift({
        label: `${defaultsForm.llm_id}（当前值）`,
        value: defaultsForm.llm_id,
      });
    }
    return options;
  }, [availableModels, defaultsForm.llm_id]);

  const embeddingModelOptions = useMemo(() => {
    const options = availableModels
      .filter((model) => modelSupports(model, LlmModelType.Embedding))
      .map((model) => ({
        label: `${getRealModelName(model.llm_name)} · ${model.fid}`,
        value: buildLlmUuid(model),
      }));
    if (defaultsForm.embd_id && !options.some((item) => item.value === defaultsForm.embd_id)) {
      options.unshift({
        label: `${defaultsForm.embd_id}（当前值）`,
        value: defaultsForm.embd_id,
      });
    }
    return options;
  }, [availableModels, defaultsForm.embd_id]);

  async function handleConnectProvider(event: FormEvent) {
    event.preventDefault();
    if (!selectedFactory) {
      return;
    }
    setSavingProvider(true);
    setProviderMessage("");
    try {
      const modelCandidate = pickFirstModel(modelsInFactory);
      await connectProvider(selectedFactory, values, {
        defaultModelName: modelCandidate?.llm_name,
        defaultModelType: modelCandidate?.model_type.split(",")[0],
      });
      await Promise.all([tenantQuery.refetch(), myLlmQuery.refetch(), modelsQuery.refetch()]);
      setProviderMessage("连接成功，默认模型已自动更新。");
    } catch (error) {
      setProviderMessage(error instanceof Error ? error.message : "保存设置失败");
    } finally {
      setSavingProvider(false);
    }
  }

  async function handleSaveDefaults() {
    if (!tenantQuery.data) {
      return;
    }
    if (!defaultsForm.llm_id) {
      setDefaultsMessage("请选择聊天模型");
      return;
    }
    setSavingDefaults(true);
    setDefaultsMessage("");
    try {
      await updateTenantInfo({
        tenant_id: tenantQuery.data.tenant_id,
        name: tenantQuery.data.name,
        llm_id: defaultsForm.llm_id,
        embd_id: defaultsForm.embd_id,
        asr_id: tenantQuery.data.asr_id || "",
        img2txt_id: tenantQuery.data.img2txt_id || "",
      });
      await tenantQuery.refetch();
      setDefaultsMessage("默认模型已保存。");
    } catch (error) {
      setDefaultsMessage(error instanceof Error ? error.message : "保存默认模型失败");
    } finally {
      setSavingDefaults(false);
    }
  }

  const visibleFields = adapter.fields.filter((field) => advanced || !field.advanced);
  const myFactoryCount = Object.keys(myLlmQuery.data ?? {}).length;
  const currentChatLabel = tenantQuery.data?.llm_id
    ? modelLabelMap.get(tenantQuery.data.llm_id) ?? tenantQuery.data.llm_id
    : "-";
  const currentEmbeddingLabel = tenantQuery.data?.embd_id
    ? modelLabelMap.get(tenantQuery.data.embd_id) ?? tenantQuery.data.embd_id
    : "-";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/35" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(1120px,94vw)] max-h-[92vh] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-bg-panel border border-[#e5e8ee] shadow-panel overflow-hidden">
          <header className="flex items-center justify-between px-6 py-5 border-b border-black/[0.05]">
            <div>
              <Dialog.Title className="text-[28px] leading-[1.1] font-semibold text-text-primary">设置</Dialog.Title>
              <p className="text-sm text-text-secondary mt-1">模型提供商与默认模型配置</p>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="inline-flex size-9 items-center justify-center rounded-xl text-text-secondary hover:bg-[#eceef2]"
              >
                <X className="size-[18px]" />
              </button>
            </Dialog.Close>
          </header>

          <section className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 px-6 pb-6 pt-5 overflow-auto max-h-[calc(92vh-104px)]">
            <div className="space-y-5">
              <section className="rounded-2xl border border-[#e7eaef] bg-[#f5f6f8] px-5 py-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-2 text-text-primary">
                      <SlidersHorizontal className="size-4" />
                      <h3 className="text-base font-semibold">默认模型</h3>
                    </div>
                    <p className="text-sm text-text-secondary mt-1">这里对应 RAGFlow 原版的系统默认模型设置。</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-text-secondary block mb-1.5">聊天模型 *</label>
                    <Select
                      value={defaultsForm.llm_id}
                      options={
                        chatModelOptions.length > 0
                          ? chatModelOptions
                          : [{ label: "暂无可用聊天模型，请先连接提供商", value: "" }]
                      }
                      onChange={(event) => setDefaultsForm((prev) => ({ ...prev, llm_id: event.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-text-secondary block mb-1.5">向量模型</label>
                    <Select
                      value={defaultsForm.embd_id}
                      options={
                        embeddingModelOptions.length > 0
                          ? embeddingModelOptions
                          : [{ label: "暂无可用向量模型", value: "" }]
                      }
                      onChange={(event) => setDefaultsForm((prev) => ({ ...prev, embd_id: event.target.value }))}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end">
                  <Button type="button" onClick={handleSaveDefaults} loading={savingDefaults}>
                    <Database className="size-4" />
                    保存默认模型
                  </Button>
                </div>
                {defaultsMessage && (
                  <div className="mt-3 rounded-xl bg-white/85 px-3 py-2 text-sm text-text-secondary inline-flex items-center gap-2">
                    <Check className="size-4 text-state-success" />
                    {defaultsMessage}
                  </div>
                )}
              </section>

              <form onSubmit={handleConnectProvider} className="rounded-2xl border border-[#e7eaef] bg-[#f5f6f8] px-5 py-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-2 text-text-primary">
                      <PlugZap className="size-4" />
                      <h3 className="text-base font-semibold">模型提供商</h3>
                    </div>
                    <p className="text-sm text-text-secondary mt-1">先连接提供商，模型会自动进入可选列表。</p>
                  </div>
                  <Button type="button" variant="secondary" onClick={() => setAdvanced((prev) => !prev)}>
                    {advanced ? "收起高级参数" : "展开高级参数"}
                  </Button>
                </div>

                <div className="mt-4">
                  <label className="text-sm text-text-secondary block mb-1.5">提供商</label>
                  <Select
                    value={selectedFactory}
                    options={factories.map((factory) => ({ label: factory.name, value: factory.name }))}
                    onChange={(event) => {
                      setSelectedFactory(event.target.value);
                      setValues({});
                    }}
                  />
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleFields.map((field) => {
                    const required = field.required ?? false;
                    const value = values[field.key] ?? "";
                    return (
                      <div key={field.key} className={field.type === "textarea" ? "md:col-span-2" : ""}>
                        <label className="text-sm text-text-secondary block mb-1.5">
                          {field.label}
                          {required ? " *" : ""}
                        </label>
                        {field.type === "select" && (
                          <Select
                            value={value}
                            options={field.options ?? []}
                            onChange={(event) => setValues((prev) => ({ ...prev, [field.key]: event.target.value }))}
                          />
                        )}
                        {(field.type === "text" || field.type === "password" || field.type === "number") && (
                          <Input
                            type={field.type === "number" ? "number" : field.type}
                            value={value}
                            placeholder={field.placeholder}
                            required={required}
                            onChange={(event) => setValues((prev) => ({ ...prev, [field.key]: event.target.value }))}
                          />
                        )}
                        {field.type === "textarea" && (
                          <Textarea
                            rows={4}
                            value={value}
                            placeholder={field.placeholder}
                            required={required}
                            onChange={(event) => setValues((prev) => ({ ...prev, [field.key]: event.target.value }))}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 flex justify-end">
                  <Button type="submit" loading={savingProvider}>
                    <KeyRound className="size-4" />
                    连接并保存
                  </Button>
                </div>
                {providerMessage && (
                  <div className="mt-3 rounded-xl bg-white/85 px-3 py-2 text-sm text-text-secondary inline-flex items-center gap-2">
                    <Check className="size-4 text-state-success" />
                    {providerMessage}
                  </div>
                )}
              </form>
            </div>

            <aside className="space-y-4">
              <div className="rounded-2xl border border-[#e7eaef] bg-[#f2f4f7] p-4 text-sm text-text-secondary">
                <div className="inline-flex items-center gap-2 text-text-primary">
                  <Brain className="size-4" />
                  <p className="font-semibold">当前配置</p>
                </div>
                <p className="mt-3">租户 ID: {tenantQuery.data?.tenant_id || "-"}</p>
                <p className="mt-2">聊天模型: {currentChatLabel}</p>
                <p className="mt-2">向量模型: {currentEmbeddingLabel}</p>
                <p className="mt-2">已配置提供商: {myFactoryCount}</p>
              </div>

              <div className="rounded-2xl border border-[#e7eaef] bg-[#f7f8fa] p-4 text-sm text-text-secondary">
                <p className="font-medium text-text-primary">建议流程</p>
                <p className="mt-2 leading-6">1. 连接模型提供商</p>
                <p className="leading-6">2. 在上方选择聊天模型和向量模型</p>
                <p className="leading-6">3. 保存默认模型后再开始使用</p>
              </div>

              <Button type="button" variant="ghost" block onClick={onLogout}>
                <LogOut className="size-4" />
                退出登录
              </Button>
            </aside>
          </section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
