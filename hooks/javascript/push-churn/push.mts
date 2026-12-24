import type { EmitterWebhookEvent } from "@octokit/webhooks";
import type { ReviewInput } from "./review.mts";
import * as jobs from "./first-job/client.mjs";

type Push = EmitterWebhookEvent<"push">;

// The app verifies the webhook and authorizes the repository before either call.
function snapshot({ name, payload }: Push) {
  if (name !== "push" || payload.deleted || !payload.ref.startsWith("refs/heads/")) return;
  const { repository, ref, before, after, commits } = payload;
  let coverageWarning = commits.length >= 2048;
  const files = commits.map(({ added, modified, removed }) => {
    const paths = [...(added ?? []), ...(modified ?? []), ...(removed ?? [])];
    if (!added || !modified || !removed || paths.length >= 3000) coverageWarning = true;
    return paths;
  });
  const input: ReviewInput = {
    repository: repository.id, ref, before, after, commits: files, coverageWarning,
  };
  const bytes = Buffer.from(JSON.stringify(input));
  if (bytes.length > 256 * 1024) throw new RangeError("Push summary exceeds 256 KiB");
  return bytes;
}

export async function savePush(event: Push) {
  const bytes = snapshot(event);
  if (!bytes) return;
  const saved = await jobs.requestJobChecked(event.id, bytes, { timeoutMs: 3000 });
  if (!saved.ok) throw new Error(`Cannot acknowledge push: ${saved.outcome}`);
  return saved.receipt;
}

// Run outside the webhook, using the original authorized event.
export async function inspectPush(event: Push) {
  const bytes = snapshot(event);
  if (!bytes) throw new Error("Expected a branch push");
  const match = await jobs.readJobStatusChecked(event.id, bytes);
  if (!match.ok) throw new Error(`Cannot identify push: ${match.outcome}`);
  if (match.receipt.status === "pending") return match.receipt;
  const result = await jobs.readJobResult(match.receipt);
  if (!result.ok) throw new Error("Review unavailable");
  return { status: "succeeded" as const, report: result.value };
}
