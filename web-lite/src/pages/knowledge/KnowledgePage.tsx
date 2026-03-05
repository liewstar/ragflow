import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import { FilePlus2, FileUp, Menu, X } from "lucide-react";
import { AppSidebar } from "@/components/AppSidebar";
import { SettingsModal } from "@/components/SettingsModal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { authStorage } from "@/lib/auth-storage";
import { createDialog, listDialogs, removeDialog } from "@/services/chat-service";
import {
  createKnowledgeBase,
  listDocuments,
  listKnowledgeBases,
  pollUntilParsed,
  runDocuments,
  summarizeKbReadiness,
  uploadDocuments,
} from "@/services/kb-service";
import { fetchTenantInfo } from "@/services/user-service";
import { KBReadyState, RunningStatus } from "@/constants/domain";
import {
  getStoredDialogId,
  getStoredKbId,
  getStoredSidebarCollapsed,
  setStoredDialogId,
  setStoredKbId,
  setStoredSidebarCollapsed,
} from "@/store/workspace-store";
import { LiteDocument } from "@/types/domain";

function statusText(state: KBReadyState, readyCount: number, failedCount: number) {
  if (state === "empty") return "暂无文档，上传后自动解析";
  if (state === "uploading") return "上传中";
  if (state === "parsing") return "解析中";
  if (state === "ready") return `${readyCount} 个文档可用`;
  if (state === "error") return `${failedCount} 个文档异常`;
  return "";
}

function docStatus(doc: LiteDocument): string {
  if (doc.run === RunningStatus.DONE && doc.status === "1") return "已完成";
  if (doc.run === RunningStatus.RUNNING) return `解析中 ${Math.floor(doc.progress || 0)}%`;
  if (doc.run === RunningStatus.FAIL || doc.run === RunningStatus.CANCEL) return "失败";
  return "排队中";
}

function docStatusClass(doc: LiteDocument): string {
  if (doc.run === RunningStatus.DONE && doc.status === "1") return "text-state-success";
  if (doc.run === RunningStatus.FAIL || doc.run === RunningStatus.CANCEL) return "text-state-error";
  return "text-text-secondary";
}

export function KnowledgePage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [selectedKbId, setSelectedKbId] = useState(() => getStoredKbId());
  const [selectedDialogId, setSelectedDialogId] = useState(() => getStoredDialogId());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => getStoredSidebarCollapsed());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [kbState, setKbState] = useState<KBReadyState>("empty");
  const [createKbOpen, setCreateKbOpen] = useState(false);
  const [newKbName, setNewKbName] = useState("");
  const [creatingKb, setCreatingKb] = useState(false);
  const [uploading, setUploading] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const tenantQuery = useQuery({
    queryKey: ["lite-tenant-info-knowledge"],
    queryFn: fetchTenantInfo,
  });
  const dialogsQuery = useQuery({
    queryKey: ["lite-dialogs-knowledge"],
    queryFn: () => listDialogs(),
  });
  const kbQuery = useQuery({
    queryKey: ["lite-kbs-knowledge"],
    queryFn: () => listKnowledgeBases(),
  });
  const docsQuery = useQuery({
    queryKey: ["lite-docs-knowledge", selectedKbId],
    queryFn: () => listDocuments(selectedKbId),
    enabled: Boolean(selectedKbId),
    refetchInterval: (query) => {
      const docs = (query.state.data ?? []) as LiteDocument[];
      const isParsing = docs.some((doc) => doc.run === RunningStatus.RUNNING);
      return isParsing ? 5000 : false;
    },
  });

  const dialogs = dialogsQuery.data?.dialogs ?? [];
  const kbs = kbQuery.data ?? [];
  const docs = docsQuery.data ?? [];
  const selectedKb = useMemo(() => kbs.find((kb) => kb.id === selectedKbId), [kbs, selectedKbId]);
  const readiness = useMemo(() => summarizeKbReadiness(docs), [docs]);

  useEffect(() => {
    if (kbs.length === 0) {
      if (selectedKbId) {
        setSelectedKbId("");
        setStoredKbId("");
      }
      return;
    }
    if (!selectedKbId || !kbs.some((kb) => kb.id === selectedKbId)) {
      const fallbackKb = kbs[0].id;
      setSelectedKbId(fallbackKb);
      setStoredKbId(fallbackKb);
    }
  }, [kbs, selectedKbId]);

  useEffect(() => {
    if (dialogs.length === 0) {
      if (selectedDialogId) {
        setSelectedDialogId("");
        setStoredDialogId("");
      }
      return;
    }
    if (!selectedDialogId || !dialogs.some((dialog) => dialog.id === selectedDialogId)) {
      const fallbackDialog = dialogs[0].id;
      setSelectedDialogId(fallbackDialog);
      setStoredDialogId(fallbackDialog);
    }
  }, [dialogs, selectedDialogId]);

  useEffect(() => {
    setKbState((prev) => {
      if (uploading) return "uploading";
      if (prev === "uploading") return readiness.state;
      return readiness.state;
    });
  }, [readiness.state, uploading]);

  useEffect(() => {
    setStatusMessage(statusText(kbState, readiness.readyCount, readiness.failedCount));
  }, [kbState, readiness.readyCount, readiness.failedCount]);

  useEffect(() => {
    const state = location.state as { createKb?: boolean } | null;
    if (!state?.createKb) {
      return;
    }
    setCreateKbOpen(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  function toggleSidebarCollapsed() {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    setStoredSidebarCollapsed(next);
  }

  async function handleCreateKb(event: FormEvent) {
    event.preventDefault();
    if (!newKbName.trim()) {
      return;
    }
    setCreatingKb(true);
    try {
      const kbId = await createKnowledgeBase(newKbName.trim());
      setNewKbName("");
      setCreateKbOpen(false);
      await kbQuery.refetch();
      setSelectedKbId(kbId);
      setStoredKbId(kbId);
      setStatusMessage("知识库创建成功");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "创建知识库失败");
    } finally {
      setCreatingKb(false);
    }
  }

  async function handleUploadChange(event: ChangeEvent<HTMLInputElement>) {
    if (!selectedKbId) {
      setStatusMessage("请先选择知识库");
      return;
    }
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) {
      return;
    }
    setUploading(true);
    setKbState("uploading");
    try {
      const uploaded = await uploadDocuments(selectedKbId, files);
      const docIds = uploaded.map((item) => item.id).filter(Boolean);
      if (docIds.length > 0) {
        await runDocuments(docIds);
        setKbState("parsing");
        await pollUntilParsed(selectedKbId, docIds);
      }
      await docsQuery.refetch();
      setStatusMessage("上传完成，解析已结束");
    } catch (error) {
      setKbState("error");
      setStatusMessage(error instanceof Error ? error.message : "上传或解析失败");
    } finally {
      setUploading(false);
      if (uploadInputRef.current) {
        uploadInputRef.current.value = "";
      }
    }
  }

  async function handleCreateDialog() {
    if (!selectedKbId) {
      setStatusMessage("请先选择知识库");
      return;
    }
    try {
      const llmId = tenantQuery.data?.llm_id;
      const created = await createDialog(`新会话 ${new Date().toLocaleTimeString()}`, selectedKbId, llmId);
      setStoredDialogId(created.id);
      navigate("/");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "创建会话失败");
    }
  }

  async function handleDeleteDialog(dialogId: string) {
    if (!window.confirm("确认删除这个会话吗？")) {
      return;
    }
    try {
      await removeDialog(dialogId);
      await dialogsQuery.refetch();
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "删除会话失败");
    }
  }

  function handleLogout() {
    authStorage.clear();
    navigate("/login");
  }

  return (
    <main className="h-screen bg-bg-app text-text-primary">
      <div className="h-full flex">
        <div className={`fixed inset-0 bg-black/25 z-20 lg:hidden ${sidebarOpen ? "block" : "hidden"}`} onClick={() => setSidebarOpen(false)} />
        <div
          className={`fixed top-0 left-0 bottom-0 z-30 transition-transform duration-180 lg:static lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-[120%]"
          }`}
        >
          <AppSidebar
            dialogs={dialogs}
            kbs={kbs}
            selectedDialogId={selectedDialogId}
            selectedKbId={selectedKbId}
            onSelectDialog={(dialogId) => {
              setSelectedDialogId(dialogId);
              setStoredDialogId(dialogId);
              navigate("/");
              setSidebarOpen(false);
            }}
            onSelectKb={(kbId) => {
              setSelectedKbId(kbId);
              setStoredKbId(kbId);
              setSidebarOpen(false);
            }}
            onCreateDialog={handleCreateDialog}
            onCreateKb={() => setCreateKbOpen(true)}
            onDeleteDialog={handleDeleteDialog}
            onOpenSettings={() => setSettingsOpen(true)}
            onToggleCollapse={toggleSidebarCollapsed}
            collapsed={sidebarCollapsed}
            loading={dialogsQuery.isLoading || kbQuery.isLoading}
          />
        </div>

        <section className="flex-1 min-w-0 flex flex-col bg-bg-panel">
          <section className="flex-1 min-h-0 overflow-auto relative">
            <div className="absolute top-3 left-3 z-10 lg:hidden">
              <Button variant="ghost" onClick={() => setSidebarOpen(true)}>
                <Menu className="size-4" />
                菜单
              </Button>
            </div>

            <div className="mx-auto w-full max-w-[1160px] px-4 md:px-7 py-6">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h2 className="text-[18px] font-semibold text-text-primary truncate">
                    {selectedKb?.name || "未选择知识库"}
                  </h2>
                  <p className={`text-sm ${kbState === "ready" ? "text-state-success" : kbState === "error" ? "text-state-error" : "text-text-secondary"}`}>
                    {statusMessage}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center">
                    <input
                      ref={uploadInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={handleUploadChange}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      loading={uploading}
                      disabled={!selectedKbId}
                      onClick={() => uploadInputRef.current?.click()}
                    >
                      <FileUp className="size-4" />
                      上传文档
                    </Button>
                  </label>
                </div>
              </div>

              <div className="mt-6">
                {!selectedKbId ? (
                  <div className="h-[52vh] flex flex-col items-center justify-center text-center bg-[#f5f6f8] rounded-xl border border-[#e7eaef]">
                    <FilePlus2 className="size-8 text-text-muted mb-2" />
                    <p className="text-sm text-text-secondary">请先在左侧知识库列表中选择或新建知识库。</p>
                    <Button type="button" className="mt-4" onClick={() => setCreateKbOpen(true)}>
                      新建知识库
                    </Button>
                  </div>
                ) : docs.length === 0 ? (
                  <div className="h-[52vh] flex flex-col items-center justify-center text-center bg-[#f5f6f8] rounded-xl">
                    <FilePlus2 className="size-8 text-text-muted mb-2" />
                    <p className="text-sm text-text-secondary">当前知识库还没有文档，点击右上角上传。</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <ul className="space-y-3">
                      {docs.map((doc) => (
                        <li key={doc.id} className="px-4 py-3.5 rounded-xl bg-[#f5f6f8] border border-[#e7eaef] hover:bg-[#f1f3f6]">
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-[13px] font-medium text-text-primary truncate">{doc.name}</p>
                            <p className={`text-xs ${docStatusClass(doc)}`}>{docStatus(doc)}</p>
                          </div>
                          {doc.progress_msg && (
                            <p className="text-xs text-text-muted mt-1 truncate">{doc.progress_msg}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </section>
        </section>
      </div>

      <Dialog.Root open={createKbOpen} onOpenChange={setCreateKbOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/35" />
          <Dialog.Content className="fixed z-50 left-1/2 top-1/2 w-[min(440px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-bg-panel shadow-panel p-5 border border-[#e5e8ee]">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-lg font-semibold text-text-primary">创建知识库</Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="inline-flex size-8 items-center justify-center rounded-lg text-text-secondary hover:bg-[#eceef2]"
                >
                  <X className="size-4" />
                </button>
              </Dialog.Close>
            </div>
            <p className="text-sm text-text-secondary mt-2">创建后即可向该知识库上传文档。</p>
            <form className="mt-4 space-y-3" onSubmit={handleCreateKb}>
              <Input
                value={newKbName}
                onChange={(event) => setNewKbName(event.target.value)}
                placeholder="例如：产品文档库"
                required
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setCreateKbOpen(false)}>
                  取消
                </Button>
                <Button type="submit" loading={creatingKb}>
                  创建
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <SettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onLogout={handleLogout}
      />
    </main>
  );
}
