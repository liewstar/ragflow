import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ChevronDown, ChevronRight, Menu, SendHorizontal, Sparkles, StopCircle } from "lucide-react";
import { AppSidebar } from "@/components/AppSidebar";
import { MarkdownContent } from "@/components/MarkdownContent";
import { SourcePreviewModal } from "@/components/SourcePreviewModal";
import { SourceReferenceList, SourceReferenceOpenPayload } from "@/components/SourceReferenceList";
import { SettingsModal } from "@/components/SettingsModal";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { authStorage } from "@/lib/auth-storage";
import {
  DialogListResult,
  createConversation,
  createDialog,
  getConversation,
  listConversations,
  listDialogs,
  renameDialog,
  removeDialog,
  streamCompletion,
} from "@/services/chat-service";
import { listDocuments, listKnowledgeBases, summarizeKbReadiness } from "@/services/kb-service";
import { fetchTenantInfo, fetchUserInfo } from "@/services/user-service";
import {
  getStoredDialogId,
  getStoredKbId,
  getStoredSidebarCollapsed,
  setStoredDialogId,
  setStoredKbId,
  setStoredSidebarCollapsed,
} from "@/store/workspace-store";
import { KBReadyState, RunningStatus } from "@/constants/domain";
import { LiteConversation, LiteDocument, LiteMessage, LiteReference, LiteReferenceChunk, LiteReferenceDocAgg } from "@/types/domain";

const LEGACY_PROLOGUE = "你好，我已经准备好基于你的知识库回答问题。";

function kbStateText(state: KBReadyState, readyCount: number, failedCount: number) {
  if (state === "empty") return "知识库无可用文档";
  if (state === "uploading") return "上传中";
  if (state === "parsing") return "解析中";
  if (state === "ready") return `${readyCount} 个文档可用`;
  if (state === "error") return `${failedCount} 个文档异常`;
  return "";
}

function parseAssistantContent(content: string): {
  think: string;
  answer: string;
  thinking: boolean;
} {
  const fullMatch = content.match(/<think>([\s\S]*?)<\/think>/i);
  if (fullMatch) {
    const think = fullMatch[1].trim();
    const answer = content.replace(fullMatch[0], "").trim();
    return { think, answer, thinking: false };
  }

  const openTagIndex = content.indexOf("<think>");
  if (openTagIndex !== -1) {
    const think = content.slice(openTagIndex + "<think>".length).trim();
    const answer = content.slice(0, openTagIndex).trim();
    return { think, answer, thinking: true };
  }

  return { think: "", answer: content, thinking: false };
}

function sanitizeConversationMessages(messages: LiteMessage[] | undefined): LiteMessage[] {
  if (!Array.isArray(messages)) {
    return [];
  }
  const next = [...messages];
  while (next.length > 0) {
    const first = next[0];
    if (first.role !== "assistant") {
      break;
    }
    const content = (first.content || "").trim();
    if (!content || content === LEGACY_PROLOGUE) {
      next.shift();
      continue;
    }
    break;
  }
  return next;
}

function normalizeReferenceEntry(reference?: LiteReference): LiteReference {
  const chunks = Array.isArray(reference?.chunks) ? reference.chunks : [];
  return {
    chunks,
    doc_aggs: reference?.doc_aggs,
    total: reference?.total ?? chunks.length,
  };
}

function sanitizeConversationReferences(references: LiteReference[] | undefined): LiteReference[] {
  if (!Array.isArray(references)) {
    return [];
  }
  return references.map((item) => normalizeReferenceEntry(item));
}

function toArrayDocAggs(docAggs?: LiteReference["doc_aggs"]): LiteReferenceDocAgg[] {
  if (!docAggs) {
    return [];
  }
  if (Array.isArray(docAggs)) {
    return docAggs;
  }
  return Object.values(docAggs);
}

function resolveChunkDocumentId(chunk?: LiteReferenceChunk): string {
  return chunk?.document_id?.trim() ?? "";
}

function resolveDocIdFromReference(reference: LiteReference | undefined, chunk?: LiteReferenceChunk, fallbackName?: string): string {
  const fromChunk = resolveChunkDocumentId(chunk);
  if (fromChunk) {
    return fromChunk;
  }
  const docAggs = toArrayDocAggs(reference?.doc_aggs);
  const target = docAggs.find((item) => item.doc_name === (chunk?.document_name || fallbackName));
  return target?.doc_id?.trim() ?? "";
}

function pickDocChunks(reference: LiteReference, docId: string, fallbackChunk?: LiteReferenceChunk): LiteReferenceChunk[] {
  const chunks = Array.isArray(reference.chunks) ? reference.chunks : [];
  const filtered = chunks.filter((chunk) => resolveChunkDocumentId(chunk) === docId);
  if (filtered.length > 0) {
    return filtered;
  }
  return fallbackChunk ? [fallbackChunk] : [];
}

function buildDialogNameFromQuestion(question: string): string {
  const text = question.replace(/\s+/g, " ").trim();
  if (!text) {
    return `新会话 ${new Date().toLocaleTimeString()}`;
  }
  const limit = 24;
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

function buildDialogNameFromAssistant(answer: string, fallbackQuestion: string): string {
  const withoutThink = answer
    .replace(/<think>[\s\S]*?<\/think>/gi, " ")
    .replace(/`+/g, "")
    .replace(/#+\s?/g, "")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const sentence = withoutThink.split(/[。！？.!?]/)[0]?.trim() || "";
  const base = sentence || buildDialogNameFromQuestion(fallbackQuestion);
  const limit = 24;
  return base.length > limit ? `${base.slice(0, limit)}…` : base;
}

function ThinkingBlock({ content, streaming }: { content: string; streaming: boolean }) {
  const [expanded, setExpanded] = useState(true);

  if (!content.trim()) {
    return null;
  }

  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-text-secondary"
      >
        {expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        <span>{streaming ? "思考中..." : "已思考"}</span>
      </button>
      {expanded && (
        <div className="mt-1.5 text-[14px] leading-7 text-[#8c95a4] whitespace-pre-wrap">
          {content}
        </div>
      )}
    </div>
  );
}

interface SourcePreviewState {
  open: boolean;
  documentId: string;
  documentName: string;
  chunks: LiteReferenceChunk[];
  selectedChunkIndex: number;
}

export function ChatPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const messageScrollRef = useRef<HTMLElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const streamControllerRef = useRef<AbortController | null>(null);
  const pendingDialogIdRef = useRef("");

  const [selectedKbId, setSelectedKbId] = useState(() => getStoredKbId());
  const [selectedDialogId, setSelectedDialogId] = useState(() => getStoredDialogId());
  const [selectedConversationId, setSelectedConversationId] = useState("");
  const [messages, setMessages] = useState<LiteMessage[]>([]);
  const [references, setReferences] = useState<LiteReference[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [kbState, setKbState] = useState<KBReadyState>("empty");
  const [statusMessage, setStatusMessage] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => getStoredSidebarCollapsed());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isDraftDialog, setIsDraftDialog] = useState(false);
  const [followStreamBottom, setFollowStreamBottom] = useState(true);
  const [sourcePreview, setSourcePreview] = useState<SourcePreviewState>({
    open: false,
    documentId: "",
    documentName: "",
    chunks: [],
    selectedChunkIndex: 0,
  });

  const userQuery = useQuery({
    queryKey: ["lite-user-info"],
    queryFn: fetchUserInfo,
  });
  const tenantQuery = useQuery({
    queryKey: ["lite-tenant-info"],
    queryFn: fetchTenantInfo,
  });
  const dialogsQuery = useQuery({
    queryKey: ["lite-dialogs"],
    queryFn: () => listDialogs(),
  });
  const kbQuery = useQuery({
    queryKey: ["lite-kbs-chat"],
    queryFn: () => listKnowledgeBases(),
  });
  const docsQuery = useQuery({
    queryKey: ["lite-docs-chat", selectedKbId],
    queryFn: () => listDocuments(selectedKbId),
    enabled: Boolean(selectedKbId),
    refetchInterval: (query) => {
      const docs = (query.state.data ?? []) as LiteDocument[];
      const isParsing = docs.some((doc) => doc.run === RunningStatus.RUNNING);
      return isParsing ? 5000 : false;
    },
  });
  const conversationListQuery = useQuery({
    queryKey: ["lite-conversations", selectedDialogId],
    queryFn: () => listConversations(selectedDialogId),
    enabled: Boolean(selectedDialogId),
  });
  const conversationQuery = useQuery({
    queryKey: ["lite-conversation", selectedConversationId],
    queryFn: () => getConversation(selectedConversationId),
    enabled: Boolean(selectedConversationId),
  });

  const dialogs = dialogsQuery.data?.dialogs ?? [];
  const kbs = kbQuery.data ?? [];
  const docs = docsQuery.data ?? [];
  const readiness = useMemo(() => summarizeKbReadiness(docs), [docs]);
  const isKbReady = readiness.state === "ready" && Boolean(selectedKbId);
  const canSend = isKbReady && !sending;
  const isEmptyConversation = messages.length === 0;
  const composerMinHeight = 40;
  const composerMaxHeight = 172;
  const messageRows = useMemo(() => {
    let assistantIndex = -1;
    return messages.map((message, index) => {
      let reference: LiteReference | undefined;
      if (message.role === "assistant") {
        assistantIndex += 1;
        reference = references[assistantIndex];
      }
      return { message, index, reference };
    });
  }, [messages, references]);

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
      const waitingPendingDialog =
        Boolean(pendingDialogIdRef.current) && pendingDialogIdRef.current === selectedDialogId;
      if (waitingPendingDialog || sending) {
        return;
      }
      if (selectedDialogId && !isDraftDialog) {
        setSelectedDialogId("");
        setStoredDialogId("");
      }
      return;
    }
    if (isDraftDialog) {
      return;
    }
    if (!selectedDialogId) {
      const fallbackDialog = dialogs[0].id;
      setSelectedDialogId(fallbackDialog);
      setStoredDialogId(fallbackDialog);
      return;
    }
    const exists = dialogs.some((dialog) => dialog.id === selectedDialogId);
    if (!exists) {
      if (pendingDialogIdRef.current && pendingDialogIdRef.current === selectedDialogId) {
        return;
      }
      const fallbackDialog = dialogs[0].id;
      setSelectedDialogId(fallbackDialog);
      setStoredDialogId(fallbackDialog);
    }
  }, [dialogs, selectedDialogId, isDraftDialog, sending]);

  useEffect(() => {
    if (!selectedDialogId) {
      return;
    }
    const dialog = dialogs.find((item) => item.id === selectedDialogId);
    const dialogKb = dialog?.kb_ids?.[0];
    if (dialogKb && dialogKb !== selectedKbId) {
      setSelectedKbId(dialogKb);
      setStoredKbId(dialogKb);
    }
  }, [dialogs, selectedDialogId, selectedKbId]);

  useEffect(() => {
    if (!selectedDialogId) {
      if (selectedConversationId) {
        setSelectedConversationId("");
      }
      if (references.length > 0) {
        setReferences([]);
      }
      return;
    }
    if (sending || conversationListQuery.isFetching) {
      return;
    }
    const list = conversationListQuery.data ?? [];
    if (list.length === 0) {
      const waitingPendingDialog =
        Boolean(pendingDialogIdRef.current) && pendingDialogIdRef.current === selectedDialogId;
      const keepRenderedConversation = Boolean(selectedConversationId) && messages.length > 0;
      if (waitingPendingDialog || keepRenderedConversation) {
        return;
      }
      setSelectedConversationId("");
      setMessages([]);
      setReferences([]);
      return;
    }
    if (!selectedConversationId || !list.some((item) => item.id === selectedConversationId)) {
      setSelectedConversationId(list[0].id);
    }
  }, [
    conversationListQuery.data,
    conversationListQuery.isFetching,
    selectedConversationId,
    selectedDialogId,
    sending,
    messages.length,
    references.length,
  ]);

  useEffect(() => {
    if (sending) {
      return;
    }
    const current = conversationQuery.data as LiteConversation | undefined;
    if (current?.message) {
      setMessages(sanitizeConversationMessages(current.message));
      setReferences(sanitizeConversationReferences(current.reference));
    }
  }, [conversationQuery.data, sending]);

  useEffect(() => {
    setSourcePreview((prev) => {
      if (!prev.open) {
        return prev;
      }
      return { ...prev, open: false };
    });
  }, [selectedConversationId, selectedDialogId]);

  useEffect(() => {
    setKbState(readiness.state);
  }, [readiness.state]);

  useEffect(() => {
    setStatusMessage(kbStateText(kbState, readiness.readyCount, readiness.failedCount));
  }, [kbState, readiness.readyCount, readiness.failedCount]);

  useEffect(() => {
    const container = messageScrollRef.current;
    if (!container || !followStreamBottom) {
      return;
    }
    const behavior: ScrollBehavior = sending ? "auto" : "smooth";
    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });
  }, [messages, followStreamBottom, sending]);

  useEffect(() => {
    return () => {
      streamControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    syncComposerHeight();
  }, [input]);

  function toggleSidebarCollapsed() {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    setStoredSidebarCollapsed(next);
  }

  async function handleCreateDialog() {
    if (!selectedKbId) {
      setStatusMessage("请先去知识库页面创建并选择知识库");
      return;
    }
    setIsDraftDialog(true);
    setSelectedDialogId("");
    setStoredDialogId("");
    setSelectedConversationId("");
    setMessages([]);
    setReferences([]);
    setFollowStreamBottom(true);
    setStatusMessage("已创建新会话草稿，发送第一条消息后生成会话");
  }

  async function handleDeleteDialog(dialogId: string) {
    if (!window.confirm("确认删除这个会话吗？")) {
      return;
    }
    try {
      await removeDialog(dialogId);
      const result = await dialogsQuery.refetch();
      const nextDialogs = result.data?.dialogs ?? [];
      if (nextDialogs.length > 0) {
        const next = nextDialogs[0].id;
        setSelectedDialogId(next);
        setStoredDialogId(next);
        setIsDraftDialog(false);
        setFollowStreamBottom(true);
      } else {
        setSelectedDialogId("");
        setStoredDialogId("");
        setSelectedConversationId("");
        setMessages([]);
        setReferences([]);
        setFollowStreamBottom(true);
      }
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "删除会话失败");
    }
  }

  async function ensureConversation(question: string): Promise<{
    conversationId: string;
    dialogId: string;
    createdDialog?: Awaited<ReturnType<typeof createDialog>>;
  }> {
    let dialogId = selectedDialogId;
    let createdDialog: Awaited<ReturnType<typeof createDialog>> | undefined;
    if (!dialogId) {
      if (!selectedKbId) {
        throw new Error("请先选择知识库");
      }
      const llmId = tenantQuery.data?.llm_id;
      const created = await createDialog(buildDialogNameFromQuestion(question), selectedKbId, llmId);
      dialogId = created.id;
      createdDialog = created;
      pendingDialogIdRef.current = dialogId;
      queryClient.setQueryData<DialogListResult>(["lite-dialogs"], (previous) => {
        const fallback: DialogListResult = { dialogs: [], total: 0 };
        const current = previous ?? fallback;
        if (current.dialogs.some((item) => item.id === created.id)) {
          return current;
        }
        return {
          dialogs: [created, ...current.dialogs],
          total: current.total + 1,
        };
      });
      setSelectedDialogId(dialogId);
      setStoredDialogId(dialogId);
      setIsDraftDialog(false);
      try {
        await dialogsQuery.refetch();
      } finally {
        pendingDialogIdRef.current = "";
      }
    }

    if (selectedConversationId && selectedDialogId && selectedDialogId === dialogId && !isDraftDialog) {
      return { conversationId: selectedConversationId, dialogId, createdDialog };
    }

    const conversation = await createConversation(dialogId, buildDialogNameFromQuestion(question));
    queryClient.setQueryData<LiteConversation[]>(["lite-conversations", dialogId], (previous) => {
      const list = previous ?? [];
      if (list.some((item) => item.id === conversation.id)) {
        return list;
      }
      return [conversation, ...list];
    });
    setSelectedConversationId(conversation.id);
    return { conversationId: conversation.id, dialogId, createdDialog };
  }

  async function handleSendMessage(event?: FormEvent) {
    event?.preventDefault();
    if (!input.trim()) {
      return;
    }
    if (!canSend) {
      setStatusMessage("知识库尚未就绪，请先在知识库页上传并解析文档");
      return;
    }

    const content = input.trim();
    setInput("");
    setSending(true);
    setFollowStreamBottom(true);

    try {
      const ensureResult = await ensureConversation(content);
      const conversationId = ensureResult.conversationId;
      const currentMessages = [...sanitizeConversationMessages(messages)];
      const currentAssistantIndex = currentMessages.filter((item) => item.role === "assistant").length;
      const userMessageId = crypto.randomUUID();
      const userMessage: LiteMessage = { id: userMessageId, role: "user", content };
      const assistantPlaceholder: LiteMessage = { id: userMessageId, role: "assistant", content: "" };
      const outgoing = [...currentMessages, userMessage];
      setMessages([...outgoing, assistantPlaceholder]);

      streamControllerRef.current?.abort();
      streamControllerRef.current = new AbortController();

      let assistantText = "";
      await streamCompletion(
        conversationId,
        outgoing,
        (streamEvent) => {
          if (streamEvent.start_to_think && !assistantText.includes("<think>")) {
            assistantText += "<think>";
          }
          if (streamEvent.end_to_think && assistantText.includes("<think>") && !assistantText.includes("</think>")) {
            assistantText += "</think>";
          }

          if (streamEvent.answer) {
            if (assistantText && streamEvent.answer.startsWith(assistantText)) {
              assistantText = streamEvent.answer;
            } else {
              assistantText += streamEvent.answer;
            }
          }

          if (!streamEvent.answer && !streamEvent.start_to_think && !streamEvent.end_to_think) {
            if (streamEvent.reference) {
              setReferences((prev) => {
                const next = [...prev];
                next[currentAssistantIndex] = normalizeReferenceEntry(streamEvent.reference);
                return next;
              });
            }
            return;
          }

          if (streamEvent.reference) {
            setReferences((prev) => {
              const next = [...prev];
              next[currentAssistantIndex] = normalizeReferenceEntry(streamEvent.reference);
              return next;
            });
          }

          setMessages((prev) => {
            if (prev.length === 0) return prev;
            const next = [...prev];
            next[next.length - 1] = { ...next[next.length - 1], role: "assistant", content: assistantText };
            return next;
          });
        },
        streamControllerRef.current.signal,
      );

      const latest = await getConversation(conversationId);
      const normalizedMessages = sanitizeConversationMessages(latest.message ?? []);
      const normalizedReferences = sanitizeConversationReferences(latest.reference);
      setMessages(normalizedMessages);
      setReferences(normalizedReferences);
      setSelectedConversationId(latest.id);
      queryClient.setQueryData(["lite-conversation", latest.id], latest);
      queryClient.setQueryData<LiteConversation[]>(
        ["lite-conversations", ensureResult.dialogId],
        (previous) => {
          const list = previous ?? [];
          const withoutCurrent = list.filter((item) => item.id !== latest.id);
          return [latest, ...withoutCurrent];
        },
      );

      if (ensureResult.createdDialog) {
        const latestAssistant = [...normalizedMessages].reverse().find((m) => m.role === "assistant");
        const nextName = buildDialogNameFromAssistant(latestAssistant?.content ?? "", content);
        try {
          await renameDialog(ensureResult.createdDialog, nextName);
        } catch {
          // ignore rename failure to avoid breaking main send flow
        }
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["lite-conversations", ensureResult.dialogId] }),
        dialogsQuery.refetch(),
      ]);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setStatusMessage(error instanceof Error ? error.message : "发送消息失败");
    } finally {
      setSending(false);
    }
  }

  function syncComposerHeight() {
    const el = textAreaRef.current;
    if (!el) return;
    el.style.height = "0px";
    const nextHeight = Math.min(Math.max(el.scrollHeight, composerMinHeight), composerMaxHeight);
    el.style.height = `${nextHeight}px`;
  }

  function handleComposerChange(value: string) {
    setInput(value);
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSendMessage();
    }
  }

  function stopStreaming() {
    streamControllerRef.current?.abort();
    setSending(false);
  }

  function handleLogout() {
    authStorage.clear();
    navigate("/login");
  }

  function switchKnowledgeBase(kbId: string) {
    setSelectedKbId(kbId);
    setStoredKbId(kbId);
    setIsDraftDialog(true);
    setSelectedDialogId("");
    setStoredDialogId("");
    setSelectedConversationId("");
    setMessages([]);
    setReferences([]);
    setFollowStreamBottom(true);
    setStatusMessage("已切换知识库，发送消息时将自动创建新会话");
  }

  function isNearBottom(container: HTMLElement) {
    const distance = container.scrollHeight - container.scrollTop - container.clientHeight;
    return distance <= 96;
  }

  function handleMessagesScroll() {
    const container = messageScrollRef.current;
    if (!container) {
      return;
    }
    setFollowStreamBottom(isNearBottom(container));
  }

  function openSourcePreview(
    documentId: string,
    documentName: string,
    chunks: LiteReferenceChunk[],
    selectedChunkIndex = 0,
  ) {
    const safeIndex = chunks.length > 0 ? Math.min(Math.max(0, selectedChunkIndex), chunks.length - 1) : 0;
    setSourcePreview({
      open: true,
      documentId,
      documentName,
      chunks,
      selectedChunkIndex: safeIndex,
    });
  }

  function handleCitationClick(reference: LiteReference | undefined, chunkIndex: number) {
    if (!reference) {
      return;
    }
    const chunks = Array.isArray(reference.chunks) ? reference.chunks : [];
    const targetChunk = chunks[chunkIndex];
    if (!targetChunk) {
      setStatusMessage(`未找到引用片段 [ID:${chunkIndex}]`);
      return;
    }
    const docId = resolveDocIdFromReference(reference, targetChunk);
    if (!docId) {
      setStatusMessage("该引用缺少文档标识，暂时无法预览");
      return;
    }
    const docChunks = pickDocChunks(reference, docId, targetChunk);
    const localIndex = docChunks.findIndex((item) => item === targetChunk);
    openSourcePreview(docId, targetChunk.document_name || "来源文档", docChunks, localIndex >= 0 ? localIndex : 0);
  }

  function handleSourceReferenceOpen(reference: LiteReference | undefined, payload: SourceReferenceOpenPayload) {
    if (!reference) {
      return;
    }
    const chunks = Array.isArray(reference.chunks) ? reference.chunks : [];
    const targetChunk =
      typeof payload.chunkIndex === "number" && payload.chunkIndex >= 0 ? chunks[payload.chunkIndex] : undefined;
    const docId = payload.docId?.trim() || resolveDocIdFromReference(reference, targetChunk, payload.docName);
    if (!docId) {
      setStatusMessage("该来源文档暂不支持预览（缺少文档 ID）");
      return;
    }

    const docName = payload.docName || targetChunk?.document_name || "来源文档";
    const docChunks = pickDocChunks(reference, docId, targetChunk);
    const localIndex = targetChunk ? docChunks.findIndex((item) => item === targetChunk) : 0;
    openSourcePreview(docId, docName, docChunks, localIndex >= 0 ? localIndex : 0);
  }

  const kbOptions = kbs.map((kb) => ({ label: kb.name, value: kb.id }));
  const currentDialogName = dialogs.find((d) => d.id === selectedDialogId)?.name || "新会话";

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
              setIsDraftDialog(false);
              setSelectedConversationId("");
              setMessages([]);
              setReferences([]);
              setFollowStreamBottom(true);
              setSidebarOpen(false);
            }}
            onSelectKb={(kbId) => {
              setSelectedKbId(kbId);
              setStoredKbId(kbId);
              setSidebarOpen(false);
              navigate("/knowledge");
            }}
            onCreateDialog={handleCreateDialog}
            onCreateKb={() => {
              navigate("/knowledge", { state: { createKb: true } });
              setSidebarOpen(false);
            }}
            onDeleteDialog={handleDeleteDialog}
            onOpenSettings={() => setSettingsOpen(true)}
            onToggleCollapse={toggleSidebarCollapsed}
            collapsed={sidebarCollapsed}
            loading={dialogsQuery.isLoading || kbQuery.isLoading}
          />
        </div>

        <section className="flex-1 min-w-0 flex flex-col bg-bg-panel">
          <header className="h-12 px-3 sm:px-4 md:h-14 md:px-6 flex items-center justify-between border-b border-black/[0.04]">
            <div className="min-w-0">
              <h1 className="truncate text-[14px] font-semibold text-text-primary md:text-[15px]">{currentDialogName}</h1>
              <p className="hidden text-xs text-text-muted sm:block">
                {userQuery.data?.nickname ? `你好，${userQuery.data.nickname}` : "RAGFlow Lite"}
              </p>
            </div>
            <Button variant="ghost" className="lg:hidden" onClick={() => setSidebarOpen(true)}>
              <Menu className="size-4" />
              菜单
            </Button>
          </header>

          <section
            ref={(element) => {
              messageScrollRef.current = element;
            }}
            onScroll={handleMessagesScroll}
            className="flex-1 min-h-0 overflow-auto"
          >
            <div className="mx-auto w-full max-w-[860px] px-3 sm:px-4 md:px-6 py-5 md:py-9">
              {isEmptyConversation ? (
                <div className="h-[36vh] md:h-[42vh] flex flex-col items-center justify-center text-center">
                  <Sparkles className="size-8 text-text-muted mb-3" />
                  <p className="text-sm text-text-secondary">
                    {kbs.length === 0 ? "先去知识库页面创建知识库并上传文档。" : "开始提问，我会基于关联知识库回答。"}
                  </p>
                </div>
              ) : (
                <ul className="space-y-4 md:space-y-6">
                  {messageRows.map(({ message, index, reference }) => (
                    <li
                      key={`${message.role}-${index}-${message.content.slice(0, 20)}`}
                      className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      {message.role === "assistant" ? (
                        <div className="max-w-full sm:max-w-[94%] text-[14px] leading-7 md:text-[15px]">
                          {(() => {
                            const parsed = parseAssistantContent(message.content || "");
                            const isLatestStreaming = sending && index === messages.length - 1;
                            return (
                              <>
                                {(parsed.think || parsed.thinking) && (
                                  <ThinkingBlock content={parsed.think} streaming={parsed.thinking && isLatestStreaming} />
                                )}
                                {parsed.answer ? (
                                  <MarkdownContent
                                    content={parsed.answer}
                                    onCitationClick={(chunkIndex) => handleCitationClick(reference, chunkIndex)}
                                  />
                                ) : isLatestStreaming && !parsed.think ? (
                                  <span className="inline-block animate-pulsecursor text-lg">▍</span>
                                ) : null}
                                {!isLatestStreaming && (
                                  <SourceReferenceList
                                    reference={reference}
                                    onOpenReference={(payload) => handleSourceReferenceOpen(reference, payload)}
                                  />
                                )}
                              </>
                            );
                          })()}
                        </div>
                      ) : (
                        <div className="max-w-[96%] sm:max-w-[86%] rounded-2xl border border-[#e3e7ee] bg-[#edf0f4] px-3.5 py-2.5 text-[14px] leading-6 md:px-4 md:text-[15px] md:leading-7 whitespace-pre-wrap shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
                          {message.content}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <footer className="px-2.5 md:px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+10px)] md:pb-6">
            <div className="mx-auto w-full max-w-[860px]">
              <form
                onSubmit={handleSendMessage}
                className="rounded-2xl md:rounded-[20px] border border-[#e2e6ed] bg-white px-3.5 md:px-4 pt-2.5 md:pt-3 pb-2 shadow-[0_8px_24px_rgba(15,23,42,0.08),0_1px_4px_rgba(15,23,42,0.04)]"
              >
                <textarea
                  ref={textAreaRef}
                  rows={1}
                  value={input}
                  disabled={!isKbReady || sending}
                  placeholder={
                    !isKbReady
                      ? "知识库未就绪，请先去知识库页上传并解析文档"
                      : sending
                        ? "正在生成回答..."
                        : "输入你的问题，按 Enter 发送（Shift + Enter 换行）"
                  }
                  onChange={(event) => handleComposerChange(event.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  className="block w-full resize-none border-0 bg-transparent px-0 py-1 text-[14px] leading-6 md:text-[15px] text-text-primary placeholder:text-text-muted shadow-none outline-none ring-0 focus:border-0 focus:outline-none focus:ring-0 focus-visible:border-0 focus-visible:outline-none focus-visible:ring-0 disabled:text-text-muted"
                  style={{ minHeight: `${composerMinHeight}px`, maxHeight: `${composerMaxHeight}px` }}
                />

                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 min-w-0 w-full sm:w-auto">
                    <div className="relative w-full sm:min-w-[210px] sm:max-w-[260px]">
                      <BookOpen className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-text-muted pointer-events-none" />
                      <Select
                        value={selectedKbId}
                        options={kbOptions.length > 0 ? kbOptions : [{ label: "暂无知识库", value: "" }]}
                        onChange={(event) => switchKnowledgeBase(event.target.value)}
                        className="h-8 w-full bg-[#f1f3f6] text-xs pl-8 border border-transparent rounded-lg focus:ring-0 focus:border-border-soft"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    {sending && (
                      <button
                        type="button"
                        onClick={stopStreaming}
                        className="h-8 px-2.5 rounded-lg text-xs text-text-secondary hover:bg-[#e6e9ef] inline-flex items-center gap-1"
                      >
                        <StopCircle className="size-3.5" />
                        停止
                      </button>
                    )}
                    <Button type="submit" loading={sending} disabled={!canSend || !input.trim()} className="h-8 min-w-[72px] rounded-lg px-3">
                      <SendHorizontal className="size-4" />
                      发送
                    </Button>
                  </div>
                </div>
              </form>
            </div>
          </footer>
        </section>
      </div>

      <SettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onLogout={handleLogout}
      />
      <SourcePreviewModal
        open={sourcePreview.open}
        onOpenChange={(open) => setSourcePreview((prev) => ({ ...prev, open }))}
        documentId={sourcePreview.documentId}
        documentName={sourcePreview.documentName}
        chunks={sourcePreview.chunks}
        selectedChunkIndex={sourcePreview.selectedChunkIndex}
        onSelectChunkIndex={(selectedChunkIndex) =>
          setSourcePreview((prev) => ({
            ...prev,
            selectedChunkIndex,
          }))
        }
      />
    </main>
  );
}
