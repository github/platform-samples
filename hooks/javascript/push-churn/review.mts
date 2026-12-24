export interface ReviewInput {
  repository: number;
  ref: string;
  before: string;
  after: string;
  commits: string[][];
  coverageWarning: boolean;
}

// One vote per commit, even if a path appears in more than one list.
export function repeatedPaths(input: ReviewInput) {
  const counts = new Map<string, number>();
  for (const paths of input.commits) {
    for (const path of new Set(paths)) {
      counts.set(path, (counts.get(path) ?? 0) + 1);
    }
  }

  const repeated = Array.from(counts, ([path, commits]) => ({ path, commits }))
    .filter(item => item.commits > 1)
    .sort((a, b) => b.commits - a.commits || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  return {
    commitsSeen: input.commits.length,
    coverageWarning: input.coverageWarning,
    revisit: repeated.slice(0, 5),
  };
}
