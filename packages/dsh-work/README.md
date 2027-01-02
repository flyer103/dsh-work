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

Then restart DSH so the Host half reloads (or install from a package/directory through **Plugins → Add plugin**). The sidebar shows **Work board**. Requires DSH `>=0.4.0-0 <0.5.0-0` and Node >= 22 in the DSH runtime.

## A round trip

1. In **Work board**, create a task (title, description, priority, optional workspace).
2. Click **Run in new session**. The Host creates a DSH Session, claims the task with a fresh run and lease token, and queues a worker prompt into that Session.
3. The worker uses the board tools (`work_heartbeat`, `work_complete`, ...). Completion moves the task to **review**, not done.
4. A human clicks **Accept** or **Reject** in the task detail. Rejection records the reason and the Host re-dispatches the original session with that reason and the previous result summary.
5. If the worker calls `work_block`, the inspector shows the reason and any structured question. **Answer and resume** records the answer, unblocks, and returns the task to the same session (or a fresh session with the same workspace if the original is gone).

With registered CLI agents, an open task can instead be run with **Run with agent…**, and each task can choose which **Review agents** run automatically on entering **review** or manually via **Run agent review**. Their results are advisory and never block Accept or Reject. See [Agent pool: execution and review](#agent-pool-execution-and-review).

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
| `work_block` | Ask for human input; task goes to blocked. Optional `question`: `{ text, options: [{ label, tradeoff }], recommended? }` |
| `work_fail` | Report a failed attempt; task returns to open with `lastError` |
| `work_comment` | Append a comment without changing status |

There is intentionally no `work_accept`: acceptance is human-only. Tool actors come only from the DSH execution's calling agent; no tool accepts an actor argument.

## HTTP routes

The Client UI uses three owner-facing routes:

| Method | Path | Purpose |
|---|---|---|
| GET | `/dsh-work/api/state` | `{ board, tasks, workspaces, serverTime, agents, taskAgents, reviews, executions }` |
| GET | `/dsh-work/api/task?taskId=...` | `{ task, runs, events, reviews, executions, taskAgents }` |
| POST | `/dsh-work/api/action` | `create-task`, `assign-task`, `update-task`, `start-task`, `run-agent`, `accept-task`, `reject-task`, `unblock-task`, `answer-block`, `cancel-task`, `comment-task`, `run-review`, `set-task-agents`, `save-agent`, `delete-agent`; legacy `save-reviewer`/`delete-reviewer` are accepted aliases |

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
| `environments` | `[]` | remote SSH environments used for discovery and agent connection details |
| `agents` (legacy `reviewAgents`) | `[]` | local/remote CLI agents usable for execution and review |

### Agent pool: execution and review

`environments` declares remote SSH environments (`{ id, name?, kind: 'remote', host, user?, port? }`); Local (`id: local`, this machine) is built in and cannot be edited or deleted. Agents reference an environment with `environmentId`. Local agents run on the Host machine; remote agents use the environment's host/user/port over the system `ssh` binary (`BatchMode=yes`, key-based auth). Each agent has `{ id, name?, kind: 'local'|'remote', environmentId?, command, args?, cwd?, timeoutSeconds?, host?, user?, port? }`; `timeoutSeconds` (default `300`) bounds one execution or review invocation. Invalid entries are skipped with a warning. Legacy agents without `environmentId` are migrated: local agents bind to Local; remote agents reuse a matching environment or get a derived `ssh-<host>` environment.

```yaml
environments:
  - id: build-box
    name: Build Box
    host: build-box
    user: dev
    port: 22

agents:
  - id: codex-local
    name: Codex (local)
    environmentId: local
    kind: local
    command: codex
    args: ["exec", "--full-auto", "-"]
    timeoutSeconds: 1800
  - id: dsh-remote
    name: DSH (build-box)
    environmentId: build-box
    kind: remote
    host: build-box
    command: dsh
    args: ["review"]
    cwd: /srv/repo
    timeoutSeconds: 600
```

Environments and agents can also be managed directly in the Work board panel's **Settings** tab (the panel exposes **Board** / **Settings** tabs following the Writing workbench pattern; no DSH system Settings section, no plugin modal or Close button). The **Environments** section lists built-in Local plus configured SSH rows with agent counts, Scan, Edit and Delete; the environment form takes id (immutable after save), display name, SSH host and optional SSH user/port. Saving persists and resynchronizes bound agents, then automatically scans that environment; deleting an environment still used by agents is rejected. The **Agents** section lists configured agents with an environment badge and supports add/edit/delete; the form selects an environment (connection details come from it), a preset (Claude Code `claude -p`, Codex CLI `codex exec --skip-git-repo-check -`, Pi `pi -p --no-session`, Kimi Code via `/bin/sh -c 'exec kimi -p "$(cat)" --output-format text'`, or Custom command) and a collapsed Advanced options section for command, arguments, working directory and timeout. **Available agents** groups known CLIs by environment (`discover-agents` owner action; remote probe uses `ssh -o BatchMode=yes` with the environment's user/port), scans all environments automatically on open, and offers one-click Add and Added state. Task selectors and review/execution history also show the environment name. Working directory is optional (local agents default to the task workspace, remote agents to the remote home). UI edits are stored in `board.json` under `agents` and `environments` and apply immediately to new executions and reviews; in-flight processes keep their snapshot. The bundle `agents`/`environments` config seeds the lists until the first UI save; after that the board lists are authoritative, including an explicit empty agent list. A legacy top-level `reviewers` array is read as `agents` when `agents` is absent, and legacy agents without `environmentId` are migrated on load. `command`/`args` are trusted configuration, never built from task text; task content is passed only through stdin. Output is untrusted data rendered as text.

**Execution.** For an `open` task, **Run with agent…** lets you pick an eligible registered agent (an unassigned task accepts any; an agent/session-assigned task accepts only its matching `agent:<id>` or agent name). The Host calls `claimTask` with actor `{ kind: 'agent', id: 'agent:' + agent.id, name: agent.name }`, sends the worker prompt on stdin, heartbeats the lease every `max(1000, floor(leaseMs / 3))` ms, and maps the output markers:

```text
WORK_STATUS: complete|blocked|failed
WORK_SUMMARY: <one-line summary>
WORK_EVIDENCE: <one line>            (zero or more)
WORK_ARTIFACTS: <path> | <label>     (zero or more)
WORK_REASON: <one-line reason>       (when blocked)
WORK_ERROR: <one-line error>         (when failed)
```

Complete with a summary moves the task to `review`; `blocked` moves it to `blocked`; `failed`, a non-zero exit, a spawn error, a timeout, missing/invalid markers or a complete without a summary call `failTask` so the task returns to `open` with `lastError`. Markers are parsed from the full stdout stream so trailing markers survive verbose output; stored `output` and review output keep the first 20000 characters. Cancelling the task or losing the lease kills the process and closes the execution record. On Host restart, running execution records fail their active run via `failTask` (`execution interrupted by host restart`) and return the task to `open`; if the lease is already due at the restored clock, normal lazy expiry runs first and the task records `lease expired`. Local `cwd` is `agent.cwd || task.workspace.cwd`; remote `cwd` is `agent.cwd` on the remote host (local workspace paths are not translated). Execution records live in top-level `executions` as advisory metadata (agent, status, summary, evidence, artifacts, output, error, timestamps); they never change protocol Tasks/Runs/Events directly and closed records are never reopened.

**Review.** If a task has an explicit `reviewAgentIds` selection, entering `review` starts only those agents; without a stored selection all registered agents are started. An explicit empty selection skips automatic review. `Run agent review` runs the selected subset and persists it. When the first run of a task starts, the Host records the executor workspace `HEAD` as the task delivery base and keeps that base across rework and unblock. When the executor workspace is a git work tree, review captures the delivered branch and commit SHA and attaches a read-only `base..HEAD` patch (`git log --oneline`, `git diff --stat`, and `git diff`, plus uncommitted changes and untracked files) so every reviewer, including a remote reviewer on another checkout, reviews the whole delivery. Untracked files are listed with `git ls-files --others --exclude-standard -z --full-name` and read from the repository root. Symlinks are listed as `symlink` and never followed; a single unreadable untracked file is listed as `not attached` without failing the review. Reviewers are not asked to fetch or checkout. Non-git tasks (documents and similar) keep the previous prompt. Old runs without a recorded base fall back to merge-base with `origin/HEAD`, `origin/main`, or `origin/master`. If `base..HEAD` is empty and there are no uncommitted or untracked changes, review still runs and the prompt includes `No code changes in this delivery (base..HEAD empty, no uncommitted or untracked changes)` so the reviewer can judge the textual result. If the Host cannot provide the delivered revision or resolve that base, the review is recorded as **Unable to review** with a visible reason and is not treated as a failure. Reviewers receive the review prompt on stdin and end their output with:

```text
REVIEW_VERDICT: pass|fail|unavailable
REVIEW_SUMMARY: <one-line summary>
```

Missing markers produce verdict `unknown`; a non-zero exit is `failed`, and exceeding `timeoutSeconds` is `timeout`. `unavailable` means the reviewer could not access or assess the delivered work. Markers are parsed from the full stdout stream; the stored stdout (bounded to 20000 characters) and summary live in `board.json` under `reviews` and are shown in the task detail. Review records stay separate from protocol Tasks/Runs/Events. A `pass`, `unknown`, `unavailable`, timeout or process error changes nothing. A completed `fail` verdict is treated like a reject: the Host records a system `task.rejected` with the review summary and re-dispatches the original session with the reviewer summary and output. Human acceptance is still required to reach `done`. Automatic rework stops after 3 attempts: the open task is assigned to a human and labelled as needing a human decision.

**Per-task selection.** `taskAgents` maps a task id to `{ executeAgentId?, reviewAgentIds? }`. It is plugin metadata, not a protocol field: it never changes task status, revision, `updatedAt` or events. `executeAgentId` is only the default selected in the UI; it neither starts work nor reserves an assignee. Ids of deleted agents are ignored; removing an agent does not cancel its in-flight runs or reviews.

Data lives in `$DSH_HOME/dsh-work/board.json` (atomic temp+fsync+rename; corrupt files are quarantined next to the ledger). The board is **not** stored in Session logs; Session ids are links. A single Host process is the writer.

## Verification and limits

Verified 2026-12-29 on DSH 0.4.1-alpha.1 Desktop: sidebar entry, panel render, task display, **Run in new session**, real worker `work_heartbeat` + `work_complete`, review UI update, and human **Accept** to done. Verified 2026-12-30 on DSH 0.4.1-alpha.1 Desktop for the agent pool and the in-panel Settings tab: the Work board header shows **Board** / **Settings** tabs (no DSH system Settings section); the Settings tab added a remote Claude agent from the **Claude Code** preset via Advanced options (SSH alias `vultr`, working directory `/tmp`, timeout `120`), saved and deleted it with confirmation; **Run with agent…** executed over `ssh -o BatchMode=yes` (`completed` execution record) and the automatically triggered review returned `REVIEW_VERDICT: pass` (`Trigger: Automatic`, `Completed`). Earlier in the same session, local Node execution and per-task review selection were verified (only the selected agent auto-ran, manual review ran the selected subset, explicit empty selection skipped automatic review). Discovery was also verified: local **Claude Code / Codex CLI / Pi / Kimi Code** and remote `vultr` **Claude Code / Codex CLI / Pi** were listed, and one-click Add created `local-pi`, `local-kimi` and `vultr-claude`; a task run with `local-pi` completed and passed automatic review using its configured DeepSeek V4.1 Flash default model (`deepseek-flash`). A separate task run with `local-kimi` completed, passed automatic review, and was accepted to `done`. Environments were verified too: existing remote agents migrated to a derived SSH environment; adding **Vultr Test** (SSH host `vultr`) automatically scanned Claude Code / Codex CLI / Pi, one-click Add saved `vultr-pi` bound to `vultr-test`, deleting the in-use environment was rejected, and task selectors showed Local / Vultr Test environment labels; the pre-test board data was restored afterwards.

Known limits (v0.1): single Host/single writer; JSON ledger; no multi-user auth, distributed remote worker pool, multi-host boards, worktrees, pull-queue auto-dispatch, decomposition, PR gate, or task deletion. Blocked/rejected/review-fail rework is a Host policy with a 3-attempt cap. Session status is not inferred as completion; the worker must call a terminal tool or its lease expires. CLI execution needs the protocol claim and one agent per run (no parallel agents on one task); remote processes may outlive a Host crash; execution timeout uses the agent's single `timeoutSeconds` (raise it for long tasks). Agent reviews are advisory, use local processes or `ssh` (no HTTP agent protocol, retries, quorum or gating), and review output is stored in the board file. DSH is alpha and its UI/session APIs can change.

See the [repository](https://github.com/flyer103/dsh-work) for the protocol, conformance suite, design record and roadmap. MIT.
