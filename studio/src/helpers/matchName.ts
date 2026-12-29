export interface NameMatch {
  indices: number[];
  score: number;
}

export function matchName(query: string, name: string): NameMatch | null {
  const needle = query.toLowerCase().replace(/\s+/g, '');
  const haystack = name.toLowerCase();
  const indices: number[] = [];

  let from = 0;
  for (const char of needle) {
    const index = haystack.indexOf(char, from);
    if (index === -1) return null;
    indices.push(index);
    from = index + 1;
  }

  const gaps = indices.reduce((sum, index, i) => sum + (i === 0 ? index : index - indices[i - 1] - 1), 0);
  return { indices, score: gaps };
}

export function rankByName<T extends { name: string }>(query: string, items: readonly T[]) {
  return items
    .map((item) => ({ item, match: matchName(query, item.name) }))
    .filter((result): result is { item: T; match: NameMatch } => result.match !== null)
    .sort((a, b) => a.match.score - b.match.score);
}
