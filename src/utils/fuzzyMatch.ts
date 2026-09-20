/**
 * Lightweight fuzzy matcher: returns a score for how well `query` matches
 * `text` as a case-insensitive subsequence, or null when it doesn't match.
 * Higher is better. Bonuses for consecutive runs, word starts and prefix hits.
 */
export function fuzzyMatch(query: string, text: string): number | null {
  if (!query) return 0;

  const q = query.toLowerCase();
  const t = text.toLowerCase();

  // Fast path: direct substring match scores very high
  const substringIndex = t.indexOf(q);
  if (substringIndex !== -1) {
    let score = 100 + q.length * 4 - substringIndex;
    if (substringIndex === 0) score += 30; // prefix match
    return score;
  }

  let score = 0;
  let ti = 0;
  let streak = 0;

  for (let qi = 0; qi < q.length; qi++) {
    const ch = q[qi];
    const found = t.indexOf(ch, ti);
    if (found === -1) return null;
    if (found === ti && qi > 0) {
      streak++;
      score += 6 + streak * 2; // consecutive run bonus
    } else {
      streak = 0;
    }
    // Word-start bonus (previous char is a separator or start)
    if (found === 0 || /[\s\-_/\\.\d]/.test(t[found - 1])) {
      score += 8;
    }
    score -= Math.min(found - ti, 8); // small penalty for gaps
    ti = found + 1;
  }

  return score;
}

/** Filter and rank items by fuzzy match against getText(item). Best first. */
export function fuzzyFilter<T>(
  query: string,
  items: T[],
  getText: (item: T) => string,
  limit = 20
): T[] {
  const trimmed = query.trim();
  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const score = fuzzyMatch(trimmed, getText(item));
    if (score !== null) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}
