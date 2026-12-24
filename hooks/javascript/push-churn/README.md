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

In your app use a fresh directory on a single persistent host. Copy the two
`.mts` files there and run the generator once. Keep the files and queue private.
With [Octokit webhooks](https://github.com/octokit/webhooks.js) 14.2.0, register the
handler on your existing verified receiver. Resolve `authorizedRepositoryId`
from the app's installation policy before the callback.

```ts
import { savePush } from "./push.mts";

webhooks.on("push", async event => {
  if (event.payload.repository.id !== authorizedRepositoryId) return;
  await savePush(event);
});
```

Use signature verification at ingress. Await the save and handle failures.
A timeout leaves the outcome uncertain. Call `inspectPush` with the original
authorized event to check without submitting. When its status is `pending`,
set `delivery_id` to the returned ID. Run the following from the directory
containing the generated worker, then call `inspectPush` again for `report`.

```sh
node first-job/worker.mjs work-next --id "$delivery_id"
```

Stop on conflicts. Keep the original delivery ID and snapshot for checks.
Authorize readers separately. The queue contains repository ID, ref,
before/after hashes and file paths. Keep the calculation safe to repeat.

Counts cover only the paths GitHub supplies. `coverageWarning` flags missing
file lists, a commit with at least 3,000 path entries or a delivery at the
[2,048-commit limit](https://docs.github.com/en/webhooks/webhook-events-and-payloads#push).
Even an empty list can omit changes. Inspect the commits for a full review.
The sample rejects projected inputs larger than 256 KiB.
