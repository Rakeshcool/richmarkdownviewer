import { getFileName, isMarkdownFile } from '../filesystem/pathUtils';

/** A markdown document assembled from a dropped file */
export interface DroppedDoc {
  name: string;
  path: string;
  content: string;
  handle?: unknown;
}

/**
 * Filter dropped entries (bare names or full paths, any OS separators)
 * down to markdown files we can open.
 */
export function filterMarkdownPaths(paths: string[]): string[] {
  return paths.filter((p) => isMarkdownFile(getFileName(p)));
}

/** Filter browser File objects down to markdown files. */
export function filterMarkdownFiles<T extends { name: string }>(files: T[]): T[] {
  return files.filter((f) => isMarkdownFile(f.name));
}
