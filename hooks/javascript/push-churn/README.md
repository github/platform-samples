# Which files changed in several commits of this push?

A reviewer can start with the files that changed repeatedly. For each branch
push, count a path once per commit and show up to five paths touched in at
least two commits. A reverted edit still counts.

The count alone is cheap enough to do inline. If your review also runs slow
checks or must survive a restart, save the work before acknowledging the
delivery. GitHub [expects a response within ten seconds](https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks#respond-within-10-seconds).

## Try a redelivery locally

Use Node 24.24+ on 24.x or 26.15.1+ on 26.x. Run from this directory in a
POSIX shell with npm 11. The setup downloads the first-worker generator
from Primitive Systems to create a local SQLite worker.
The test uses a synthetic event, runs the calculation in a separate
process and needs no account, listener or network connection.

```sh
sample=$(mktemp -d "${TMPDIR:-/tmp}/push-review.XXXXXXXX") &&
cp push.mts review.mts exercise.mjs "$sample/" &&
cd "$sample" &&
npx --workspaces=false --ignore-scripts --yes @primitivesystemsdev/first-worker@0.12.0 --init --from './review.mts#repeatedPaths' &&
node --test exercise.mjs
```

Expect three commits touching `src/find.ts` and two touching `README.md`.
Redelivery after completion finds the same result. Reusing the ID with
different paths fails. The sample and queue stay in the temporary directory.

## In an existing GitHub App

Copy the two `.mts` files to a fresh private directory on one persistent
host. Run the generator once and review the code and `first-job/job.json`.

With [Octokit webhooks 14.2.0](https://github.com/octokit/webhooks.js/tree/v14.2.0),
have your receiver await `webhooks.verifyAndReceive` with the raw body and
signature. Send a 2xx for an accepted branch push only after both writes
succeed. Fail the request on errors or timeout. The default
`createNodeMiddleware` can send 202 after nine seconds, even while reading
the body. The three-second timeout in `savePush` covers only the queue request.

Resolve `authorizedRepositoryId` from your installation policy. Implement
`retainOriginal` in your app to durably store the authorized event (delivery
ID, name and full payload) before returning. Preserve the original on
redelivery and reject conflicting data.

```ts
import { savePush } from "./push.mts";

webhooks.on("push", async event => {
  if (event.payload.repository.id !== authorizedRepositoryId) return;
  if (event.payload.deleted || !event.payload.ref.startsWith("refs/heads/")) return;
  await retainOriginal(event);
  await savePush(event);
});
```

On macOS or Linux, supervise one worker in that directory for **all** saved
pushes. Keep the calculation safe to repeat. If the worker exits on error,
check pending IDs and fix the cause before restarting.

```sh
node first-job/worker.mjs serve
```

### After a timeout or restart

A lost reply leaves the save uncertain. Reload the original event,
reauthorize the repository and reader, then call `inspectPush(event)` from
`push.mts` with the unchanged event. It rebuilds the input and checks it
without submitting. The ID or queue projection alone won't work.
Stop on conflict or unknown status.

A `succeeded` response includes `report`. For `pending`, let the worker
finish. Only for manual recovery with the worker stopped, set `delivery_id`
to the returned ID and run this from the same directory. Then call
`inspectPush(event)` again.

```sh
node first-job/worker.mjs work-next --id "$delivery_id"
```

Limit access and retention for both stores. The queue contains repository
ID, ref, before/after hashes and file paths. The full event can contain
personal data.

Counts cover only the paths GitHub supplies. `coverageWarning` flags missing
file lists, a commit with at least 3,000 path entries or a delivery at the
[2,048-commit limit](https://docs.github.com/en/webhooks/webhook-events-and-payloads#push).
Even an empty list can omit changes. Inspect the commits for a full review.
The sample rejects projected inputs larger than 256 KiB.
