# Changelog

All notable changes to Markdown Browser are recorded here, newest first. Entries are grouped by the date of the commit that introduced them.

## 2026-12-06 — inline html, video and self-contained html export (99b8563, 25ae677)

### Added

- Local image support: relative and absolute image paths in a Markdown document now render from the opened folder in the browser and from disk in the desktop app, with a clear fallback card when the image cannot be reached.
- Images no longer require an open folder: the fallback card can pick an image file directly, and dropped image files are registered by file name so matching `![](...)` references render without a workspace.
- Open File accepts Markdown and image files in a single selection and binds each image to its references by file name, so a document shows its pictures without opening a folder.
- Inline HTML in Markdown is now parsed and sanitized, so `<p align="center"><img src="docs/logo.webp" width="300"></p>` renders through the image component instead of showing as literal text; image `width`/`height` and paragraph `align` are honoured and a raw `video` tag renders the player.
- Dropped the script/iframe/object/embed regex preprocessing from the renderer; `rehype-sanitize` already removes those nodes, and the inline HTML tests cover it.
- Video support: `![clip](demo.mp4)` (or any `.webm`, `.mov`, `.ogv`, `.mkv`, `.m4v`) renders as an inline player with controls, using the same folder, desktop-path, drag-drop and pick-file resolution as images.

### Fixed

- Export as HTML now inlines local media: `blob:` and desktop asset URLs on `img`, `video`, `source` and `video poster` are fetched and rewritten as data URLs, so the saved file shows images and plays videos instead of showing broken sources.

### Changed

- In the desktop app, Open File now uses the native single-file dialog and keeps the document's absolute path, so relative images resolve through the asset protocol without opening a folder or picking each image. Browser opening paths are unchanged.
- Every image attachment path (folder lookup aside) now funnels through one store action, `registerMedia`, which creates blob URLs outside the state updater and revokes a replaced URL when no other reference still uses it.
- Folder-scoped image blob URLs are now released with the folder: switching or closing the workspace directory revokes every URL cached for the previous handle instead of holding them for the whole session.

- Added this changelog and exempted `changelog.md` (alongside `README.md`) from the Markdown ignore rule so it can be committed.

## 2026-09-20 — added bunch of cool features (04b9085)

### Added

- CodeMirror 6 Markdown editor with line numbers, a formatting toolbar, `Ctrl/Cmd+B` / `I` / `E` wrapping and heading shortcuts, plus reading, editing and split view modes.
- Command palette (`Ctrl/Cmd+K`) exposing file, view, zoom, theme, bookmark, export and print actions.
- Fuzzy quick switcher (`Ctrl/Cmd+P`) across workspace files and view history.
- Mermaid diagram rendering for `mermaid` fenced blocks, lazily loaded with a raw-source fallback.
- Drag and drop of `.md` / `.markdown` files: native drag-drop events through the Tauri fs plugin on desktop, HTML5 plus File System Access handles in the browser.
- Export the rendered document as standalone HTML, and print / save as PDF.
- Bookmarks with content snapshots, and a view history that stays openable after the workspace is closed.
- Auto-save toggle, font zoom (`Ctrl/Cmd+=`, `-`, `0`) and a word count / reading time indicator.
- Desktop integrations: native folder dialog, startup restore of the last folder, `.md` file association and single-instance forwarding to the running window.
- Rename and delete from the file tree, and a file watcher that reloads tabs when the underlying file changes on disk.
- Fuzzy matching and dropped-file path helpers, with tests for both.
- New application icons for all platforms and the `scripts/make-icon.ps1` generator.

### Changed

- Tauri capabilities extended for the fs, dialog and single-instance plugins.
- README updated.

## 2026-09-12 — added ability to edit files and view history of prev files (b98453f)

### Added

- Editing support for open Markdown files with unsaved-change tracking, a dirty indicator in tabs and the status bar, and `Ctrl/Cmd+S` to save.
- View history of previously opened files.
- Durable state persistence through `tauri-plugin-store` on desktop and `localStorage` in the browser, restoring tabs, theme, zoom, sidebar and workspace on relaunch.
- Navigation history with back/forward buttons and `Alt+Left` / `Alt+Right`.
- History dropdown in the top bar.
- Tests for history and editing behaviour.

### Changed

- README and Tauri configuration adjusted for the persistence plugin.

## 2026-08-31 — updated readme (9e20664)

### Changed

- README corrections.

## 2026-08-31 — md file viewer created (5ddbb2c)

### Added

- Initial release: a React 19 + Vite + TypeScript Markdown reader with a ChatGPT-style renderer (react-markdown, remark-gfm, remark-math, rehype-katex), Shiki code highlighting, a sidebar file tree, tabs, search, light / dark / system themes and keyboard shortcuts.
- File System Access API integration with an `<input type="file">` fallback for browsers without it.
- Tauri 2 desktop shell with generated icons and `.md` / `.markdown` file association.
- Example documents in `examples/`, and a Vitest suite covering paths, the file tree, search and tabs.
