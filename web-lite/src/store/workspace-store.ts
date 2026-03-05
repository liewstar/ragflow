const SELECTED_KB_KEY = "lite-selected-kb-id";
const SELECTED_DIALOG_KEY = "lite-selected-dialog-id";
const SIDEBAR_COLLAPSED_KEY = "lite-sidebar-collapsed";
const SIDEBAR_DIALOG_SECTION_OPEN_KEY = "lite-sidebar-dialog-section-open";
const SIDEBAR_KB_SECTION_OPEN_KEY = "lite-sidebar-kb-section-open";

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage failures in private/incognito modes
  }
}

export function getStoredKbId(): string {
  return read(SELECTED_KB_KEY);
}

export function setStoredKbId(kbId: string): void {
  write(SELECTED_KB_KEY, kbId);
}

export function getStoredDialogId(): string {
  return read(SELECTED_DIALOG_KEY);
}

export function setStoredDialogId(dialogId: string): void {
  write(SELECTED_DIALOG_KEY, dialogId);
}

export function getStoredSidebarCollapsed(): boolean {
  return read(SIDEBAR_COLLAPSED_KEY) === "1";
}

export function setStoredSidebarCollapsed(collapsed: boolean): void {
  write(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
}

function readBoolean(key: string, fallback: boolean): boolean {
  const value = read(key);
  if (!value) {
    return fallback;
  }
  return value === "1";
}

export function getStoredSidebarDialogSectionOpen(): boolean {
  return readBoolean(SIDEBAR_DIALOG_SECTION_OPEN_KEY, true);
}

export function setStoredSidebarDialogSectionOpen(open: boolean): void {
  write(SIDEBAR_DIALOG_SECTION_OPEN_KEY, open ? "1" : "0");
}

export function getStoredSidebarKbSectionOpen(): boolean {
  return readBoolean(SIDEBAR_KB_SECTION_OPEN_KEY, true);
}

export function setStoredSidebarKbSectionOpen(open: boolean): void {
  write(SIDEBAR_KB_SECTION_OPEN_KEY, open ? "1" : "0");
}
