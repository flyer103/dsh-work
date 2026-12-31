# dsh-work work board UI

The client half of `@flyer103/dsh-work` adds a **Work board** entry to the DSH sidebar and a main panel with the same key (`dsh-work`). It reads and mutates the local work board hosted by the plugin.

## Opening the board

Open the **Work board** entry in the sidebar. The panel polls `GET /dsh-work/api/state` every 3 seconds while it is mounted. Board data lives in `$DSH_HOME/dsh-work/board.json` (or the configured `dataDir`); the UI never edits that file directly.

## Layout and interaction

- **Header:** board eyebrow, title, subtitle (which points to the **Settings** tab for agent management), and one primary **New task** button shown on the **Board** tab. The new-task form is not shown until invoked.
- **Environments and agent settings:** management lives inside the Work board panel under a **Settings** tab next to **Board** (Writing workbench tab pattern; no DSH system Settings section, no plugin-owned modal or Close agents button). Switching back to **Board** leaves Settings. The page has three sections: **Environments**, **Agents** and **Available agents**. Environments lists built-in **Local** (this machine, built-in, agent count, Scan) plus configured SSH environments (name, Remote badge, id, `ssh [user@]host[:port]`, agent count, Scan/Edit/Delete). Add/edit environment takes id (immutable after save), display name, SSH host and optional SSH user/port; saving persists the environment, resynchronizes every agent bound to it and automatically scans that environment. Deleting an environment referenced by agents is rejected with an inline error naming them; Local cannot be deleted. The Agents section lists configured agents with name, environment badge, id and compact invocation summary; add/edit/delete use inline validation, delete confirmation and notices. The agent form's main fields are id, display name, **Environment** select and **Agent type** preset (Claude Code `claude -p`, Codex CLI `codex exec --skip-git-repo-check -`, Pi `pi -p --no-session`, Kimi Code `/bin/sh -c 'exec kimi -p "$(cat)" --output-format text'`, or Custom command); connection kind/host/user/port come from the selected environment. A collapsed **Advanced options** disclosure holds command, arguments (one per line), working directory (optional: local agents default to the task workspace, remote to the remote home) and timeout in seconds; editing command/arguments switches the type to Custom, and an existing agent's preset is detected on edit, including discovered absolute command paths. **Available agents** groups known CLIs by environment, showing each environment's name and SSH target; Settings scans all environments on open, saving an environment rescans it, and **Scan** / **Scan all** are available. Each entry shows suggested name, environment badge and resolved path, with one **Add** button or disabled **Added** when the same environment+preset is configured. Adding saves the entry immediately bound to that environment; per-environment discovery errors and an action-level error appear inline. Active task selectors (Run with agent, Review agents) and review/execution history also show the environment name when available. Changes apply immediately to new runs and reviews, while in-flight processes keep their snapshot. Agents and remote environments are persisted in `board.json` under `agents` and `environments` (legacy `reviewers` and agents without `environmentId` are migrated on load).
- **Filter:** a segmented control with **Active** (default: `open`, `in_progress`, `review`, `blocked`), **Completed** (`done`, `cancelled`), and **All** (all six lanes). Counts update live from the board state and are included in each button's accessible label. Lane headers also carry their own counts; there are no decorative stat pills.
- **Board:** the selected filter's lanes never wrap onto a second row. Lanes keep a ~248px minimum width and scroll horizontally inside the lane strip when needed. Cards are selection buttons (`aria-pressed`, not checkboxes) showing the title, status, priority, attempt number when greater than 1, one truncated line of the latest result summary, blocked question (`Question:` / `提问：`), or rejection reason (`Rejected:` / `驳回：`), assignee when assigned, and a visible selected marker. Cards do not show the full description. Session ids and run details live in the inspector. A completely empty board shows a **New task** call to action; empty lanes show a quiet single-line state when other tasks exist.
- **New task sheet:** the header button opens a modal dialog (`role=dialog`, `aria-modal`, labelled heading) over the board: title (required, autofocus), description, priority, optional workspace, and a sticky footer with **Cancel** and **Create task**. Escape closes only when not submitting; the backdrop closes when idle. Tab focus is kept inside the dialog. On success the sheet closes, the Active filter is applied, the created task is selected, and its inspector opens. Focus returns to the invoking **New task** button (or the header button after creation).
- **Inspector:** owns its scroll; the header and action area stay at the top while the body scrolls independently. The header shows status, priority, title, task id/revision, and Close. For `open` and `in_progress`, Description stays visible. For `review`, `done`, `blocked`, and `cancelled`, Result (Markdown summary, acceptance/rejection details, evidence, artifacts) and Agent reviews come first. Description, run info, and metadata (task id, revision, workspace, created/updated, run id, lease expiry) sit in a collapsed **Task description and run info** section. Run summary is shown only when it differs from the result summary. Agent reviews appear when agents are configured or reviews exist (a **Review agents** checklist for non-terminal tasks — checked from the task selection or all agents by default, saved through `set-task-agents` — plus the advisory hint, reviewer name/kind, status, verdict, Markdown summary, error, collapsible output, and a **Run agent review** button while the task is in review that runs the selected subset). Agent executions appear when execution records exist (newest first: agent name/kind, status, timestamps, Markdown summary/error/reason and collapsible stdout). Activity is a native `<details>` collapsed by default with an event count and human-readable rows. Comment events render as Markdown. Description, result/run/review summaries, evidence, and long review/execution output collapse after about 12 lines with a **Show more** toggle. Empty action states do not show a placeholder line.
- **Progressive actions:** the inspector shows at most one primary action per status and reveals secondary/overflow forms only after the user chooses them. Non-terminal tasks also expose **Edit task…** in the overflow menu, revealing an inline form for title, description, priority, workspace, and comma-separated `blockedBy` task ids; saving calls `update-task` and refreshes the task view.
  - `open` unassigned: **Run in new session**; secondary **Run with agent…** (only when at least one agent is eligible; reveals a labelled agent select + Run) and **Run in existing session…** (reveals session id + Run); overflow **Assign…** (kind/id form including **Unassigned**, with the hint that assigning does not start the task) and **Cancel task…**.
  - `open` assigned to an agent/session: **Run in assigned session** (starts in the assignee's session id); same secondary/overflow, with **Run with agent…** listing only the eligible agent. `open` assigned to a human: no run action, a note explains reassignment, and only overflow Assign/Cancel are offered. After 3 attempts the same parked task is labelled **Needs human decision**.
  - `in_progress`: no primary; shows the active run and Copy session id; overflow Cancel.
  - `review`: **Accept**; secondary **Reject & rework…** reveals the reason field and **Reject & rework**, which returns the task to its original session. The Agent reviews section separately offers **Run agent review** for the selected agents; it is disabled while a review is running or when the explicit selection is empty, and is advisory only.
  - `blocked` with a structured question: **Answer and resume** is the only primary action, placed next to the question. **Unblock without answering** moves into **More actions**. **Answer and resume** records the chosen option and/or typed answer, unblocks, and returns the task to the original session.
  - `blocked` without a question: **Unblock**; overflow Edit and Cancel.
  - `done` / `cancelled`: no actions.
  - **Cancel task…** always opens an inline confirmation (**Keep task** / **Cancel task**) before calling the API.
- **After actions:** the board state and open inspector refresh while retaining selection. The filter switches to Completed after accept/cancel and to Active after create/start/reject/unblock; assign keeps the current filter.

## Keyboard, errors, and status

- Escape closes the new-task sheet first (unless it is submitting); otherwise it closes the inspector. Focus returns to the control that opened the sheet or inspector, falling back to the header **New task** button.
- Cards are focusable buttons; the filter is a group of `aria-pressed` buttons; disclosures use buttons with `aria-expanded` and Activity uses native `<details>`. Focus-visible rings use the DSH accent token. Reduced-motion disables transitions and animation.
- Buttons are disabled with `aria-busy` while a request is pending. Request errors appear as a dismissible `role=alert` banner (and the sheet has its own alert); board load failure offers a retry. Copy session id changes the button text to Copied/Copy failed and announces the result through a `role=status` live region.
- Status is always conveyed by text labels alongside lane dots or priority tags, never by color alone.

## Responsive behavior

All sizes use rem sizing, flexible heights, and wrapping; horizontal scrolling is confined to the lane strip and the filter control, never the page.

| Width | Behavior |
| --- | --- |
| `>= 1280px` | Board and a 380px inspector pane sit side by side; lanes stay in one row and scroll inside the strip when needed. The new-task sheet is centered at 560px max. |
| `<= 1279px` | The inspector overlays from the trailing edge (max 420px / 92vw) above a quiet scrim; the board keeps its width. |
| `<= 899px` | Header stacks; lanes stack vertically at full width; the inspector becomes a full-width overlay; form columns stack; the filter scrolls horizontally if needed. |
| `<= 559px` | The new-task sheet is full width; actions and form fields wrap without overflow. |

## API calls

| Call | Purpose |
| --- | --- |
| `GET /dsh-work/api/state` | Board snapshot: `board`, `tasks`, `workspaces`, `serverTime`, `agents`, `taskAgents`, `reviews`, `executions`. |
| `GET /dsh-work/api/task?taskId=...` | One task view: `task`, `runs`, `events`, `reviews`, `executions`, `taskAgents`. |
| `POST /dsh-work/api/action` | `create-task`, `assign-task`, `update-task`, `start-task`, `run-agent`, `accept-task`, `reject-task`, `unblock-task`, `cancel-task`, `comment-task`, `run-review`, `set-task-agents`, `save-agent`, `delete-agent`. |

Every request carries `x-dsh-work: 1`; POST requests send JSON with `content-type: application/json`. The UI is the human-facing surface: it does not expose claim, heartbeat, complete, fail, or block calls, and agents cannot accept tasks through the UI or the tools.

## Limits

- **Polling, not push:** changes appear within about 3 seconds while the panel is open. A hidden panel that was unmounted stops polling.
- **Single host writer:** the board is a local file-backed store for one DSH Host process; there is no multi-user auth or remote sync in v0.1.
- **No session navigation:** the UI shows the session id and can copy it, but does not open or switch DSH sessions; DSH has no verified client API used here for that.
- **Untrusted task text:** titles, descriptions, comments, evidence, event data, agent review output and agent execution output are untrusted. Markdown is rendered as React elements (`h(...)`) for a small safe subset; raw HTML is shown as text, and links are limited to `http`/`https` with `rel=noopener`. The UI never uses `innerHTML`.
- **Agent execution is advisory metadata:** CLI executions claim the task through the protocol lease and report results with `WORK_*` markers; an agent's timeout is its single `timeoutSeconds`, and remote processes may outlive a Host crash. Reviews never block Accept/Reject.
- **No dependency on protocol packages:** the client bundle requires only the platform `react` seed module and uses plain `fetch`.
- **Client tests are contract tests:** `test/client.test.mjs` verifies helpers, payloads, locale keys, and source/CSS structure with stub React/fetch; it does not render the UI in a browser.

See the repository `docs/DESIGN.md` for the shared protocol and host contract and `docs/UX-DESIGN.md` for the interaction redesign specification.
