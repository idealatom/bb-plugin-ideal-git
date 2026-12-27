import { defineRpcContract } from "@get-bb/plugin-sdk";
import { experimental_useRpcKeyedQuery, experimental_useRpcQuery } from "@get-bb/plugin-sdk/app";
import { z } from "zod";

export const shaPattern = /^[0-9a-f]{7,40}$/i;
const commit = z.object({ sha: z.string(), shortSha: z.string() });
export type Commit = z.infer<typeof commit>;
const file = z.object({
  path: z.string(),
  revision: z.string(),
  binary: z.boolean(),
  additions: z.number(),
  deletions: z.number(),
});
export type FileEntry = z.infer<typeof file>;
const patch = z.object({ path: z.string(), patch: z.string(), truncated: z.boolean() });
const unavailable = z.union([
  z.object({ outcome: z.literal("not_applicable"), message: z.string() }),
  z.object({ outcome: z.literal("unavailable"), failure: z.object({ message: z.string() }) }),
]);
const keyed = z.object({ keys: z.array(z.string()) });
export const git = defineRpcContract({
  status: {
    input: keyed,
    output: z.record(
      z.string(),
      z.object({
        outcome: z.string(),
        workspace: z
          .object({
            mergeBase: z.object({ commits: z.array(commit) }).nullable(),
          })
          .optional(),
      }),
    ),
  },
  files: {
    input: z.object({
      environmentId: z.string(),
      target: z.object({ type: z.literal("commit"), sha: z.string() }),
      ignoreWhitespace: z.boolean(),
    }),
    output: z.union([
      z.object({
        outcome: z.literal("available"),
        files: z.array(file),
        initialPatches: z.array(patch),
        shortstat: z.string(),
        truncated: z.boolean(),
      }),
      unavailable,
    ]),
  },
  patches: {
    input: keyed,
    output: z.record(
      z.string(),
      z.union([z.object({ outcome: z.literal("available"), patch }), unavailable]),
    ),
  },
});

export function useCommits(environmentId: string | undefined) {
  const { data } = experimental_useRpcKeyedQuery({
    pluginId: "bb--git",
    contract: git,
    method: "status",
    keys: environmentId ? [environmentId] : [],
  });
  return environmentId ? data?.[environmentId]?.workspace?.mergeBase?.commits : undefined;
}

export function useFiles(environmentId: string, sha: string, enabled = true) {
  return experimental_useRpcQuery({
    pluginId: "bb--git",
    contract: git,
    method: "files",
    enabled,
    input: { environmentId, target: { type: "commit", sha }, ignoreWhitespace: false },
  });
}

// bb--git's files.shortstat covers the whole commit, including paths
// beyond the RPC file list limit. Binary-only commits have no line counts.
export function lineCounts(shortstat: string) {
  if (!shortstat) return { added: 0, removed: 0 };
  const result =
    /^\d+ files? changed(?:, (\d+) insertions?\(\+\))?(?:, (\d+) deletions?\(-\))?$/.exec(
      shortstat.trim(),
    );
  if (!result) return null;
  return { added: Number(result[1] ?? 0), removed: Number(result[2] ?? 0) };
}
