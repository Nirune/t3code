import {
  repositoryFilePath,
  turnChanges,
  turnHasChanges,
} from "@t3tools/client-runtime/state/thread-repositories";
import type { ThreadCheckpointSummary } from "@t3tools/client-runtime/state/thread-checkpoints";

export const TURN_CHANGES_DOT_COUNT = 5;

/** Largest-remainder split of `dots` between additions and deletions; a side with lines keeps at least one dot. */
export function diffDots(additions: number, deletions: number, dots = TURN_CHANGES_DOT_COUNT) {
  const total = additions + deletions;
  if (total <= 0) return { added: 0, removed: 0 };
  let added = Math.round((additions / total) * dots);
  if (additions > 0 && added === 0) added = 1;
  if (deletions > 0 && added === dots) added = dots - 1;
  return { added, removed: dots - added };
}

export interface TurnChangesFile {
  readonly path: string;
  readonly additions: number;
  readonly deletions: number;
}

export interface TurnChangesSummary {
  readonly fileCount: number;
  readonly additions: number;
  readonly deletions: number;
  /** A prefix of the changed files when the server recorded more than it lists. */
  readonly files: ReadonlyArray<TurnChangesFile>;
}

export function summarizeTurnChanges(
  checkpoint: ThreadCheckpointSummary,
): TurnChangesSummary | null {
  if (!turnHasChanges(checkpoint)) return null;
  const { rootFiles, repositories, totals } = turnChanges(checkpoint);
  if (totals.count === 0) return null;
  return {
    fileCount: totals.count,
    additions: totals.additions,
    deletions: totals.deletions,
    files: [
      ...rootFiles,
      ...repositories.flatMap((repository) =>
        repository.files.map((file) => ({
          ...file,
          path: repositoryFilePath(repository.relativePath ?? "", file.path),
        })),
      ),
    ],
  };
}
