import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from '../state/appState';
import type { Tab, FileNode } from '../types';

function makeTab(path: string, name = path): Tab {
  return {
    id: `tab-${path}`,
    document: {
      id: `doc-${path}`,
      name,
      path,
      content: `# ${name}`,
    },
    scrollPosition: 0,
  };
}

function makeNode(path: string, type: 'file' | 'directory' = 'file'): FileNode {
  return {
    id: `node-${path}`,
    name: path.split('/').pop() || path,
    path,
    type,
    content: type === 'file' ? `# ${path}` : undefined,
  };
}

describe('Bookmarks', () => {
  beforeEach(() => {
    useAppStore.setState({ bookmarks: [] });
  });

  it('adds and removes a bookmark via toggle', () => {
    const { toggleBookmark } = useAppStore.getState();
    expect(toggleBookmark({ name: 'a.md', path: 'a.md', content: '# A' })).toBe(true);
    expect(useAppStore.getState().bookmarks).toHaveLength(1);

    expect(toggleBookmark({ name: 'a.md', path: 'a.md' })).toBe(false);
    expect(useAppStore.getState().bookmarks).toHaveLength(0);
  });

  it('caps bookmarks at 50', () => {
    const { toggleBookmark } = useAppStore.getState();
    for (let i = 0; i < 60; i++) {
      toggleBookmark({ name: `f${i}.md`, path: `f${i}.md` });
    }
    expect(useAppStore.getState().bookmarks).toHaveLength(50);
  });
});

describe('Navigation history', () => {
  beforeEach(() => {
    useAppStore.setState({ tabs: [], activeTabId: null, navStack: [], navIndex: -1 });
  });

  it('records navigation when tabs open', () => {
    useAppStore.getState().openTab(makeTab('a.md'));
    useAppStore.getState().openTab(makeTab('b.md'));

    const { navStack, navIndex } = useAppStore.getState();
    expect(navStack).toEqual(['a.md', 'b.md']);
    expect(navIndex).toBe(1);
  });

  it('goBack opens the previous file without recording', () => {
    const store = useAppStore.getState();
    store.openTab(makeTab('a.md'));
    store.openTab(makeTab('b.md'));

    useAppStore.getState().goBack();
    expect(useAppStore.getState().activeTabId).toBe('tab-a.md');
    // Back/forward must not push new entries
    expect(useAppStore.getState().navIndex).toBe(0);
  });

  it('goForward returns to the newer file', () => {
    const store = useAppStore.getState();
    store.openTab(makeTab('a.md'));
    store.openTab(makeTab('b.md'));
    useAppStore.getState().goBack();
    useAppStore.getState().goForward();

    expect(useAppStore.getState().navIndex).toBe(1);
    expect(useAppStore.getState().activeTabId).toBe('tab-b.md');
  });

  it('does not go past the ends of the stack', () => {
    const store = useAppStore.getState();
    store.openTab(makeTab('a.md'));
    useAppStore.getState().goBack(); // already at start
    useAppStore.getState().goForward(); // nothing forward

    expect(useAppStore.getState().navIndex).toBe(0);
  });

  it('records navigation when switching tabs', () => {
    const store = useAppStore.getState();
    store.openTab(makeTab('a.md'));
    store.openTab(makeTab('b.md'));
    store.setActiveTab('tab-a.md');

    const { navStack } = useAppStore.getState();
    expect(navStack[navStack.length - 1]).toBe('a.md');
  });
});

describe('External change application', () => {
  beforeEach(() => {
    useAppStore.setState({ tabs: [], activeTabId: null });
  });

  it('updates clean tabs on the same path', () => {
    useAppStore.getState().openTab(makeTab('a.md'));
    useAppStore.getState().applyExternalChange('a.md', '# Changed on disk');

    const tab = useAppStore.getState().tabs[0];
    expect(tab.document.content).toBe('# Changed on disk');
    expect(tab.savedContent).toBe('# Changed on disk');
    expect(tab.dirty).toBe(false);
  });

  it('does not clobber dirty tabs', () => {
    useAppStore.getState().openTab(makeTab('a.md'));
    useAppStore.getState().updateTabContent('tab-a.md', '# My local edits');
    useAppStore.getState().applyExternalChange('a.md', '# Changed on disk');

    const tab = useAppStore.getState().tabs[0];
    expect(tab.document.content).toBe('# My local edits');
    expect(tab.dirty).toBe(true);
  });

  it('leaves other paths untouched', () => {
    useAppStore.getState().openTab(makeTab('a.md'));
    useAppStore.getState().openTab(makeTab('b.md'));
    useAppStore.getState().applyExternalChange('a.md', '# Changed');

    const b = useAppStore.getState().tabs.find((t) => t.document.path === 'b.md');
    expect(b!.document.content).toBe('# b.md');
  });
});

describe('File tree mutations', () => {
  it('renames a file node and open tabs', () => {
    const tree = [makeNode('docs/a.md'), makeNode('docs/b.md')];
    useAppStore.setState({ fileTree: tree, tabs: [], activeTabId: null });
    useAppStore.getState().openTab(makeTab('docs/a.md'));

    useAppStore.getState().renameFileInTree('docs/a.md', 'renamed.md', 'docs/renamed.md');

    const state = useAppStore.getState();
    const node = state.fileTree[0];
    expect(node.name).toBe('renamed.md');
    expect(node.path).toBe('docs/renamed.md');
    const tab = state.tabs.find((t) => t.document.path === 'docs/renamed.md');
    expect(tab).toBeDefined();
  });

  it('removes a file node and closes its tabs', () => {
    const tree = [makeNode('docs/a.md'), makeNode('docs/b.md')];
    useAppStore.setState({ fileTree: tree, tabs: [], activeTabId: null });
    useAppStore.getState().openTab(makeTab('docs/a.md'));
    useAppStore.getState().openTab(makeTab('docs/b.md'));

    useAppStore.getState().removeFileFromTree('docs/a.md');

    const state = useAppStore.getState();
    expect(state.fileTree.some((n) => n.path === 'docs/a.md')).toBe(false);
    expect(state.tabs.some((t) => t.document.path === 'docs/a.md')).toBe(false);
    expect(state.tabs.some((t) => t.document.path === 'docs/b.md')).toBe(true);
  });
});
