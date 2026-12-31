# Work board interaction redesign — applying the Apple HIG Layout guidance

Status: implementation spec for the v0.2 UI pass. Date: 2026-12-30.

The reference is Apple's [Layout](https://developer.apple.com/design/human-interface-guidelines/layout) guidance (updated 2026-09-09), read together with [Layout and organization](https://developer.apple.com/design/human-interface-guidelines/layout-and-organization) and [Sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars). This document records what we take from it, the audit of the current Work board, and the interaction contract the implementation and tests follow.

## 1. Principles taken from the HIG

| HIG guidance | What it means for `dsh-work` |
|---|---|
| Order content by relative importance: top/leading first | The board is the page. The title and one primary action lead; creation is not a permanent block above the content. |
| Align elements and use alignment/indentation to convey hierarchy | One 8-point spacing rhythm, aligned header/toolbar/content, one bordered lane grid, labels and values aligned in the inspector. |
| Group related items; separate unrelated ones | Header controls, filter, lanes, cards and inspector actions are separated by space and one consistent border/surface pattern. The inspector groups Description, Run, Result and Activity. |
| Use progressive disclosure | The new-task form appears only when invoked. Existing-session run, assignment and rejection reason appear only after their secondary action. Activity is collapsed by default. |
| Differentiate controls from content | Toolbar buttons and the selected lane filter sit on a control surface; lanes/cards and the inspector are content surfaces. No clickable-looking statistic that does not act. |
| Adapt to available size, not device or orientation | Lanes keep a stable minimum width and scroll horizontally; the inspector is a fixed second pane on wide layouts and an overlay on narrower ones; lanes stack only in the compact layout. Same capabilities at every size. |
| Respect safe areas, margins and text-size changes | The plugin respects DSH's panel inset; content uses `rem`, flexible heights and wrapping. No fixed-height text boxes or clipped titles. |
| Avoid controls or critical information at the bottom of a macOS window | Task actions live at the top of the inspector, not below a long result/activity list. Dialog actions stay in a sticky dialog footer. |
| Sidebars/split views: adjacent panes that scroll independently | The Work board is the main content pane; the task inspector is a right-hand pane with its own scroll. On compact widths it overlays instead of squeezing the content. |

## 2. Audit of the 0.1.1 board

Current behavior (`packages/dsh-work/lib/client.js`):

- A full-width **New task** form is always open at the top, competing with the board for the most valuable vertical space. It is not progressive disclosure.
- The status counts are decorative pills that look like filters but do not act. They duplicate the lane headers.
- Six lanes are laid out with wrapping. Opening the 360px detail pane causes the lanes to reflow (four on the first row, two below), so the content moves while the user is inspecting it. This violates stable grouping and alignment.
- With the inspector open, the board is squeezed; at narrower widths the lane cards become unreadably narrow.
- The task card is exposed as a checkbox (`AXCheckBox`) with toggle semantics instead of a clear selection control. Selection is not visually or semantically strong.
- Actions are mixed into the scrollable detail: an always-open existing-session field, an always-open assignment form, and a reject textarea appear regardless of whether the user chose that action. The primary action (Run / Accept / Unblock) does not consistently lead.
- Cancelling is a one-click destructive action, and the inspector places actions after description and session metadata, so they can be pushed below the fold.
- The event log is always expanded and noisy; result/evidence/artifacts have no clear grouped hierarchy.
- Several sizes are fixed in px, which does not respond well to browser text scaling or narrow windows.

## 3. Target interaction model

### 3.1 Information architecture

```text
Work board (main page)
├─ Header          eyebrow, title, subtitle          [New task]
├─ Toolbar         [Active (n)] [Completed (n)] [All (n)]
├─ Board           lanes for the selected filter (horizontal scroll, stable min width)
└─ Inspector       selected task, right pane; independent scroll; closable
   ├─ Header        status, priority, title, id/revision, close
   ├─ Actions       one primary action + progressive secondary actions
   ├─ Description
   ├─ Run           session, run, lease, attempts, last error
   ├─ Result        summary, evidence, artifacts
   └─ Activity      collapsed event history

New task (modal sheet, only while open): title, description, priority, workspace; Cancel / Create task
```

The user can always see where they are: the page title and filter describe the board; the selected lane and card describe the task; the inspector header repeats the task title and status; its close button and Escape return to the board without navigating away.

### 3.2 Filters and lanes

Default filter is **Active** (zh: **未结束**): `open`, `in_progress`, `review`, `blocked` — the work the user may need to act on. **Completed** contains `done`, `cancelled`. **All** shows all six lanes. The filter is a segmented control with live counts (computed from the state). Defaulting to Active is the main progressive-disclosure win: four lanes fit beside the inspector on a desktop window; Completed is still one click away.

Lanes never wrap into a second row. Active lanes appear in attention order: blocked, review, open, in progress. They use a horizontally scrollable grid with a ~248px minimum lane width. With no inspector, Active fills the width; with the inspector, columns keep that minimum width and the board scrolls horizontally instead of squeezing. On compact layouts the lanes stack vertically (each lane full width), so scanning is vertical like a list.

Status counts appear only in lane headers and in the filter control. There are no decorative stat pills.

### 3.3 Task cards

Cards are real selection controls (`button` with `aria-pressed`), not checkboxes. Hover/focus/selected states are distinct; focus-visible uses the DSH accent ring. Each card shows:

- title (up to two lines, wrapping, not clipped);
- priority label and, when assigned, the assignee;
- a subtle selected marker (accent leading bar/outline).

Session ids, attempts, run details and timestamps move to the inspector; the card stays scannable. Empty lanes show a quiet single-line state only when the board has tasks; a completely empty board shows a dedicated empty state with a **New task** call to action.

### 3.4 New task

**+ New task** is the single primary action in the header. It opens a modal sheet (within the plugin root, not an iframe) with:

- Title — required, autofocus;
- Description — optional textarea;
- Priority — low / normal / high / urgent;
- Workspace — optional DSH workspace;
- sticky footer: Cancel (secondary) and Create task (primary).

Escape closes the sheet when not submitting; Cancel closes it; the backdrop is a quiet scrim; focus returns to the **New task** button. On success the sheet closes, the active filter is applied, the created task is selected, and its inspector opens. Focus and scroll position do not jump to the bottom of the page.

### 3.5 State-specific actions

Every status exposes at most **one primary action**. Secondary actions are text buttons or sit in an overflow menu; forms appear only after the user chooses that action. Destructive cancellation requires a confirmation step. Actions are pinned at the top of the inspector (never below the long result/history), matching the macOS guidance about controls at the bottom of a window.

| Status | Primary | Secondary | Overflow |
|---|---|---|---|
| `open`, unassigned | **Run in new session** | Run with agent… (reveals agent select + Run), Run in existing session… (reveals session-id field) | Assign… (reveals kind/id form), Cancel task… |
| `open`, assigned to agent/session | **Run in assigned session** (uses the assignee id) | Run with agent… (only for the eligible agent), Run in existing session… | Assign…, Cancel task… |
| `open`, assigned to human | — (show assigned-to-human note) | — | Edit task…, Assign…, Cancel task… |
| `in_progress` | — (show the active run + Copy session id) | — | Edit task…, Cancel task… |
| `review` | **Accept** | Reject & rework… (reveals reason field + Reject & rework; the task returns to its session) | Edit task… |
| `blocked` with a structured question | **Answer and resume** (next to the question) | — | Unblock without answering, Edit task…, Cancel task… |
| `blocked` without a question | **Unblock** | — | Edit task…, Cancel task… |
| `done` / `cancelled` | — | — | — |

`Run in new session` and `Run in assigned session` use the existing `start-task` payloads. `Edit task…` reveals an inline form for title, description, priority, workspace, and comma-separated `blockedBy` ids and submits `update-task`. `Assign…` keeps the existing `assign-task` payload and includes the **Unassigned** option; the UI must never dead-end an assigned task that the user wants to run in a new session. `Cancel task…` opens an inline confirmation (`Keep task` / `Cancel task`); confirm is a destructive action. The existing `actionsForStatus`/`capabilities` helper contract remains available for tests and maps to the full set of allowed actions, even when the UI progressively reveals them.

After a successful action the state and the open inspector refresh:

- Start → task becomes `in_progress`; if the current filter excludes it (only possible in a custom flow), switch to Active.
- Accept → task becomes `done`; switch the board to **Completed** so the result stays visible with the task selected.
- Reject → task becomes `open`; switch to **Active**.
- Unblock → task becomes `open`; Active.
- Cancel → task becomes `cancelled`; Completed.

### 3.6 Inspector hierarchy and progressive disclosure

1. **Header** — status badge, priority, title, task id/revision, close. Sticky at the top of the inspector.
2. **Actions** — primary/secondary/overflow as above; inline reveal forms directly below the action row; current error banner above actions.
3. **Result / reviews** — for `review`, `done`, `blocked`, and `cancelled`, Result (summary, evidence, artifacts) and agent review verdicts come first. This is the main reading surface after a worker finishes. On a blocked task the Agent reviews section stays collapsed so the question and answer remain first.
4. **Description** — visible for `open` and `in_progress`; empty descriptions show a quiet placeholder. Other statuses keep description, run info, and metadata in a collapsed **Task description and run info** section.
5. **Run** — inside that collapsed section when a run exists: active/last run status, session id + Copy, attempts, error/block reason. Run id, lease expiry, and revision stay in the collapsed metadata. Run summary is shown only when it differs from the result summary. Multiple runs are shown compactly, newest first.
6. **Activity** — a native `<details>` disclosure, collapsed by default, labelled with event count; event rows use the same human labels and concise summaries as today but are not in the way.

The inspector body scrolls independently of the board. Opening or closing it does not change the order of lanes or cards. From 900px upward the inspector is a ~500px side pane with no scrim; the board keeps column minimum width and scrolls horizontally. Below 900px the inspector overlays as a full-width pane above a quiet scrim, with the same close/Escape behavior.

### 3.7 Visual system

- Spacing: 8-point rhythm (4/8/12/16/24/32). Outer padding `clamp(16px, 2.5vw, 32px)`; lane gaps 16px; card padding 12px 14px; inspector padding 20px 22px.
- Type: page title `1.25rem`/600 on one header row with compact tabs and the New task button; body `0.875rem`/1.5; card title `0.9375rem`/600; metadata `0.75rem`; monospace for ids. All sizes in rem; no fixed-height text controls.
- Surfaces: use DSH theme tokens `--dsw-alias-bg-base / bg-layer-1 / bg-layer-2`, `--dsw-alias-border-l1/l2`, `--dsw-alias-label-primary/secondary/tertiary`, brand and state tokens, with fallback colors for standalone preview. Lanes sit on a ~3% label-tinted surface; cards use a ~8% border and a very light shadow so light and dark themes keep the same hierarchy.
- Controls: primary filled with brand token; secondary subtle/outlined; destructive text/danger; all buttons min-height 32px (36px in the sheet footer), focus-visible accent ring, hover and active states; disabled clearly muted with `aria-busy` while a request is pending.
- Motion: short opacity/transform transitions only; `prefers-reduced-motion` disables them. No auto-scrolling or layout animation that moves the board while the user reads.
- Density: no more than 3 live text sizes per row, always paired with the lane/status label so color is not the only signal.

### 3.8 Responsive behavior

| Width | Header/toolbar | Board | Inspector | New task |
|---|---|---|---|---|
| ≥ 1280px | one row: title left, primary action right; filter row below | lane grid fills width; active four lanes fit; all/completed scroll horizontally when needed | 380px right pane; content grid two columns | centred 560px sheet |
| 900–1279px | same, may wrap at narrow edge | full-width board; lanes keep min width and scroll | overlays from the trailing edge (≤420px) with a quiet scrim | centred sheet, ≤92vw |
| 560–899px | header stacks; New task stays reachable; filter scrolls horizontally | lanes stack vertically, full width | full-width overlay sheet; close/Esc returns to board | sheet near full width; footer sticky |
| < 560px | single column; actions wrap without overflow | one column; cards full width | full-width overlay | full-width sheet |

Use container/window media queries (`max-width`) only; keep all functionality at every breakpoint. No horizontal page scroll: horizontal scrolling is confined to the lane grid and the filter control.

### 3.9 Keyboard and accessibility

- Cards are focusable buttons; Enter/Space selects and opens the inspector; `aria-pressed` reflects selection. Card titles are accessible names with status/priority context.
- Filter is a group of buttons with `aria-pressed` (or a tablist); counts are included in the accessible label.
- New task: `role=dialog`, `aria-modal=true`, labelled by its heading; autofocus title; Escape closes; focus returns to the opener; no background interaction while open.
- Inspector: `<aside aria-label>` with a close button; Escape closes when no sheet is open; focus stays visible; errors use `role=alert`; success feedback is visible text, not color alone.
- Disclosure regions (`Assign…`, `Run in existing session…`, `Reject…`, `Activity`, `Cancel task…`) use native buttons/`<details>` with `aria-expanded` as appropriate; hidden content is not tab-reachable.
- Copy session id gives visible "Copied" feedback and an accessible status message; button labels contain the target context.
- Support browser text scaling (rem, flexible heights, wrapping); respect reduced motion.

### 3.10 Copy and terminology

Use the user's language (en / zh dictionaries). Keep status names consistent: Open / In progress / In review / Blocked / Done / Cancelled. Use "Run in new session" and "Run in existing session" for the two ways to start work; "Assign" is reservation only and must say so in its inline hint ("Assigning does not start the task; use Run or let the assigned session claim it."). Avoid unexplained "agent/session" wording in the primary flow; an inline hint explains that the ID is a DSH Session ID. Empty states are direct: "No tasks yet. Create a task to get started."

## 4. Acceptance criteria

1. Default view: **Active** filter selected; four lanes; no permanent new-task form; **New task** button opens a modal sheet; after create it selects the task and opens the inspector.
2. Opening/closing the inspector never wraps lanes onto a new row or reorders cards. At ≥1280px the board and inspector are stable side-by-side; below 1280px the inspector overlays.
3. Each task status shows one primary action per the table; existing-session, assignment, rejection reason, cancellation confirmation and activity are progressively disclosed.
4. Assigning supports **Unassigned** and can be undone; the “assign does not start” hint is visible; a human-assigned task cannot be “Run in new session”.
5. New task, inspector, filter, cards and disclosure controls are keyboard operable; Escape closes sheet/inspector; focus returns to the invoking control; errors use `role=alert`; copy has visible feedback.
6. At widths 1440, 1100, 800 and 560 the layout has no horizontal page scroll, no clipped titles/buttons, and all actions remain reachable.
7. `npm run check`, `npm test` and the conformance CLI stay green; locale dictionaries remain complete; client tests cover filter mapping, progressive action visibility helpers and focus/close helpers as practical without a browser.
8. L3 verification on DSH 0.4.1-alpha.1 Desktop (dark + light if practical): screenshot of board, new-task sheet, selected task with inspector, responsive/narrow behavior; record what was and was not actually observed.

## 5. Non-goals for this pass

Drag-and-drop between lanes, inline title editing, comments composer, search, multi-board management, session navigation from the board, and redesigning the sidebar are out of scope. This pass changes layout and interaction hierarchy, not the task protocol or API.
## 6. Implementation and verification status (2026-12-30)

Implemented in `packages/dsh-work/lib/client.js`; helper/source tests in `packages/dsh-work/test/client.test.mjs`; user guide in `packages/dsh-work/docs/DETAIL.md`.

- L1: `npm run check` passed; `npm test` passed **194/194** (17 client tests); `npm run test:conformance -- --reference` passed 16/16.
- L3, DSH 0.4.1-alpha.1 Desktop, dark theme, 1728×1084 window: the Active default shows four lanes (or the filter-aware empty state with **View completed**); Completed shows Done/Cancelled; opening the inspector keeps the lanes stable beside it instead of reflowing; the **New task** sheet opens with the title field focused, and Escape closes it and returns focus to **New task**; the task inspector shows Description, Run and the copied session id area as designed.
- Not verified in the live browser: widths 1100/800/560 and light theme (CSS breakpoints and tappable targets are covered by the design contract/source tests only); real screen-reader output, clipboard permission behavior, and the open/review/blocked action flows on a live task (primary action and progressive-disclosure helpers are covered by client tests).
## 7. Agent pool and selection (follow-up pass)

Status: implementation spec for the agent extension. Date: 2026-12-30. The host contract is in [DESIGN.md §7.5](DESIGN.md).

### 7.1 Environments and agents settings page

- Agent management lives inside the Work board plugin panel, following the Writing workbench tab pattern: the header keeps only **New task** on the Board tab, and a tab bar beneath it switches between **Board** and **Settings**. No DSH system Settings section is registered, and there is no modal or **Close agents** action; switching back to **Board** leaves Settings. The Work board header no longer has an Agents button; its subtitle points to the Settings tab.
- The Settings tab is organized into **Environments**, **Agents**, and **Available agents**. The Environments section lists built-in **Local** (This machine, Built-in, agent count, Scan) and remote SSH rows (name, Remote badge, id, SSH target and agent count, Scan/Edit/Delete with inline confirmation). Add/edit environment exposes id (immutable after save), display name, SSH host and optional SSH user/port. Saving an environment persists it, resynchronizes agents bound to it and automatically scans that environment; deleting an environment still used by agents is rejected with an inline error naming the agents. The Agents section lists every registered CLI agent with name, **environment badge**, id and a compact invocation summary; add/edit/delete use inline validation, a delete confirmation and success/error notices. The page loads state from `/dsh-work/api/state` and refreshes after mutations. No Agents button is shown in the Work board header actions.
- The agent add/edit form keeps connection and launch details out of the primary path. Main fields: id (immutable after save), display name, **Environment** select (Local or a configured SSH environment, showing its SSH target), and **Agent type** preset. Presets prefill the invocation: **Claude Code** (`claude -p`), **Codex CLI** (`codex exec --skip-git-repo-check -`), **Pi** (`pi -p --no-session`), **Kimi Code** (`/bin/sh -c 'exec kimi -p "$(cat)" --output-format text'`), **Custom command** (opens Advanced options for command and arguments). Editing an existing agent detects its preset (including absolute discovered command paths); a command/argument that matches no preset is shown as Custom. Connection kind/host/user/port come from the selected environment, not from the agent form.
- **Available agents** groups discovered entries by environment (Local and every configured SSH environment), showing each environment's name and SSH target. All environments are scanned automatically when Settings opens; each environment row and the section offer **Scan** / **Scan all**, and saving an environment scans it automatically. Each entry shows suggested name, environment badge and resolved executable path with one **Add** button; already configured entries (same environment+preset) are disabled as **Added**. Adding saves the entry immediately bound to that environment and refreshes the configured list; per-environment discovery errors and an action-level error are shown inline.
- **Advanced options** (native disclosure, collapsed by default) holds command, arguments (one per line), working directory and timeout in seconds. Working directory is explicitly optional: local agents default to the task workspace; remote agents default to the remote home directory. Editing command/arguments switches the preset to Custom; the timeout bounds one execution or review invocation (default 300).

### 7.2 Run with agent (execution)

- For an `open` task the actions area keeps its existing **Run in new session** / **Run in assigned session** primary and **Run in existing session…** secondary. When at least one registered agent is eligible, a second secondary action **Run with agent…** reveals a labelled agent select and a **Run with agent** button.
- Eligible agents follow the protocol claim rule: an unassigned task shows all agents; a task assigned to `agent:<id>` or to an agent name shows only that agent; a task assigned to a human shows none. Each select option is labelled with the agent name and its environment (e.g. `Pi (Local) · Local`, `Pi (vultr) · Vultr Test`). The select defaults to the task's saved `executeAgentId` when eligible, otherwise the first eligible agent. Disabled/busy states use the existing button conventions; failures appear in the dismissible `role=alert` banner.
- Starting calls `run-agent`. On success the task becomes `in_progress`, the notice names the agent, the inspector refreshes, and the Run section/copy control shows the protocol session id `agent:<id>`.

### 7.3 Review agents selection

  - The **Agent reviews** section is present when agents or reviews exist (execution records have their own **Agent executions** section). For non-terminal tasks with registered agents it includes a **Review agents** checklist (one checkbox per agent, name, environment badge and id). The checked set is the task's stored `reviewAgentIds` intersected with existing agents, or all agents when no stored selection exists. Toggling a checkbox applies optimistically, persists the new set through `set-task-agents`, and reverts on failure; while busy the checklist is disabled. Selecting all agents clears the explicit selection back to the default-all behavior; a manual **Run agent review** on a task with no stored selection runs all agents without pinning the current list.
- The hint says selected agents run automatically when the task enters review, and that reviews are advisory. When the explicit selection is empty, the hint explains that no automatic review will run and **Run agent review** is disabled; when the task is in `review` with a non-empty selection and no review running, **Run agent review** starts only the selected agents. Review history rendering, verdicts, output disclosure and trigger labels stay unchanged.

### 7.4 Agent executions

- When execution records exist, the inspector shows an **Agent executions** section (newest first): agent name, kind, status (Running/Completed/Blocked/Failed/Timed out/Cancelled), start/end time, summary or error/reason, and stdout in a native `<details>` disclosure labelled Output. Output and errors are untrusted text rendered as text. Polling updates a running execution while the panel is open; no new navigation or push channel is added.

### 7.5 Keyboard, errors, and states

- The agents checklist is a labelled group of native checkboxes; the agent select is a labelled native select. All new controls are keyboard operable, show busy/disabled state with `aria-busy` where applicable, and never rely on color alone. Existing focus-return, Escape, alert and notice patterns apply unchanged. The Settings tab lives inside the Work board panel; its form and discovery controls keep native focus order and labels.
- Empty states: no agents registered (the Work board hides the run-with-agent action and checklist and its subtitle points to the Settings tab; the Settings tab shows an Add agent call to action), no stored selection (all checked), explicit empty selection (none checked with a clear hint), task assigned to a human (no run-with-agent action), terminal task (no selection controls; reviews/executions history remains visible).

### 7.6 Acceptance criteria for this pass

1. The Work board panel exposes **Board** / **Settings** tabs (Writing workbench pattern); the Settings tab manages environments and agents, persists them to `board.json`, rejects invalid entries inline and confirms deletion, with no DSH system Settings section and no plugin Close button. Environments are configured separately (Local built-in plus remote SSH rows); saving one automatically scans it and updates bound agents; an environment in use cannot be deleted. The agent form selects an environment and preset (Claude Code, Codex CLI, Pi, Kimi Code, Custom), with command, arguments, working directory and timeout in Advanced options. Configured agents, run/review agent selectors and discovery groups show the environment; Available agents scans all configured environments automatically with one-click Add and Added state.
2. An open task with eligible agents offers **Run with agent…** with a filtered select and runs the selected agent; the task enters `in_progress`, the notice names the agent, and the execution record appears in the inspector.
3. The review checklist defaults to all agents, persists per-task selection, and empty selection disables both automatic review and **Run agent review**; a selected subset runs automatically on entering review and manually on demand.
4. Execution records show agent, status, summary/error and collapsible output; polling refreshes running records.
5. Existing DSH-session run, assign, accept/reject, unblock/cancel and edit flows are unchanged.
6. `npm run check`, `npm test` and the conformance CLI stay green; locale dictionaries remain complete; client source/helper tests cover the new payloads, eligibility filtering, selection mapping and locale keys. L3 records what was actually observed in the DSH GUI.

### 7.7 Implementation and verification status

Implemented in `packages/dsh-work/lib/{store,service,review,execute,discover,environments,index,client}.js`; tests in `execute.test.mjs`, `review.test.mjs`, `discover.test.mjs`, `environments.test.mjs` and `client.test.mjs`; user guide in `packages/dsh-work/docs/DETAIL.md`.

- L1/L2: `npm run check` passed (44 JS files); `npm test` passed **225/225**; `npm run test:conformance -- --reference` passed 16/16.
- L3, 2026-12-30, DSH 0.4.1-alpha.1 Desktop, dark theme (in-panel Settings pass): reloaded the Host via the plugin manager; the Work board header shows **Board** / **Settings** tabs in the plugin panel (no DSH system Settings section); the Settings tab added a remote agent from the **Claude Code** preset via **Advanced options** (SSH alias `vultr`, working directory `/tmp`, timeout `120`), saved it, then deleted it after switching back to **Board** validated it via **Run with agent…** over `ssh -o BatchMode=yes` with the automatic review returning `Pass`. The New task button is only rendered on the Board tab. Test board data was restored afterwards.
- L3 discovery pass: the Settings tab listed local **Claude Code / Codex CLI / Pi / Kimi Code** with resolved paths; scanning remote host `vultr` listed **Claude Code / Codex CLI / Pi** (no Kimi on that host); one-click Add created `local-pi` (`/Users/.../.local/bin/pi -p --no-session`), `local-kimi` (`/bin/sh -c 'exec .../kimi -p "$(cat)" --output-format text'`) and `vultr-claude` (remote host `vultr`), marking them Added. A task run with `local-pi` (with review selection narrowed to Pi) completed and passed automatic review; Pi used its configured DeepSeek V4.1 Flash default model (`deepseek-flash`). A separate task run with `local-kimi` completed, automatically reviewed with **Pass**, and was accepted to **Done**. Test board data was restored afterwards.
- L3 environment pass: Settings showed **Environments** (built-in Local plus remote environments derived from existing agents), **Agents** with environment badges, and per-environment **Available agents** groups. Adding environment **Vultr Test** (SSH host `vultr`) automatically scanned it and listed Claude Code / Codex CLI / Pi; one-click Add saved `vultr-pi` with `environmentId: vultr-test` and host `vultr`, and the environment row showed its agent count. Deleting that in-use environment was rejected inline with `environment is in use by agents: vultr-pi`. A temporary task showed Local/Vultr Test environment badges in the **Review agents** checklist and the **Run with agent** selector (`Pi (Local) · Local`, `Pi (vultr) · Vultr Test`). Test board data was restored afterwards.
- Not verified in the live browser for this pass: widths 1100/800/560 and light theme under the new environment sections, real screen-reader output, and clipboard permissions.
