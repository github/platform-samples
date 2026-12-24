import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { inspectPush, savePush } from "./push.mts";

test("recover a saved branch push after a lost reply", async () => {
  // A shortened Octokit event. No webhook listener, signature or API call.
  const push = {
    id: randomUUID(), name: "push",
    payload: {
      repository: { id: 17 }, ref: "refs/heads/search", deleted: false,
      before: "a".repeat(40), after: "b".repeat(40),
      commits: [
        { added: ["src/find.ts"], modified: ["README.md"], removed: [] },
        { added: [], modified: ["src/find.ts"], removed: ["src/legacy.ts"] },
        { added: [], modified: ["src/find.ts", "README.md"], removed: [] },
      ],
    },
  };

  await assert.rejects(inspectPush(push), /unknown/);
  await savePush(push); // The sender never sees the reply.
  const pending = await inspectPush(push);
  assert.deepEqual(pending, { id: push.id, status: "pending" });
  assert.deepEqual(await savePush(push), pending);

  execFileSync(process.execPath, ["first-job/worker.mjs", "work-next", "--id", pending.id]);
  const { status, report } = await inspectPush(push);
  assert.equal(status, "succeeded");
  assert.deepEqual(report, {
    commitsSeen: 3, coverageWarning: false,
    revisit: [{ path: "src/find.ts", commits: 3 }, { path: "README.md", commits: 2 }],
  });
  console.log(report);
  assert.equal((await savePush(push)).status, "succeeded");

  push.payload.commits[0].modified.push("docs/search.md");
  await assert.rejects(inspectPush(push), /conflict/);
  await assert.rejects(savePush(push), /conflict/);
});
