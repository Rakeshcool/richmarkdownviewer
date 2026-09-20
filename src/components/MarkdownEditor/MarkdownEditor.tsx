import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import type { KeyBinding } from '@codemirror/view';
import { useAppStore } from '../../state/appState';

/**
 * Full-content Markdown editor for the active tab.
 * Uses CodeMirror 6 (lazily loaded) with line numbers, a formatting toolbar,
 * Ctrl+B/I shortcuts and an optional autosave. Falls back to nothing until
 * CodeMirror initializes (brief blank frame on first open).
 */
export const MarkdownEditor = memo(function MarkdownEditor({
  tabId,
  content,
  name,
}: {
  tabId: string;
  content: string;
  name: string;
}) {
  const updateTabContent = useAppStore((s) => s.updateTabContent);
  const autoSave = useAppStore((s) => s.autoSave);
  const isDirty = useAppStore((s) => s.tabs.find((t) => t.id === tabId)?.dirty ?? false);

  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const contentRef = useRef(content);
  const [ready, setReady] = useState(false);
  contentRef.current = content;

  // ---- CodeMirror setup (lazy import keeps the main bundle small) ----
  useEffect(() => {
    let view: EditorView | null = null;
    let cancelled = false;

    (async () => {
      const [{ EditorView: EV, basicSetup }, { keymap, lineNumbers }, { Prec }, { markdown }, { languages }] =
        await Promise.all([
          import('codemirror'),
          import('@codemirror/view'),
          import('@codemirror/state'),
          import('@codemirror/lang-markdown'),
          import('@codemirror/language-data'),
        ]);
      if (cancelled || !containerRef.current) return;

      const wrapWith = (before: string, after: string) => (view: EditorView | null) => {
        if (!view) return true;
        const { state } = view;
        for (const range of state.selection.ranges) {
          const selected = state.sliceDoc(range.from, range.to);
          const insert = `${before}${selected}${after}`;
          view.dispatch({
            changes: { from: range.from, to: range.to, insert },
            selection: { anchor: range.from + before.length, head: range.from + before.length + selected.length },
          });
        }
        return true;
      };

      const prefixLine = (prefix: string) => (view: EditorView | null) => {
        if (!view) return true;
        const { state } = view;
        const changes = state.selection.ranges.map((range) => {
          const line = state.doc.lineAt(range.from);
          return { from: line.from, to: line.from, insert: prefix };
        });
        view.dispatch({ changes });
        return true;
      };

      const bindings: KeyBinding[] = [
        { key: 'Mod-b', run: wrapWith('**', '**') },
        { key: 'Mod-i', run: wrapWith('*', '*') },
        { key: 'Mod-e', run: wrapWith('`', '`') },
        { key: 'Mod-Shift-1', run: prefixLine('# ') },
        { key: 'Mod-Shift-2', run: prefixLine('## ') },
        { key: 'Mod-Shift-3', run: prefixLine('### ') },
      ];

      const theme = EV.theme({
        '&': { backgroundColor: 'transparent', color: 'var(--text)', height: '100%' },
        '.cm-scroller': {
          fontFamily: 'var(--font-mono)',
          lineHeight: '1.7',
          overflow: 'auto',
        },
        '.cm-content': { caretColor: 'var(--text)', fontSize: '14px' },
        '.cm-gutters': {
          backgroundColor: 'transparent',
          color: 'var(--text-muted)',
          border: 'none',
        },
        '.cm-activeLine': { backgroundColor: 'var(--surface-hover)' },
        '.cm-activeLineGutter': { backgroundColor: 'var(--surface-hover)' },
        '&.cm-focused': { outline: 'none' },
      });

      view = new EV({
        doc: contentRef.current,
        extensions: [
          basicSetup,
          lineNumbers(),
          markdown({ codeLanguages: languages }),
          EV.lineWrapping,
          theme,
          Prec.highest(keymap.of(bindings)),
          EV.updateListener.of((update) => {
            if (update.docChanged) {
              updateTabContent(tabId, update.state.doc.toString());
            }
          }),
        ],
        parent: containerRef.current,
      });
      viewRef.current = view;
      setReady(true);
      view.focus();
    })();

    return () => {
      cancelled = true;
      view?.destroy();
      viewRef.current = null;
    };
  }, [tabId, updateTabContent]);

  // Sync external content changes (auto-reload, file switch, revert) into CM
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !ready) return;
    const current = view.state.doc.toString();
    if (current !== content) {
      view.dispatch({ changes: { from: 0, to: current.length, insert: content } });
    }
  }, [content, ready]);

  // Autosave (debounced)
  useEffect(() => {
    if (!autoSave || !isDirty) return;
    const timer = setTimeout(() => {
      void useAppStore.getState().saveActiveTab();
    }, 800);
    return () => clearTimeout(timer);
  }, [autoSave, isDirty, content]);

  // ---- Toolbar actions ----
  const withView = useCallback((fn: (view: EditorView) => void) => {
    if (viewRef.current) {
      fn(viewRef.current);
      viewRef.current.focus();
    }
  }, []);

  const wrap = useCallback(
    (before: string, after: string) =>
      withView((view) => {
        const { state } = view;
        for (const range of state.selection.ranges) {
          const selected = state.sliceDoc(range.from, range.to);
          view.dispatch({
            changes: { from: range.from, to: range.to, insert: `${before}${selected}${after}` },
            selection: { anchor: range.from + before.length, head: range.from + before.length + selected.length },
          });
        }
      }),
    [withView]
  );

  const prefix = useCallback(
    (p: string) =>
      withView((view) => {
        const { state } = view;
        const changes = state.selection.ranges.map((range) => {
          const line = state.doc.lineAt(range.from);
          return { from: line.from, to: line.from, insert: p };
        });
        view.dispatch({ changes });
      }),
    [withView]
  );

  const insertLink = useCallback(
    () =>
      withView((view) => {
        const { state } = view;
        const range = state.selection.main;
        const selected = state.sliceDoc(range.from, range.to) || 'link text';
        view.dispatch({
          changes: { from: range.from, to: range.to, insert: `[${selected}](path/to/file.md)` },
          selection: { anchor: range.from + selected.length + 3, head: range.from + selected.length + 19 },
        });
      }),
    [withView]
  );

  const toolbarButtons: Array<{ label: string; title: string; style?: React.CSSProperties; action: () => void }> = [
    { label: 'B', title: 'Bold (Ctrl+B)', style: { fontWeight: 700 }, action: () => wrap('**', '**') },
    { label: 'I', title: 'Italic (Ctrl+I)', style: { fontStyle: 'italic' }, action: () => wrap('*', '*') },
    { label: 'H1', title: 'Heading 1', action: () => prefix('# ') },
    { label: 'H2', title: 'Heading 2', action: () => prefix('## ') },
    { label: 'H3', title: 'Heading 3', action: () => prefix('### ') },
    { label: '“”', title: 'Quote', action: () => prefix('> ') },
    { label: '•', title: 'Bullet list', action: () => prefix('- ') },
    { label: '1.', title: 'Numbered list', action: () => prefix('1. ') },
    { label: '</>', title: 'Inline code (Ctrl+E)', action: () => wrap('`', '`') },
    { label: '🔗', title: 'Insert link', action: insertLink },
  ];

  return (
    <div className="markdown-editor">
      <div className="editor-toolbar" role="toolbar" aria-label="Formatting">
        {toolbarButtons.map((btn) => (
          <button
            key={btn.label}
            type="button"
            className="toolbar-button"
            title={btn.title}
            style={btn.style}
            onMouseDown={(e) => e.preventDefault()}
            onClick={btn.action}
          >
            {btn.label}
          </button>
        ))}
        {autoSave && (
          <span className="editor-autosave-hint" title="Changes save automatically">
            auto-save on
          </span>
        )}
      </div>
      <div ref={containerRef} className="editor-container" aria-label={`Editing ${name}`} />
    </div>
  );
});
