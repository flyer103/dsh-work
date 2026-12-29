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

重启 DSH 让 Host 半部加载（或通过 **Plugins → Add plugin** 选择目录/包）。侧栏会出现 **Work board**。要求 DSH `^0.4.1-alpha.1`，DSH 运行时 Node >= 22。

## 一次完整流程

1. 在 **Work board** 创建任务（标题、描述、优先级、可选 workspace）。
2. 点击 **Run in new session**。Host 创建 DSH Session，用新的 run 与 lease token 认领任务，并向该 Session 排队 worker prompt。
3. worker 使用看板工具（`work_heartbeat`、`work_complete` 等）。完成后任务进入 **review**，不是 done。
4. 人在任务详情点击 **Accept** 或 **Reject**。Reject 会带原因把任务退回 `open`。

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
| `work_block` | 请求人工输入；任务进入 blocked |
| `work_fail` | 报告失败尝试；任务回到 open 并写入 `lastError` |
| `work_comment` | 追加评论，不改变状态 |

刻意没有 `work_accept`：验收只属于人类。工具 actor 只来自 DSH 执行上下文中的调用 agent；工具不接受 actor 参数。

## HTTP 路由

Client UI 使用三个 owner 路由：

| Method | Path | 作用 |
|---|---|---|
| GET | `/dsh-work/api/state` | `{ board, tasks, workspaces, serverTime }` |
| GET | `/dsh-work/api/task?taskId=...` | `{ task, runs, events }` |
| POST | `/dsh-work/api/action` | `create-task`、`assign-task`、`start-task`、`accept-task`、`reject-task`、`unblock-task`、`cancel-task`、`comment-task` |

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

数据存放在 `$DSH_HOME/dsh-work/board.json`（临时文件 + fsync + rename 原子写；损坏文件会被隔离在台账旁）。看板**不**存放在 Session 日志中；Session id 只是链接。单 Host 进程是唯一写者。

## 验证与边界

2026-12-29 在 DSH 0.4.1-alpha.1 Desktop 上验证：侧栏入口、主面板渲染、任务显示、**Run in new session**、真实 worker `work_heartbeat` + `work_complete`、UI 更新到 review、人工 **Accept** 到 done。仓库中的 Host/Client 测试覆盖路由、guard、派发、存储、状态转换与 bundle 注册。

已知边界（v0.1）：单 Host/单写者；JSON 台账；无多用户鉴权、远程 worker、多主机看板、worktree、自动派发循环、拆解、PR gate、任务删除或依赖编辑。不会把 Session 状态推断为完成；worker 必须调用终态工具，否则租约过期。DSH 仍为 alpha，UI/Session API 可能变化。

协议、一致性套件、设计记录与路线图见[仓库](https://github.com/flyer103/dsh-work)。MIT。
