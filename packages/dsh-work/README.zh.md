# @flyer103/dsh-work

**Work Board Protocol v0.1** 的 DeepSeek Harness 参考插件：持久任务板、显式 run 与租约、Session 派发、证据与人工验收。

本包完全独立：不导入 `@deepseek-ai/*`、不导入其他 `@flyer103/*` 包、无运行时依赖、无 build step。规范语义见仓库的 [`spec/work-board-protocol.md`](https://github.com/flyer103/dsh-work/blob/main/spec/work-board-protocol.md)。

## 安装

```bash
dsh plugin --profile desktop add @flyer103/dsh-work
```

从 [dsh-work 仓库](https://github.com/flyer103/dsh-work) checkout 安装：

```bash
dsh plugin --profile desktop add link:/absolute/path/to/dsh-work/packages/dsh-work
```

重启 DSH 让 Host 半部加载（或通过 **Plugins → Add plugin** 选择目录/包）。侧栏会出现 **Work board**。要求 DSH `>=0.4.0-0 <0.5.0-0`，DSH 运行时 Node >= 22。

## 一次完整流程

1. 在 **Work board** 创建任务（标题、描述、优先级、可选 workspace）。
2. 点击 **Run in new session**。Host 创建 DSH Session，用新的 run 与 lease token 认领任务，并向该 Session 排队 worker prompt。
3. worker 使用看板工具（`work_heartbeat`、`work_complete` 等）。完成后任务进入 **review**，不是 done。
4. 人在任务详情点击 **Accept** 或 **Reject**。Reject 会记录原因，并由 Host 把原 Session 带着该原因和上次结果摘要重新派发。
5. worker 调用 `work_block` 后，详情会显示原因和可选的结构化问题。**回答并继续** 会记录回答、解除阻塞，并把任务交回原 Session（原 Session 已不存在时，用同一 workspace 新建 Session）。

已添加 CLI agent 后，open 任务可改用 **使用 Agent 运行…**；每个任务可选择哪些 **评审 Agent** 在进入 **review** 时自动运行，也可点击 **发起智能体评审** 手动只运行选中项。评审结论仅作参考，不会阻断 Accept/Reject。详见 [Agent 池：执行与评审](#agent-池执行与评审)。

也可输入已有 Session id 并点击 **Run in session**；任务必须未分配或分配给该 Session id。任何 agent Session 也可用 `work_claim` 自主认领未分配且依赖已满足的 open 任务。

## Agent 工具

| 工具 | 作用 |
|---|---|
| `work_create` | 创建任务；actor 是调用 Session |
| `work_list` | 列出公开任务，新到旧，可按状态/assignee 过滤 |
| `work_get` | 读取单个任务及公开 runs/events |
| `work_claim` | 认领未分配或匹配的 open 任务；返回 lease token |
| `work_heartbeat` | 延长 active run 租约 |
| `work_complete` | 带 summary、可选 evidence/artifacts 结束；任务进入 review |
| `work_block` | 请求人工输入；任务进入 blocked。可选 `question`：`{ text, options: [{ label, tradeoff }], recommended? }` |
| `work_fail` | 报告失败尝试；任务回到 open 并写入 `lastError` |
| `work_comment` | 追加评论，不改变状态 |

刻意没有 `work_accept`：验收只属于人类。工具 actor 只来自 DSH 执行上下文中的调用 agent；工具不接受 actor 参数。

## HTTP 路由

Client UI 使用三个 owner 路由：

| Method | Path | 作用 |
|---|---|---|
| GET | `/dsh-work/api/state` | `{ board, tasks, workspaces, serverTime, agents, taskAgents, reviews, executions }` |
| GET | `/dsh-work/api/task?taskId=...` | `{ task, runs, events, reviews, executions, taskAgents }` |
| POST | `/dsh-work/api/action` | `create-task`、`assign-task`、`update-task`、`start-task`、`run-agent`、`accept-task`、`reject-task`、`unblock-task`、`answer-block`、`cancel-task`、`comment-task`、`run-review`、`set-task-agents`、`save-agent`、`delete-agent`；旧 `save-reviewer`/`delete-reviewer` 仍作为别名接受 |

所有请求要求 `x-dsh-work: 1`；POST 要求 `content-type: application/json`、存在 Origin 时与 Host 同源、请求体 ≤1 MiB。这些是 CSRF/本地进程护栏，**不是**用户认证；DSH 自身的 Web 认证先执行，插件路由不受其覆盖。不要在不可信网络上暴露 DSH Host；威胁模型见规范。

## 配置

bundle row 可选配置：

| 字段 | 默认 | 含义 |
|---|---|---|
| `dataDir` | `$DSH_HOME/dsh-work` | `board.json` 所在目录 |
| `leaseSeconds` | `300` | 默认租约时长 |
| `sweepMs` | `5000` | 租约扫描间隔 |
| `promptTimeoutMs` | `60000` | prompt 投递超时 |
| `boardName` | `Work Board` | 看板标题 |
| `environments` | `[]` | 用于发现和提供 Agent 连接信息的远程 SSH 环境 |
| `agents`（兼容旧 `reviewAgents`） | `[]` | 可用于执行与评审的本地/远程 CLI agent |

### Agent 池：执行与评审

`environments` 声明远程 SSH 环境（`{ id, name?, kind: 'remote', host, user?, port? }`）；本机环境 Local（`id: local`）内置，不可编辑或删除。Agent 通过 `environmentId` 引用环境。本地 agent 在 Host 所在机器运行；远程 agent 使用环境的 host/user/port 通过系统 `ssh`（`BatchMode=yes`，密钥认证）运行命令。每个 agent 的字段为 `{ id, name?, kind: 'local'|'remote', environmentId?, command, args?, cwd?, timeoutSeconds?, host?, user?, port? }`；`timeoutSeconds`（默认 `300`）限定单次执行或评审的时长。无效条目会被跳过并告警。缺少 `environmentId` 的旧 agent 会在加载时迁移：本地绑定到 Local，远程复用匹配环境或生成 `ssh-<host>` 环境。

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

也可以在 Work board 面板的 **设置** 页签中管理环境与 Agent（参考 Writing workbench 的做法，面板提供 **看板 / 设置** 页签；没有 DSH 系统 Settings 分区，也没有插件自有弹窗或 “Close agents”）。**环境管理** 列出内置 Local 与已配置 SSH 环境，显示 Agent 数并提供扫描、编辑、删除；环境表单包含不可修改的 ID、显示名称、SSH Host 与可选 SSH 用户/端口。保存环境会持久化、同步绑定到该环境的 Agent，并自动扫描；删除仍被 Agent 使用的环境会被拒绝。**Agent 管理** 列出已配置 Agent 及其环境标签，支持增删改；表单选择运行环境（连接信息来自环境）、Agent 预置（Claude Code `claude -p`、Codex CLI `codex exec --skip-git-repo-check -`、Pi `pi -p --no-session`、Kimi Code `/bin/sh -c 'exec kimi -p "$(cat)" --output-format text'` 或自定义命令）以及默认折叠的“高级选项”（command、参数、工作目录、超时）。**可用 Agent** 按环境分组已知 CLI（`discover-agents` owner 操作，远程探测使用 `ssh -o BatchMode=yes` 与环境中的用户/端口），打开设置时自动扫描全部环境，支持一键添加与“已添加”状态。任务中的 Agent 选择器与评审/执行历史也显示环境名称。工作目录可选（本地 Agent 默认任务工作空间，远程 Agent 默认远端 home）。UI 修改保存在 `board.json` 的 `agents` 与 `environments` 字段，对新的执行与评审立即生效；进行中的进程沿用启动时快照。bundle 的 `agents`/`environments` 配置在第一次 UI 保存前作为种子；之后以看板列表为准（包括显式空 Agent 列表）。旧版顶层 `reviewers` 在 `agents` 缺失时作为 `agents` 读入，缺少 `environmentId` 的旧 Agent 会在加载时迁移。`command`/`args` 是受信任配置，绝不由任务文本拼接；任务内容只通过 stdin 传入。输出视为不可信数据，仅按文本渲染。

**执行。** open 任务的 **使用 Agent 运行…** 可选择符合条件的已注册 agent（未分配任务可选任意 agent；已分配给 agent/session 的任务只接受匹配的 `agent:<id>` 或 agent 名称）。Host 以 actor `{ kind: 'agent', id: 'agent:' + agent.id, name: agent.name }` 调用 `claimTask`，把 worker prompt 写到 stdin，每 `max(1000, floor(leaseMs / 3))` ms 自动心跳，并解析输出标记：

```text
WORK_STATUS: complete|blocked|failed
WORK_SUMMARY: <one-line summary>
WORK_EVIDENCE: <one line>            (zero or more)
WORK_ARTIFACTS: <path> | <label>     (zero or more)
WORK_REASON: <one-line reason>       (when blocked)
WORK_ERROR: <one-line error>         (when failed)
```

`complete` 且带 summary 使任务进入 `review`；`blocked` 使任务进入 `blocked`；`failed`、非零退出、启动失败、超时、缺少/非法标记或 `complete` 无 summary 都调用 `failTask`，任务回到 `open` 并写入 `lastError`。标记从完整 stdout 流式解析，因此冗长日志之后的尾部标记不会丢失；保存的 `output` 与评审输出保留前 20000 字符。取消任务或租约丢失会杀掉进程并关闭执行记录。Host 重启时，仍在 running 的执行记录会通过 `failTask`（`execution interrupted by host restart`）释放活动 run，使任务回到 `open`；若恢复时钟下租约已过期，则先走正常惰性过期，任务记录 `lease expired`。本地 `cwd` 取 `agent.cwd || task.workspace.cwd`；远程 `cwd` 是远程机器上的 `agent.cwd`（不翻译本地工作区路径）。执行记录保存在顶层 `executions`，仅作补充元数据（agent、状态、summary、evidence、artifacts、输出、错误、时间戳），不直接修改协议 Task/Run/Event，已关闭的记录不会被重新打开。

**评审。** 若任务保存了显式 `reviewAgentIds`，进入 `review` 时只启动这些 agent；未保存选择时启动全部已注册 agent；显式空选择跳过自动评审。**发起智能体评审** 只运行并保存当前选中的子集。任务的第一次 run 开始时，Host 会把执行工作区当时的 `HEAD` 记为该任务的交付基线，并在返工或解除阻塞后的后续 run 中继续使用该基线。若执行工作区是 git 仓库，评审会记录交付的分支和 commit SHA，并把只读的 `base..HEAD` patch（`git log --oneline`、`git diff --stat`、`git diff`，以及未提交变更和未跟踪文件）附在 prompt 中，使包括另一份检出上的远程评审在内的每个评审者都评审整次交付，而不只是最后一个 commit。未跟踪文件用 `git ls-files --others --exclude-standard -z --full-name` 列出，并从仓库根目录读取。符号链接只标记为 `symlink`，不会跟随读取；单个无法读取的未跟踪文件记为 `not attached`，不会让整次评审失败。评审者不会被要求 fetch 或 checkout。非 git 任务（文档等）保持原来的 prompt。没有记录基线的旧 run 会回退到与 `origin/HEAD`、`origin/main` 或 `origin/master` 的 merge-base。若 `base..HEAD` 为空且没有未提交或未跟踪变更，评审仍会进行，prompt 中会写明 `No code changes in this delivery (base..HEAD empty, no uncommitted or untracked changes)`，由评审者根据文字结果判断。若 Host 无法提供交付版本或解析该基线，评审记为 **无法评审** 并显示原因，不会当作失败。评审 prompt 通过 stdin 传入，agent 需在输出末尾给出：

```text
REVIEW_VERDICT: pass|fail|unavailable
REVIEW_SUMMARY: <one-line summary>
```

缺少标记时 verdict 为 `unknown`；非零退出为 `failed`；超过 `timeoutSeconds` 为 `timeout`。`unavailable` 表示评审者无法访问或评估交付成果。标记从完整 stdout 流式解析；保存的 stdout（最多 20000 字符）与摘要写入 `board.json` 的 `reviews`，并展示在任务详情。评审记录仍独立于协议的 Task/Run/Event。`pass`、`unknown`、`unavailable`、超时或进程错误不改动任务。已完成的 `fail` 按驳回处理：Host 以 system actor 记录 `task.rejected` 和评审摘要，并把原 Session 带着评审摘要和完整输出重新派发。进入 `done` 仍须人工验收。自动返工最多 3 次尝试，之后任务保持 `open` 并分配给人工，标记为需要人工决定。

**任务级选择。** `taskAgents` 以任务 ID 为键保存 `{ executeAgentId?, reviewAgentIds? }`。它是插件元数据，不是协议字段：不改变任务状态、revision、`updatedAt` 或事件。`executeAgentId` 只是 UI 默认选中项，不会启动任务或占用 assignee。已删除 agent 的 id 在解析选择时被忽略；删除 agent 不会取消进行中的执行或评审。

数据存放在 `$DSH_HOME/dsh-work/board.json`（临时文件 + fsync + rename 原子写；损坏文件会被隔离在台账旁）。看板**不**存放在 Session 日志中；Session id 只是链接。单 Host 进程是唯一写者。

## 验证与边界

2026-12-29 在 DSH 0.4.1-alpha.1 Desktop 上验证：侧栏入口、主面板渲染、任务显示、**Run in new session**、真实 worker `work_heartbeat` + `work_complete`、UI 更新到 review、人工 **Accept** 到 done。2026-12-30 在 DSH 0.4.1-alpha.1 Desktop 上验证 Agent 池与面板内设置：Work board 头部显示 **看板 / 设置** 页签（没有 DSH 系统 Settings 分区）；在设置页签用 **Claude Code** 预置和“高级选项”添加远程 Claude agent（SSH 别名 `vultr`、工作目录 `/tmp`、超时 `120`），保存并带确认地删除；**使用 Agent 运行…** 通过 `ssh -o BatchMode=yes` 执行（`completed` 执行记录），自动触发的评审返回 `REVIEW_VERDICT: pass`（`Automatic`，`Completed`）。同一会话中较早还验证了本地 Node 执行与任务级评审选择（仅选中 agent 自动运行、手动评审运行子集、显式空选择跳过自动评审）。还验证了 Agent 发现：本机列出 **Claude Code / Codex CLI / Pi / Kimi Code**，远程 `vultr` 列出 **Claude Code / Codex CLI / Pi**，一键添加创建 `local-pi`、`local-kimi`、`vultr-claude`；用 `local-pi` 执行任务成功并通过自动评审，Pi 使用已配置的 DeepSeek V4.1 Flash 默认模型（`deepseek-flash`）。另用 `local-kimi` 执行任务成功，自动评审 `Pass`，并人工 `Accept` 到 `done`。环境管理也已验证：已有远程 agent 迁移到派生的 SSH 环境；新增 **Vultr Test**（SSH Host `vultr`）后自动扫描出 Claude Code / Codex CLI / Pi，一键添加保存绑定到 `vultr-test` 的 `vultr-pi`，删除使用中的环境被拒绝，任务选择器显示 Local / Vultr Test 环境标签；测试后已恢复测试前看板数据。

已知边界（v0.1）：单 Host/单写者；JSON 台账；无多用户鉴权、分布式远程 worker 池、多主机看板、worktree、拉取式自动派发、拆解、PR gate 或任务删除。阻塞/驳回/评审失败后的返工是 Host 策略，上限为 3 次尝试。不会把 Session 状态推断为完成；worker 必须调用终态工具，否则租约过期。CLI 执行依靠协议 claim 与单 run 单 agent（同一任务不能并行多个 agent）；远程进程可能在 Host 崩溃后继续存活；执行超时使用 agent 的单一 `timeoutSeconds`（长任务请调大）。智能体评审仅作建议，使用本地进程或 `ssh`（无 HTTP agent 协议、重试、quorum 或门禁），评审输出保存在看板文件中。DSH 仍为 alpha，UI/Session API 可能变化。

协议、一致性套件、设计记录与路线图见[仓库](https://github.com/flyer103/dsh-work)。MIT。
