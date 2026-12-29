# dsh-work work board UI

The client half of `@flyer103/dsh-work` adds a **Work board** entry to the DSH sidebar and a main panel with the same key (`dsh-work`). It reads and mutates the local work board hosted by the plugin.

## Opening the board

Open the **Work board** entry in the sidebar. The panel polls `GET /dsh-work/api/state` every 3 seconds while it is mounted. Board data lives in `$DSH_HOME/dsh-work/board.json` (or the configured `dataDir`); the UI never edits that file directly.

## What the UI does

- **Header and stats:** shows the board name and task counts by status.
- **New task:** title (required), description, priority (`low`, `normal`, `high`, `urgent`), and an optional workspace from the host workspace list.
- **Lanes:** `open`, `in_progress`, `review`, `blocked`, `done`, `cancelled`. Cards show title, priority, assignee, session id, and attempts.
- **Task detail:** click a card to read description, active or last run, run history, result summary, evidence, artifacts, compact event history, and the session id with a Copy button.
- **Actions by status:**
  - `open`: Run in new session, Run in existing session (with a session id), Assign to an agent or session, Cancel.
  - `review`: Accept, Reject (with an optional reason).
  - `blocked`: Unblock, Cancel.
  - `in_progress`: Cancel.
  - `done` / `cancelled`: no actions.

Buttons are disabled while a request is pending. Every successful action refreshes the board and the open detail pane. Request errors appear as a dismissible banner; a board load failure offers a retry. The UI has no iframe or shadow DOM and uses DSH theme tokens (`--dsw-alias-*`) with fallback colors.

## API calls

| Call | Purpose |
| --- | --- |
| `GET /dsh-work/api/state` | Board snapshot: `board`, `tasks`, `workspaces`, `serverTime`. |
| `GET /dsh-work/api/task?taskId=...` | One task view: `task`, `runs`, `events`. |
| `POST /dsh-work/api/action` | `create-task`, `assign-task`, `start-task`, `accept-task`, `reject-task`, `unblock-task`, `cancel-task`. |

Every request carries `x-dsh-work: 1`; POST requests send JSON with `content-type: application/json`. The UI is the human-facing surface: it does not expose claim, heartbeat, complete, fail, or block calls, and agents cannot accept tasks through the UI or the tools.

## Limits

- **Polling, not push:** changes appear within about 3 seconds while the panel is open. A hidden panel that was unmounted stops polling.
- **Single host writer:** the board is a local file-backed store for one DSH Host process; there is no multi-user auth or remote sync in v0.1.
- **No session navigation:** the UI shows the session id and can copy it, but does not open or switch DSH sessions; DSH has no verified client API used here for that.
- **Untrusted task text:** titles, descriptions, comments, evidence, and event data are rendered as text, never as HTML or code.
- **No dependency on protocol packages:** the client bundle requires only the platform `react` seed module and uses plain `fetch`.

See the repository `docs/DESIGN.md` for the shared protocol and host contract.
