# @flyer103/dsh-work

Reference DeepSeek Harness plugin for **Work Board Protocol v0.1**: a durable task board, explicit runs and leases, session dispatch, evidence, and human acceptance.

This package is standalone: no `@deepseek-ai/*` imports, no `@flyer103/*` imports, no runtime dependencies, no build step. The normative semantics live in the repository's [`spec/work-board-protocol.md`](https://github.com/flyer103/dsh-work/blob/main/spec/work-board-protocol.md).

## Install

```bash
dsh plugin --profile desktop add @flyer103/dsh-work
```

From a checkout of the [dsh-work repository](https://github.com/flyer103/dsh-work):

```bash
dsh plugin --profile desktop add link:/absolute/path/to/dsh-work/packages/dsh-work
```

Then restart DSH so the Host half reloads (or install from a package/directory through **Plugins → Add plugin**). The sidebar shows **Work board**. Requires DSH `^0.4.1-alpha.1` and Node >= 22 in the DSH runtime.

## A round trip

1. In **Work board**, create a task (title, description, priority, optional workspace).
2. Click **Run in new session**. The Host creates a DSH Session, claims the task with a fresh run and lease token, and queues a worker prompt into that Session.
3. The worker uses the board tools (`work_heartbeat`, `work_complete`, ...). Completion moves the task to **review**, not done.
4. A human clicks **Accept** or **Reject** in the task detail. Rejection returns the task to `open` with a reason.

When review agents are configured, entering **review** starts them automatically; the task detail also offers **Run agent review**. Their results are advisory and never block Accept or Reject.

An existing Session can be targeted by entering its id and clicking **Run in session**; the task must be unassigned or assigned to that Session id. Any agent Session can instead self-claim an unassigned open task with `work_claim`.

## Agent tools

| Tool | Purpose |
|---|---|
| `work_create` | Create a task; actor is the calling Session |
| `work_list` | List public tasks, newest first, optional status/assignee filters |
| `work_get` | Read one task with public runs and events |
| `work_claim` | Claim an unassigned/matching open task; returns the lease token |
| `work_heartbeat` | Extend the active run's lease |
| `work_complete` | End the run with summary, optional evidence and artifacts; task goes to review |
| `work_block` | Ask for human input; task goes to blocked |
| `work_fail` | Report a failed attempt; task returns to open with `lastError` |
| `work_comment` | Append a comment without changing status |

There is intentionally no `work_accept`: acceptance is human-only. Tool actors come only from the DSH execution's calling agent; no tool accepts an actor argument.

## HTTP routes

The Client UI uses three owner-facing routes:

| Method | Path | Purpose |
|---|---|---|
| GET | `/dsh-work/api/state` | `{ board, tasks, workspaces, serverTime, reviewAgents, reviews }` |
| GET | `/dsh-work/api/task?taskId=...` | `{ task, runs, events, reviews }` |
| POST | `/dsh-work/api/action` | `create-task`, `assign-task`, `update-task`, `start-task`, `accept-task`, `reject-task`, `unblock-task`, `cancel-task`, `comment-task`, `run-review`, `save-reviewer`, `delete-reviewer` |

Every request requires `x-dsh-work: 1`. POST requires `content-type: application/json`, an `Origin` matching `Host` when present, and a body ≤1 MiB. These are CSRF/local-process guardrails, **not** user authentication; DSH's own web authentication applies first, and plugin routes are not covered by it. Do not expose a DSH Host on an untrusted network without understanding the threat model in the protocol spec.

## Configuration

Optional config on the bundle row:

| Field | Default | Meaning |
|---|---|---|
| `dataDir` | `$DSH_HOME/dsh-work` | directory of `board.json` |
| `leaseSeconds` | `300` | default lease duration |
| `sweepMs` | `5000` | lease sweep interval |
| `promptTimeoutMs` | `60000` | prompt-admission timeout |
| `boardName` | `Work Board` | board title |
| `reviewAgents` | `[]` | configured local/remote CLI review agents |

### Agent reviews

`reviewAgents` declares CLI agents that review a task in the `review` state. Local agents run on the Host machine; remote agents run the same command over the system `ssh` binary (`BatchMode=yes`, key-based auth). Each agent receives the review prompt on stdin and is expected to end its output with:

```text
REVIEW_VERDICT: pass|fail
REVIEW_SUMMARY: <one-line summary>
```

Missing markers produce verdict `unknown`; a non-zero exit is `failed`, and exceeding `timeoutSeconds` (default `300`) is `timeout`. The full stdout (bounded to 20000 characters) and summary are stored in `board.json` and shown in the task detail. Review records are separate from protocol Tasks/Runs/Events: they never change task status, revision or events, and they never gate human acceptance.

```yaml
reviewAgents:
  - id: codex-local
    name: Codex (local)
    kind: local
    command: codex
    args: ["exec", "--full-auto", "-"]
    timeoutSeconds: 300
  - id: dsh-remote
    name: DSH (build-box)
    kind: remote
    host: build-box
    user: dev
    port: 22
    command: dsh
    args: ["review"]
    cwd: /srv/repo
```

`cwd` for a local agent defaults to the task workspace `cwd`; for a remote agent it is the directory on the remote machine. `command` and `args` are trusted configuration, never built from task text; task content is passed only through stdin. Review output is untrusted data rendered as text. Invalid entries are skipped with a warning and leave the rest of the plugin working.

Reviewers can also be managed directly in the Work board: click **Reviewers** to add, edit or delete local/remote agents. UI edits are stored in `board.json` under `reviewers` and apply immediately to new reviews (in-flight reviews keep their configuration). The bundle `reviewAgents` config seeds the list until the first UI save; after that the board list is authoritative, including an explicit empty list. Removing the `reviewers` field restores config seeding.

Data lives in `$DSH_HOME/dsh-work/board.json` (atomic temp+fsync+rename; corrupt files are quarantined next to the ledger). The board is **not** stored in Session logs; Session ids are links. A single Host process is the writer.

## Verification and limits

Verified 2026-12-29 on DSH 0.4.1-alpha.1 Desktop: sidebar entry, panel render, task display, **Run in new session**, real worker `work_heartbeat` + `work_complete`, review UI update, and human **Accept** to done. Host and Client tests in the repository cover routes, guards, dispatch, storage, state transitions and bundle registration.

Known limits (v0.1): single Host/single writer; JSON ledger; no multi-user auth, remote workers, multi-host boards, worktrees, auto-dispatch loop, decomposition, PR gate, or task deletion. Session status is not inferred as completion; the worker must call a terminal tool or its lease expires. Agent reviews are advisory, use local processes or `ssh` (no HTTP agent protocol, retries, quorum or gating), and review output is stored in the board file. DSH is alpha and its UI/session APIs can change.

See the [repository](https://github.com/flyer103/dsh-work) for the protocol, conformance suite, design record and roadmap. MIT.
