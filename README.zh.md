# dsh-work

开放的 **Work Board Protocol v0.1**、可执行的**一致性测试套件**，以及一个**参考 DSH 插件**，共同补齐独立 agent session、harness 与主机之间缺失的任务协调层。

> 任务不是待办事项。它有租约、尝试、证据，以及一个人工决定。`idle` 不等于 `done`。

[English](README.md) | 中文

[![CI](https://github.com/flyer103/dsh-work/actions/workflows/test.yml/badge.svg)](https://github.com/flyer103/dsh-work/actions/workflows/test.yml)
[![Release](https://img.shields.io/github/v/release/flyer103/dsh-work)](https://github.com/flyer103/dsh-work/releases)
[![npm](https://img.shields.io/npm/v/@flyer103/dsh-work)](https://www.npmjs.com/package/@flyer103/dsh-work)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## 为什么做这个

DSH 已经有实际可用的积木：Agent Teams 是一棵 subagent 树内的共享任务 DAG；Timeline 是 Session 内的计划；Goals 驱动同一 Session 继续执行；Schedule 按时间投递 prompt。第三方看板插件各自定义任务、认领与唤醒语义。它们都还不是**跨 Session** 工作的共享、可测试契约。

`dsh-work` 把这份契约写清楚，并端到端证明它：

- **Task / Run / Lease / Event / Evidence**：持久状态，而不是 agent 自述。
- **明确终态**：worker `complete` 把任务移到 `review`；只有人类 `accept` 才进入 `done`。
- **租约与 fencing**：心跳、过期、旧 token 拒绝；过期 worker 不能覆盖更新的尝试。
- **依赖、CAS revision、事件历史、产物**：让看板可信的运行细节。
- **适配器驱动的一致性套件**：通过全部检查的实现可以声称兼容协议。

参考插件提供本地 DSH worker lane：任务可在新建或已有 Session 中启动，worker 拿到 lease token，看板等待 worker 显式调用 `work_complete` / `work_block` / `work_fail`，最后由人验收证据。

## 仓库布局：一个 repo，三个包

| 路径 | 包 | 作用 |
|---|---|---|
| [`spec/`](spec/work-board-protocol.md) | — | Work Board Protocol v0.1 规范 |
| [`packages/protocol/`](packages/protocol/README.md) | `@flyer103/work-board-protocol` | 常量、校验器、JSON Schema、内存参考板 |
| [`packages/conformance/`](packages/conformance/README.md) | `@flyer103/work-board-conformance` | 适配器契约、16 项套件、CLI |
| [`packages/dsh-work/`](packages/dsh-work/README.md) | `@flyer103/dsh-work` | 独立的 DSH Host + Client 插件 |

**结论：现阶段一个 repo、三个可独立发布的 npm 包。**

- 协议、套件与参考实现是同一产品的一条版本线；在 v0.1 契约仍快速演进时，放在一起避免跨 repo 漂移。
- conformance 依赖 protocol（workspace 依赖）；DSH 插件刻意**不**导入两者，是自包含的目录安装，也证明一致性测试与具体实现解耦。
- 只有在出现第二个独立维护的兼容实现、或第二种语言 SDK 时，才把 protocol 拆成独立 repo；插件已无导入耦合，所以拆分只是机械操作。现阶段不要按 npm 包拆 repo。

完整决策记录与共享契约见 [`docs/DESIGN.md`](docs/DESIGN.md)。

## 快速开始

要求：Node >= 20 跑测试（推荐 22/24）；零第三方运行时依赖；无 build step。

```bash
npm install
npm run check
npm test
npm run test:conformance -- --reference
```

对任意实现运行一致性测试：

```bash
npx work-board-conformance --adapter ./my-board-adapter.mjs --json
```

适配器接口和 16 项检查见[规范](spec/work-board-protocol.md)与 [`packages/conformance`](packages/conformance/README.md)。

## 参考插件：`@flyer103/dsh-work`

从 npm 安装进正在运行的 DSH profile：

```bash
dsh plugin --profile desktop add @flyer103/dsh-work
```

或者直接安装当前 checkout：

```bash
dsh plugin --profile desktop add link:/absolute/path/to/dsh-work/packages/dsh-work
```

添加 bundle 后重启 DSH（或在 **Plugins → Add plugin** 中选择 `packages/dsh-work` 目录）。侧栏会出现 **Work board**。

一次完整流程：

1. 创建任务；或者由 agent 用 `work_create` 创建。
2. 在新 Session（或 assignee 匹配的已有 Session）中运行。Host 创建/使用 Session、认领任务，并把 run id 与 lease token 放进 worker prompt。
3. worker 使用 `work_list`、`work_get`、`work_claim`、`work_heartbeat`、`work_complete`、`work_block`、`work_fail`、`work_comment`。
4. 任务进入 **review**；人在看板里 **Accept** 或 **Reject**。agent 不能验收，也不存在 `work_accept` 工具。

人可以在任务详情中通过 **编辑任务…** 修改非终态任务的标题、描述、优先级、工作区和依赖。对应的 `update-task` 操作仅限人工，并会追加包含变更字段的 `task.updated` 事件。

任何 agent Session 都可以用 `work_claim` 自主认领未分配且依赖已满足的 open 任务。分配给某个 agent/session id 的任务只能由该 id 认领。

### Host 配置

bundle row 的可选配置：

| 字段 | 默认 | 含义 |
|---|---|---|
| `dataDir` | `$DSH_HOME/dsh-work` | `board.json` 所在目录 |
| `leaseSeconds` | `300` | 新 run 的默认租约 |
| `sweepMs` | `5000` | 租约扫描间隔 |
| `promptTimeoutMs` | `60000` | 投递 prompt 的超时 |
| `boardName` | `Work Board` | UI 显示名 |
| `reviewAgents` | `[]` | 任务进入 review 时执行的本地/远程 CLI 评审 agent |

评审 Agent 可以在 `reviewAgents` 中配置（作为初始种子），也可以直接在 Work board 的 **评审 Agent** 对话框里增删改（持久化到 `board.json`，立即生效）。任务进入 **review** 后会自动通过 stdin 传入评审 prompt，执行配置的本地命令或远程 `ssh` 命令；任务详情也提供 **Run agent review** 按钮。评审仅作建议：独立于协议 Task/Run/Event 存储，不阻断人工 Accept/Reject。配置格式与输出标记见 [插件 README](packages/dsh-work/README.zh.md)。

HTTP 路由位于 `/dsh-work/api/*`，要求 `x-dsh-work: 1`；POST 要求 `application/json`、同源、请求体 ≤1 MiB。DSH 插件路由不受 DSH 自身认证保护；对外暴露 Host 前先读规范的安全章节。

## 验证（实际运行记录）

L1（2026-12-30，本 checkout，Node 26.15.1）：`npm run check` 全部 JS 通过；`npm test` **194/194** 通过；`npm run test:conformance -- --reference` **16/16** 通过。套件对插件 `WorkBoardService`（内存与 `FileStore`）同样通过。

L2：Host 测试覆盖路由 guard、action 形状、fake `sessionController` 派发与 prompt 失败恢复；本地 Node HTTP 冒烟覆盖真实请求流。插件已通过 plugin manager 安装进运行中的 DSH 0.4.1-alpha.1 `desktop` profile（`application: applied`）。

L3（2026-12-29，DSH 0.4.1-alpha.1 Desktop）：侧栏 **Work board** 与主面板正常渲染；通过 `work_create` 创建的任务出现；点击 **Run in new session** 创建 Session `session-5b4b1c55-b45f-499c-a29f-d43799652708`，任务进入 `in_progress`；worker 实际调用 `work_heartbeat` 与 `work_complete`（带 summary/evidence）；看板进入 `review` 并显示结果；点击 **Accept** 进入 `done`，`acceptedBy: human/local-owner`。事件日志为 `task.created → task.claimed → run.heartbeat → run.completed → task.accepted`。

**未验证项：** 通过真实 UI 触发租约过期、多个 worker 并发、UI 的已有 Session 流程（Host 测试覆盖，未走真实会话）、多 profile/多主机、非 owner 的 Remote 访问，以及上述路径之外的浏览器输入。原始 `curl` 请求插件路由返回 `401`（DSH Web 认证先于插件 guard）；在已认证的浏览器 UI 中正常。DSH 本身仍是 alpha，UI/Session API 可能变化。

## v0.1 边界（明确的非目标）

- 单 Host 进程、单 JSON 台账、单写者。无跨进程锁、无分布式存储。
- 无多用户鉴权/RBAC、无远程 worker 池、无多主机看板。
- 无 worktree 创建、无自动派发循环、无自动拆解、无 PR 验收 gate。
- 参考插件的 HTTP API 面向 owner；agent 操作通过 DSH tools 暴露，不通过 HTTP。它不是加固服务。
- v0.1 支持创建、更新（标题/描述/优先级/工作区/依赖）、领取、完成与取消任务，但没有任务删除操作。
- Agent Teams/Timeline 互操作属于后续工作；目前仍是独立模型。

## 路线图

下一步按价值排序：与原生 Agent Teams/Timeline 导入导出；SQLite/持久化存储；带 WIP 上限的自动派发/拉取队列；worktree 隔离；跨 harness 与远程 worker 适配；第二个独立实现与公开的一致性实现列表。理由见 [`docs/DESIGN.md`](docs/DESIGN.md)。

## 贡献与许可

欢迎 issue 与一致性适配器。提交前运行 `npm run check`、`npm test`、`npm run test:conformance -- --reference`；请阅读 [Agent 说明](AGENTS.md) 与规范。

MIT，见 [LICENSE](LICENSE)。
