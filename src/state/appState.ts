import { create } from 'zustand';
import type {
  Tab, FileNode, Theme, RecentFile, SearchResult, WorkspaceState, ViewMode,
  Bookmark, LastWorkspace, ImageAttachment,
} from '../types';
import { loadPersisted, persistState, flushPersist } from '../storage/persistence';
import { findFileByPath } from '../filesystem/fileSystem';
import { releaseFolderImages } from '../filesystem/imageResolver';

/** Maximum number of history entries kept */
const MAX_HISTORY = 30;
/** Max characters of content stored per history entry (~50 KB cap) */
const MAX_HISTORY_CONTENT_CHARS = 50_000;
const MAX_BOOKMARKS = 50;
const MIN_FONT_SCALE = 0.8;
const MAX_FONT_SCALE = 1.6;

interface AppState {
  // Workspace
  workspace: WorkspaceState;
  fileTree: FileNode[];
  setWorkspace: (workspace: WorkspaceState) => void;
  setFileTree: (tree: FileNode[]) => void;
  workspaceName: string;
  setWorkspaceName: (name: string) => void;
  rootHandle: FileSystemDirectoryHandle | null;
  setRootHandle: (handle: FileSystemDirectoryHandle | null) => void;

  imageOverrides: Record<string, string>;
  registerImages: (images: ImageAttachment[]) => void;
  lastWorkspace: LastWorkspace | null;
  setLastWorkspace: (ws: LastWorkspace | null) => void;

  // Tabs
  tabs: Tab[];
  activeTabId: string | null;
  openTab: (tab: Tab) => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  updateScrollPosition: (tabId: string, position: number) => void;
  restoreTabs: (tabs: Tab[], activeTabId: string | null) => void;
  relinkTabs: (files: FileNode[]) => void;
  applyExternalChange: (path: string, content: string) => void;

  // Sidebar
  sidebarExpanded: boolean;
  sidebarWidth: number;
  toggleSidebar: () => void;
  setSidebarWidth: (width: number) => void;
  expandedFolders: Set<string>;
  toggleFolder: (folderId: string) => void;

  // Theme
  theme: Theme;
  setTheme: (theme: Theme) => void;

  // Recent files
  recentFiles: RecentFile[];
  addRecentFile: (file: RecentFile) => void;

  // Bookmarks
  bookmarks: Bookmark[];
  toggleBookmark: (file: { name: string; path: string; content?: string }) => boolean;
  removeBookmark: (path: string) => void;

  // Navigation history (back/forward)
  navStack: string[];
  navIndex: number;
  recordNavigation: (path: string) => void;
  goBack: () => void;
  goForward: () => void;
  openByPath: (path: string, opts?: { record?: boolean }) => boolean;

  // Search
  searchQuery: string;
  searchResults: SearchResult[];
  showSearch: boolean;
  setSearchQuery: (query: string) => void;
  setSearchResults: (results: SearchResult[]) => void;
  setShowSearch: (show: boolean) => void;

  // Quick switcher & command palette
  showQuickSwitcher: boolean;
  setShowQuickSwitcher: (show: boolean) => void;
  showCommandPalette: boolean;
  setShowCommandPalette: (show: boolean) => void;

  // Outline
  showOutline: boolean;
  toggleOutline: () => void;

  // View mode (read / edit / split)
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  toggleViewMode: () => void;

  // Editing
  updateTabContent: (tabId: string, content: string) => void;
  saveActiveTab: () => Promise<boolean>;
  setTabDirty: (tabId: string, dirty: boolean) => void;
  autoSave: boolean;
  setAutoSave: (on: boolean) => void;

  // Zoom (font scale)
  fontScale: number;
  setFontScale: (scale: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;

  // File tree mutations (rename / delete from sidebar)
  renameFileInTree: (oldPath: string, newName: string, newPath: string) => void;
  removeFileFromTree: (path: string) => void;

  // Toast
  toast: string | null;
  showToast: (message: string) => void;

  // Mobile
  showMobileSidebar: boolean;
  setShowMobileSidebar: (show: boolean) => void;
}

/** Suppress nav recording while going back/forward */
let suppressNav = false;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function capContent(content: string | undefined): string | undefined {
  return content && content.length > MAX_HISTORY_CONTENT_CHARS ? undefined : content;
}

/** Strip non-serializable fields (handles) and runtime-only flags from tabs. */
function serializeTab(t: Tab) {
  return {
    id: t.id,
    scrollPosition: t.scrollPosition,
    document: {
      id: t.document.id,
      name: t.document.name,
      path: t.document.path,
      content: capContent(t.document.content) ?? '',
    },
  };
}

export function serializeState(state: Partial<AppState>) {
  return {
    sidebarWidth: state.sidebarWidth,
    sidebarExpanded: state.sidebarExpanded,
    theme: state.theme,
    expandedFolders: state.expandedFolders ? Array.from(state.expandedFolders) : [],
    recentFiles: (state.recentFiles || []).map((f) => ({
      ...f,
      content: capContent(f.content),
    })),
    bookmarks: (state.bookmarks || []).map((b) => ({
      ...b,
      content: capContent(b.content),
    })),
    tabs: (state.tabs || []).map(serializeTab),
    activeTabId: state.activeTabId,
    viewMode: state.viewMode,
    autoSave: state.autoSave,
    fontScale: state.fontScale,
    lastWorkspace: state.lastWorkspace,
  };
}

/** Hydrate persisted state into the store once the storage backend resolves. */
async function hydrateState() {
  const saved = await loadPersisted();
  if (!saved) return;
  useAppStore.setState((s) => ({
    sidebarWidth: saved.sidebarWidth ?? s.sidebarWidth,
    sidebarExpanded: saved.sidebarExpanded ?? s.sidebarExpanded,
    theme: saved.theme ?? s.theme,
    expandedFolders: new Set(saved.expandedFolders || []),
    recentFiles: (saved.recentFiles as RecentFile[] | undefined) || s.recentFiles,
    bookmarks: (saved.bookmarks as Bookmark[] | undefined) || s.bookmarks,
    tabs: (saved.tabs as Tab[] | undefined)?.length
      ? (saved.tabs as Tab[]).map((t) => ({
          ...t,
          dirty: false,
          savedContent: t.document.content,
        }))
      : s.tabs,
    activeTabId: (saved.activeTabId as string | undefined) ?? s.activeTabId,
    viewMode: (saved.viewMode as ViewMode | undefined) ?? s.viewMode,
    autoSave: saved.autoSave ?? s.autoSave,
    fontScale: saved.fontScale ?? s.fontScale,
    lastWorkspace: (saved.lastWorkspace as LastWorkspace | undefined) ?? s.lastWorkspace,
  }));
}

/** Resolves once persisted state has been loaded into the store. */
export const hydrationComplete: Promise<void> = hydrateState()
  .then(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('mb:hydrated'));
    }
  })
  .catch(() => undefined);

// Best-effort flush when the window/app closes
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    void flushPersist();
  });
}

function tabFromNode(node: FileNode): Tab {
  return {
    id: node.id,
    document: {
      id: node.id,
      name: node.name,
      path: node.path,
      content: node.content || '',
      handle: node.handle as never,
    },
    scrollPosition: 0,
  };
}

export const useAppStore = create<AppState>((set, get) => ({
  // Workspace
  workspace: 'empty',
  fileTree: [],
  workspaceName: '',
  lastWorkspace: null,
  setWorkspace: (workspace) => set({ workspace }),
  setFileTree: (tree) => set({ fileTree: tree }),
  setWorkspaceName: (name) => set({ workspaceName: name }),
  rootHandle: null,
  setRootHandle: (handle) => {
    const previous = get().rootHandle;
    if (previous && previous !== handle) releaseFolderImages(previous);
    set({ rootHandle: handle });
  },
  imageOverrides: {},
  registerImages: (images) => {
    if (images.length === 0) return;

    const created = images.map(({ file, names }) => ({
      names: (names && names.length > 0 ? names : [file.name]).map((name) =>
        name.toLowerCase()
      ),
      url: URL.createObjectURL(file),
    }));

    const next = { ...get().imageOverrides };
    const replaced = new Set<string>();

    for (const { names, url } of created) {
      for (const name of names) {
        const previous = next[name];
        if (previous && previous !== url) replaced.add(previous);
        next[name] = url;
      }
    }

    set({ imageOverrides: next });

    const kept = new Set(Object.values(next));
    for (const url of replaced) {
      if (!kept.has(url)) URL.revokeObjectURL(url);
    }
  },
  setLastWorkspace: (ws) => {
    set({ lastWorkspace: ws });
    void persistState(serializeState(get()));
  },

  // Tabs
  tabs: [],
  activeTabId: null,
  openTab: (tab) => {
    const state = get();
    // Dedupe by path first (same file opened from tree/search/history), then by id
    const existingTab =
      state.tabs.find((t) => t.document.path === tab.document.path) ||
      state.tabs.find((t) => t.document.id === tab.document.id);
    if (existingTab) {
      // Refresh content and re-point the id so the tab stays in sync
      set({
        tabs: state.tabs.map((t) =>
          t.id === existingTab.id
            ? {
                ...t,
                id: tab.id,
                document: { ...t.document, content: tab.document.content },
                dirty: false,
                savedContent: tab.document.content,
              }
            : t
        ),
        activeTabId: tab.id,
      });
    } else {
      const tabWithSaveState: Tab = {
        ...tab,
        dirty: false,
        savedContent: tab.document.content,
      };
      set({
        tabs: [...state.tabs, tabWithSaveState],
        activeTabId: tabWithSaveState.id,
      });
    }
    if (!suppressNav) get().recordNavigation(tab.document.path);
  },
  closeTab: (tabId) => {
    const state = get();
    const newTabs = state.tabs.filter((t) => t.id !== tabId);
    let newActiveId = state.activeTabId;

    if (state.activeTabId === tabId) {
      const closedIndex = state.tabs.findIndex((t) => t.id === tabId);
      if (newTabs.length > 0) {
        newActiveId = newTabs[Math.min(closedIndex, newTabs.length - 1)].id;
      } else {
        newActiveId = null;
      }
    }

    set({
      tabs: newTabs,
      activeTabId: newActiveId,
    });
    void persistState(serializeState(get()));
  },
  setActiveTab: (tabId) => {
    set({ activeTabId: tabId });
    if (!suppressNav) {
      const tab = get().tabs.find((t) => t.id === tabId);
      if (tab) get().recordNavigation(tab.document.path);
    }
  },
  updateScrollPosition: (tabId, position) => {
    const state = get();
    set({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, scrollPosition: position } : t
      ),
    });
  },
  restoreTabs: (tabs, activeTabId) => {
    const restored = tabs.map((t) => ({
      ...t,
      dirty: false,
      savedContent: t.document.content,
    }));
    set({
      tabs: restored,
      activeTabId:
        restored.find((t) => t.id === activeTabId)?.id ?? restored[0]?.id ?? null,
    });
    void persistState(serializeState(get()));
  },
  relinkTabs: (files) => {
    set({
      tabs: get().tabs.map((t) => {
        const node = findFileByPath(files, t.document.path);
        if (!node || node.type !== 'file') return t;
        const content = t.dirty ? t.document.content : node.content ?? t.document.content;
        return {
          ...t,
          document: {
            ...t.document,
            content,
            handle: (node.handle as never) ?? t.document.handle,
          },
          savedContent: t.dirty ? t.savedContent : content,
        };
      }),
    });
  },
  applyExternalChange: (path, content) => {
    set({
      tabs: get().tabs.map((t) =>
        t.document.path === path && !t.dirty
          ? { ...t, document: { ...t.document, content }, savedContent: content }
          : t
      ),
    });
  },

  // Sidebar
  sidebarExpanded: true,
  sidebarWidth: 280,
  toggleSidebar: () => {
    const newExpanded = !get().sidebarExpanded;
    set({ sidebarExpanded: newExpanded });
    void persistState(serializeState(get()));
  },
  setSidebarWidth: (width) => {
    set({ sidebarWidth: Math.max(200, Math.min(500, width)) });
    void persistState(serializeState(get()));
  },
  expandedFolders: new Set<string>(),
  toggleFolder: (folderId) => {
    const state = get();
    const newExpanded = new Set(state.expandedFolders);
    if (newExpanded.has(folderId)) {
      newExpanded.delete(folderId);
    } else {
      newExpanded.add(folderId);
    }
    set({ expandedFolders: newExpanded });
    void persistState(serializeState(get()));
  },

  // Theme
  theme: { mode: 'system' },
  setTheme: (theme) => {
    set({ theme });
    void persistState(serializeState(get()));
  },

  // Recent files (view history)
  recentFiles: [],
  addRecentFile: (file) => {
    const state = get();
    const filtered = state.recentFiles.filter((f) => f.path !== file.path);
    const newRecent = [file, ...filtered].slice(0, MAX_HISTORY);
    set({ recentFiles: newRecent });
    void persistState(serializeState(get()));
  },

  // Bookmarks
  bookmarks: [],
  toggleBookmark: (file) => {
    const state = get();
    const exists = state.bookmarks.some((b) => b.path === file.path);
    if (exists) {
      set({ bookmarks: state.bookmarks.filter((b) => b.path !== file.path) });
    } else {
      set({
        bookmarks: [
          { name: file.name, path: file.path, addedAt: Date.now(), content: file.content },
          ...state.bookmarks,
        ].slice(0, MAX_BOOKMARKS),
      });
    }
    void persistState(serializeState(get()));
    return !exists;
  },
  removeBookmark: (path) => {
    set({ bookmarks: get().bookmarks.filter((b) => b.path !== path) });
    void persistState(serializeState(get()));
  },

  // Navigation history
  navStack: [],
  navIndex: -1,
  recordNavigation: (path) => {
    const state = get();
    if (state.navStack[state.navIndex] === path) return;
    const stack = [...state.navStack.slice(0, state.navIndex + 1), path].slice(-100);
    set({ navStack: stack, navIndex: stack.length - 1 });
  },
  goBack: () => {
    const { navIndex, navStack } = get();
    if (navIndex <= 0) return;
    const target = navStack[navIndex - 1];
    set({ navIndex: navIndex - 1 });
    suppressNav = true;
    try {
      get().openByPath(target, { record: false });
    } finally {
      suppressNav = false;
    }
  },
  goForward: () => {
    const { navIndex, navStack } = get();
    if (navIndex >= navStack.length - 1) return;
    const target = navStack[navIndex + 1];
    set({ navIndex: navIndex + 1 });
    suppressNav = true;
    try {
      get().openByPath(target, { record: false });
    } finally {
      suppressNav = false;
    }
  },
  openByPath: (path) => {
    const state = get();
    const existing = state.tabs.find((t) => t.document.path === path);
    if (existing) {
      get().setActiveTab(existing.id);
      return true;
    }
    const node = findFileByPath(state.fileTree, path);
    if (node && node.type === 'file') {
      get().openTab(tabFromNode(node));
      get().addRecentFile({
        name: node.name,
        path: node.path,
        lastOpened: Date.now(),
        content: node.content,
      });
      return true;
    }
    const snapshot =
      state.recentFiles.find((f) => f.path === path && f.content) ||
      state.bookmarks.find((b) => b.path === path && b.content);
    if (snapshot) {
      const id = `snapshot-${path}`;
      get().openTab({
        id,
        document: { id, name: snapshot.name, path: snapshot.path, content: snapshot.content || '' },
        scrollPosition: 0,
      });
      return true;
    }
    return false;
  },

  // Search
  searchQuery: '',
  searchResults: [],
  showSearch: false,
  setSearchQuery: (query) => set({ searchQuery: query }),
  setSearchResults: (results) => set({ searchResults: results }),
  setShowSearch: (show) => set({ showSearch: show }),

  // Quick switcher & command palette
  showQuickSwitcher: false,
  setShowQuickSwitcher: (show) => set({ showQuickSwitcher: show }),
  showCommandPalette: false,
  setShowCommandPalette: (show) => set({ showCommandPalette: show }),

  // Outline
  showOutline: false,
  toggleOutline: () => set({ showOutline: !get().showOutline }),

  // View mode
  viewMode: 'read',
  setViewMode: (mode) => set({ viewMode: mode }),
  toggleViewMode: () =>
    set((state) => ({ viewMode: state.viewMode === 'read' ? 'edit' : 'read' })),

  // Editing
  updateTabContent: (tabId, content) => {
    const state = get();
    set({
      tabs: state.tabs.map((t) => {
        if (t.id !== tabId) return t;
        const saved = t.savedContent ?? t.document.content;
        return {
          ...t,
          document: { ...t.document, content },
          dirty: content !== saved,
        };
      }),
    });
  },
  setTabDirty: (tabId, dirty) => {
    const state = get();
    set({
      tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, dirty } : t)),
    });
  },
  saveActiveTab: async () => {
    const state = get();
    const tab = state.tabs.find((t) => t.id === state.activeTabId);
    if (!tab || !tab.dirty) return false;
    const ok = await saveTabDocument(tab);
    if (ok) {
      set({
        tabs: state.tabs.map((t) =>
          t.id === tab.id
            ? { ...t, dirty: false, savedContent: t.document.content }
            : t
        ),
      });
    }
    return ok;
  },
  autoSave: false,
  setAutoSave: (on) => {
    set({ autoSave: on });
    void persistState(serializeState(get()));
  },

  // Zoom
  fontScale: 1,
  setFontScale: (scale) => {
    const clamped = Math.max(MIN_FONT_SCALE, Math.min(MAX_FONT_SCALE, scale));
    set({ fontScale: Math.round(clamped * 10) / 10 });
    void persistState(serializeState(get()));
  },
  zoomIn: () => get().setFontScale(get().fontScale + 0.1),
  zoomOut: () => get().setFontScale(get().fontScale - 0.1),
  resetZoom: () => get().setFontScale(1),

  // File tree mutations
  renameFileInTree: (oldPath, newName, newPath) => {
    const map = (nodes: FileNode[]): FileNode[] =>
      nodes.map((n) => {
        if (n.path === oldPath) return { ...n, name: newName, path: newPath };
        if (n.children) return { ...n, children: map(n.children) };
        return n;
      });
    set((s) => ({
      fileTree: map(s.fileTree),
      tabs: s.tabs.map((t) =>
        t.document.path === oldPath
          ? { ...t, document: { ...t.document, name: newName, path: newPath } }
          : t
      ),
    }));
  },
  removeFileFromTree: (path) => {
    const filter = (nodes: FileNode[]): FileNode[] =>
      nodes
        .filter((n) => n.path !== path)
        .map((n) => (n.children ? { ...n, children: filter(n.children) } : n));
    const ids = get()
      .tabs.filter((t) => t.document.path === path)
      .map((t) => t.id);
    set({ fileTree: filter(get().fileTree) });
    for (const id of ids) get().closeTab(id);
  },

  // Toast
  toast: null,
  showToast: (message) => {
    set({ toast: message });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => set({ toast: null }), 3000);
  },

  // Mobile
  showMobileSidebar: false,
  setShowMobileSidebar: (show) => set({ showMobileSidebar: show }),
}));

/**
 * Save a tab's document back to disk via its File System Access handle.
 * Falls back to download for files opened without a handle.
 */
export async function saveTabDocument(tab: Tab): Promise<boolean> {
  const handle = tab.document.handle as any;
  const content = tab.document.content;

  if (handle && typeof handle.createWritable === 'function') {
    try {
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return true;
    } catch (error) {
      // Permission may have been revoked; fall through to download fallback
      console.warn('Direct save failed, falling back to download:', error);
    }
  }

  // No usable handle: offer the file as a download so work is never lost
  const blob = new Blob([content], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = tab.document.name;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

// Dev-only: expose the store for debugging and E2E testing
if (import.meta.env.DEV) {
  (window as any).__markdownBrowserStore = useAppStore;
}
