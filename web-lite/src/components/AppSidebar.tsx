import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  MessageSquare,
  Plus,
  Search,
  Settings2,
  SquarePen,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  getStoredSidebarDialogSectionOpen,
  getStoredSidebarKbSectionOpen,
  setStoredSidebarDialogSectionOpen,
  setStoredSidebarKbSectionOpen,
} from "@/store/workspace-store";
import { LiteDialog, LiteKB } from "@/types/domain";

interface AppSidebarProps {
  dialogs: LiteDialog[];
  kbs: LiteKB[];
  selectedDialogId: string;
  selectedKbId: string;
  onSelectDialog: (dialogId: string) => void;
  onSelectKb: (kbId: string) => void;
  onCreateDialog: () => void;
  onCreateKb?: () => void;
  onDeleteDialog: (dialogId: string) => void;
  onOpenSettings: () => void;
  onToggleCollapse: () => void;
  collapsed: boolean;
  loading?: boolean;
}

const DIALOG_PAGE_SIZE = 18;

export function AppSidebar({
  dialogs,
  kbs,
  selectedDialogId,
  selectedKbId,
  onSelectDialog,
  onSelectKb,
  onCreateDialog,
  onCreateKb,
  onDeleteDialog,
  onOpenSettings,
  onToggleCollapse,
  collapsed,
  loading = false,
}: AppSidebarProps) {
  const [dialogSectionOpen, setDialogSectionOpen] = useState(() => getStoredSidebarDialogSectionOpen());
  const [kbSectionOpen, setKbSectionOpen] = useState(() => getStoredSidebarKbSectionOpen());
  const [dialogKeyword, setDialogKeyword] = useState("");
  const [visibleDialogCount, setVisibleDialogCount] = useState(DIALOG_PAGE_SIZE);

  const activeDialogId = selectedDialogId || dialogs[0]?.id || "";
  const activeKbId = selectedKbId || kbs[0]?.id || "";

  const filteredDialogs = useMemo(() => {
    const keyword = dialogKeyword.trim().toLowerCase();
    if (!keyword) {
      return dialogs;
    }
    return dialogs.filter((dialog) => (dialog.name || "未命名会话").toLowerCase().includes(keyword));
  }, [dialogs, dialogKeyword]);

  const visibleDialogs = filteredDialogs.slice(0, visibleDialogCount);
  const hasMoreDialogs = filteredDialogs.length > visibleDialogCount;

  useEffect(() => {
    setVisibleDialogCount(DIALOG_PAGE_SIZE);
  }, [dialogKeyword]);

  function toggleDialogSection() {
    const next = !dialogSectionOpen;
    setDialogSectionOpen(next);
    setStoredSidebarDialogSectionOpen(next);
  }

  function toggleKbSection() {
    const next = !kbSectionOpen;
    setKbSectionOpen(next);
    setStoredSidebarKbSectionOpen(next);
  }

  if (collapsed) {
    const navBtnClass =
      "h-9 w-full rounded-xl text-text-secondary hover:bg-[#e9ebef] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center";
    const activeNavBtnClass = "bg-[#e6e9ef] text-text-primary shadow-[inset_0_0_0_1px_#dae0e8]";

    return (
      <aside className="h-full w-[68px] border-r border-[#e7eaef] bg-[#f4f5f7] py-3 flex flex-col items-center md:w-[70px]">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="inline-flex size-8 items-center justify-center rounded-xl text-text-secondary hover:bg-[#e9ebef]"
          aria-label="expand-sidebar"
          title="展开侧栏"
        >
          <ChevronRight className="size-4" />
        </button>
        <div className="mt-4 w-full px-2 space-y-1.5">
          <button
            type="button"
            onClick={onCreateDialog}
            className={navBtnClass}
            aria-label="new-dialog"
            title="新建会话"
          >
            <SquarePen className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => activeDialogId && onSelectDialog(activeDialogId)}
            disabled={!activeDialogId}
            className={`${navBtnClass} ${activeDialogId ? activeNavBtnClass : ""}`}
            aria-label="first-dialog"
            title="当前会话"
          >
            <MessageSquare className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => activeKbId && onSelectKb(activeKbId)}
            disabled={!activeKbId}
            className={`${navBtnClass} ${activeKbId ? activeNavBtnClass : ""}`}
            aria-label="first-kb"
            title="当前知识库"
          >
            <BookOpen className="size-4" />
          </button>
          {onCreateKb && (
            <button
              type="button"
              onClick={onCreateKb}
              className={navBtnClass}
              aria-label="new-kb"
              title="新建知识库"
            >
              <FolderPlus className="size-4" />
            </button>
          )}
        </div>
        <div className="mt-auto w-full px-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="h-9 w-full rounded-xl text-text-secondary hover:bg-[#e9ebef] inline-flex items-center justify-center"
            aria-label="open-settings"
            title="设置"
          >
            <Settings2 className="size-4" />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="h-full w-[84vw] max-w-[310px] border-r border-[#e7eaef] bg-[#f4f5f7] flex flex-col md:w-[276px]">
      <header className="px-3.5 pt-4 pb-2">
        <div className="flex items-center justify-between">
          <p className="text-[12px] text-text-muted font-medium tracking-[0.06em]">工作台</p>
          <button
            type="button"
            onClick={onToggleCollapse}
            className="inline-flex size-8 items-center justify-center rounded-xl text-text-secondary hover:bg-[#e9ebef]"
            aria-label="collapse-sidebar"
            title="收起侧栏"
          >
            <ChevronLeft className="size-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-auto thin-scrollbar px-2.5 py-3.5 space-y-4">
        <section>
          <div className="px-2 py-1.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleDialogSection}
              className="min-w-0 inline-flex items-center gap-1 text-[11px] font-semibold tracking-[0.06em] text-text-muted hover:text-text-secondary"
            >
              <ChevronDown className={`size-3.5 transition-transform ${dialogSectionOpen ? "" : "-rotate-90"}`} />
              <span>对话</span>
              <span className="text-[10px] text-text-muted">({dialogs.length})</span>
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onCreateDialog}
                className="inline-flex size-7 items-center justify-center rounded-xl text-text-secondary hover:bg-[#e9ebef]"
                aria-label="new-dialog"
                title="新建会话"
              >
                <Plus className="size-4" />
              </button>
            </div>
          </div>
          {dialogSectionOpen && (
            <>
              {dialogs.length > 6 && (
                <div className="px-2 pb-2">
                  <label className="relative block">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-text-muted" />
                    <input
                      value={dialogKeyword}
                      onChange={(event) => setDialogKeyword(event.target.value)}
                      placeholder="搜索会话"
                      className="h-8 w-full rounded-lg border border-transparent bg-[#e9edf2] pl-8 pr-2.5 text-xs text-text-primary placeholder:text-text-muted focus:border-[#d5dbe5] focus:bg-[#eef1f5] focus:outline-none"
                    />
                  </label>
                </div>
              )}
              {loading && dialogs.length === 0 && <div className="text-sm text-text-muted px-2 py-2.5">会话加载中...</div>}
              {!loading && filteredDialogs.length === 0 && (
                <div className="text-sm text-text-muted px-2 py-2.5">{dialogKeyword ? "未找到匹配会话" : "暂无会话"}</div>
              )}
              <ul className="space-y-1.5">
                {visibleDialogs.map((dialog) => (
                  <li key={dialog.id}>
                    <button
                      type="button"
                      onClick={() => onSelectDialog(dialog.id)}
                      className={`group w-full rounded-xl px-2.5 py-2.5 text-left transition-colors ${
                        dialog.id === selectedDialogId ? "bg-[#e7e9ee]" : "hover:bg-[#eceef2]"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <MessageSquare className={`size-4 ${dialog.id === selectedDialogId ? "text-text-secondary" : "text-text-muted"}`} />
                        <span className="min-w-0 flex-1 truncate text-[13px] text-text-primary">{dialog.name || "未命名会话"}</span>
                        <span
                          className="inline-flex size-6 items-center justify-center rounded-lg text-text-muted opacity-0 group-hover:opacity-100 hover:text-state-error hover:bg-[#dfe4ec]"
                          onClick={(event) => {
                            event.stopPropagation();
                            onDeleteDialog(dialog.id);
                          }}
                          aria-label={`delete-${dialog.id}`}
                          title="删除会话"
                        >
                          <Trash2 className="size-3.5" />
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {hasMoreDialogs && (
                <div className="pt-1 px-2">
                  <button
                    type="button"
                    className="w-full h-8 rounded-lg text-xs text-text-secondary hover:bg-[#e9ebef]"
                    onClick={() => setVisibleDialogCount((count) => count + DIALOG_PAGE_SIZE)}
                  >
                    显示更多 {Math.min(DIALOG_PAGE_SIZE, filteredDialogs.length - visibleDialogCount)} 条
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <section>
          <div className="px-2 py-1.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleKbSection}
              className="min-w-0 inline-flex items-center gap-1 text-[11px] font-semibold tracking-[0.06em] text-text-muted hover:text-text-secondary"
            >
              <ChevronDown className={`size-3.5 transition-transform ${kbSectionOpen ? "" : "-rotate-90"}`} />
              <span>知识库</span>
              <span className="text-[10px] text-text-muted">({kbs.length})</span>
            </button>
            {onCreateKb && (
              <button
                type="button"
                onClick={onCreateKb}
                className="inline-flex size-7 items-center justify-center rounded-xl text-text-secondary hover:bg-[#e9ebef]"
                aria-label="new-kb"
                title="新建知识库"
              >
                <Plus className="size-4" />
              </button>
            )}
          </div>
          {kbSectionOpen && (
            <>
              {kbs.length === 0 && !loading && <div className="text-sm text-text-muted px-2 py-2.5">暂无知识库</div>}
              <ul className="space-y-1.5">
                {kbs.map((kb) => (
                  <li key={kb.id}>
                    <button
                      type="button"
                      onClick={() => onSelectKb(kb.id)}
                      className={`w-full rounded-xl px-2.5 py-2.5 text-left transition-colors ${
                        kb.id === selectedKbId ? "bg-[#e7e9ee]" : "hover:bg-[#eceef2]"
                      }`}
                      title={kb.name || "未命名知识库"}
                    >
                      <span className="inline-flex items-center gap-2 w-full">
                        <BookOpen className={`size-4 ${kb.id === selectedKbId ? "text-text-secondary" : "text-text-muted"}`} />
                        <span className="min-w-0 flex-1 truncate text-[13px] text-text-primary">{kb.name || "未命名知识库"}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <footer className="p-3 pt-0 border-t border-[#e7eaef]">
        <Button variant="ghost" block onClick={onOpenSettings} className="justify-start rounded-xl h-10" title="打开设置">
          <Settings2 className="size-4" />
          设置
        </Button>
      </footer>
    </aside>
  );
}
