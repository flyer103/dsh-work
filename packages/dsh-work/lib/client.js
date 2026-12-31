window.__ModuleLoader__.load({
  id: '@flyer103/dsh-work',
  factory: function (require) {
    const module = { exports: {} }
    const exports = module.exports
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-work'
    const PANEL_ID = 'dsh-work'
    const STYLE_ID = 'dsh-work-style'
    const API_STATE = '/dsh-work/api/state'
    const API_TASK = '/dsh-work/api/task'
    const API_ACTION = '/dsh-work/api/action'
    const GUARD_HEADERS = { 'x-dsh-work': '1' }
    const POLL_MS = 3000
    const MAX_EVENTS = 30
    const STATUSES = ['open', 'in_progress', 'review', 'blocked', 'done', 'cancelled']
    const PRIORITIES = ['low', 'normal', 'high', 'urgent']
    const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 }
    const RUN_STATUSES = ['running', 'completed', 'blocked', 'failed', 'expired', 'cancelled']
    const ACTIONS_BY_STATUS = {
      open: ['run-new', 'run-session', 'edit', 'assign', 'cancel'],
      in_progress: ['edit', 'cancel'],
      review: ['accept', 'reject', 'edit'],
      blocked: ['unblock', 'edit', 'cancel'],
      done: [],
      cancelled: [],
    }
    const FILTERS = ['active', 'completed', 'all']
    const FILTER_STATUSES = {
      active: ['blocked', 'review', 'open', 'in_progress'],
      completed: ['done', 'cancelled'],
      all: ['open', 'in_progress', 'review', 'blocked', 'done', 'cancelled'],
    }
    const FILTER_AFTER_ACTION = {
      create: 'active',
      'run-new': 'active',
      'run-assigned': 'active',
      'run-session': 'active',
      start: 'active',
      assign: null,
      edit: null,
      accept: 'completed',
      reject: 'active',
      unblock: 'active',
      cancel: 'completed',
    }

    const EN = {
      panel: 'Work board',
      tab: {
        board: 'Board',
        settings: 'Settings',
      },
      eyebrow: 'DSH Work',
      title: 'Work board',
      subtitle: 'Coordinate tasks, sessions, leases, and human acceptance on one board. Manage CLI agents in the Settings tab.',
      loading: 'Reading the board…',
      retry: 'Try again',
      dismiss: 'Dismiss',
      filter: {
        label: 'Task filters',
        active: 'Active',
        completed: 'Completed',
        all: 'All',
        accessible: '{label}, {count} tasks',
      },
      empty: {
        title: 'No tasks yet',
        body: 'Create a task to get started.',
        cta: 'New task',
        active: {
          title: 'No active tasks',
          body: 'Everything on the board is completed or cancelled.',
          cta: 'View completed',
        },
        completed: {
          title: 'No completed tasks yet',
          body: 'Accepted and cancelled tasks will appear here.',
          cta: 'View active',
        },
      },
      error: {
        load: 'Could not read the board',
        unknown: 'Something went wrong.',
      },
      status: {
        open: 'Open',
        in_progress: 'In progress',
        review: 'In review',
        blocked: 'Blocked',
        done: 'Done',
        cancelled: 'Cancelled',
      },
      stats: {
        total: 'All tasks',
      },
      lane: {
        empty: 'No tasks',
      },
      priority: {
        low: 'Low',
        normal: 'Normal',
        high: 'High',
        urgent: 'Urgent',
      },
      card: {
        assignee: 'Assignee',
        attempts: 'Attempts',
        session: 'Session',
        selected: 'Selected',
        accessible: '{title}. {status}. Priority: {priority}',
        attemptN: 'Attempt {n}',
        snippetQuestion: 'Question: ',
        snippetRejected: 'Rejected: ',
        unavailable: 'Unable to review',
      },
      assignee: {
        unassigned: 'Unassigned',
        kind: {
          agent: 'Agent',
          session: 'Session',
          human: 'Human',
          system: 'System',
        },
      },
      form: {
        heading: 'New task',
        titleLabel: 'Title',
        titlePlaceholder: 'What needs to be done?',
        titleRequired: 'Enter a title for the task.',
        descriptionLabel: 'Description',
        descriptionPlaceholder: 'Context, acceptance criteria, links…',
        priorityLabel: 'Priority',
        workspaceLabel: 'Workspace (optional)',
        workspaceNone: 'No workspace',
        create: 'Create task',
        creating: 'Creating…',
        cancel: 'Cancel',
      },
      detail: {
        title: 'Task details',
        close: 'Close task details',
        loading: 'Reading the task…',
        error: 'Could not read this task',
        id: 'Task id',
        revision: 'Revision',
        workspace: 'Workspace',
        created: 'Created',
        updated: 'Updated',
        none: 'None',
        description: 'Description',
        noDescription: 'No description.',
        session: 'Session',
        noSession: 'No session yet.',
        copy: 'Copy',
        copied: 'Copied',
        copyFailed: 'Copy failed',
        copySession: 'Copy session id',
        copiedLabel: 'Session id copied',
        lastError: 'Last error',
        run: 'Run',
        noRun: 'No runs yet.',
        activeRun: 'Active run',
        lastRun: 'Last run',
        runId: 'Run id',
        runStatus: 'Status',
        runActor: 'Actor',
        started: 'Started',
        ended: 'Ended',
        leaseExpires: 'Lease expires',
        attempts: 'Attempts',
        runs: 'Run history',
        result: 'Result',
        noResult: 'No result yet.',
        summary: 'Summary',
        completed: 'Completed',
        acceptedBy: 'Accepted by',
        acceptedAt: 'Accepted at',
        rejectionReason: 'Rejection reason',
        evidence: 'Evidence',
        noEvidence: 'No evidence.',
        artifacts: 'Artifacts',
        noArtifacts: 'No artifacts.',
        events: 'Events',
        noEvents: 'No events yet.',
        eventsMore: 'Showing the latest {shown} of {total} events.',
        activity: 'Activity',
        activitySummary: 'Activity, {count} events',
        context: 'Task description and run info',
        noActions: 'No actions are available in this state.',
        showMore: 'Show more',
        showLess: 'Show less',
      },
      run: {
        status: {
          running: 'Running',
          completed: 'Completed',
          blocked: 'Blocked',
          failed: 'Failed',
          expired: 'Expired',
          cancelled: 'Cancelled',
        },
      },
      review: {
        title: 'Agent reviews',
        empty: 'No agent reviews yet.',
        hint: 'Reviews are advisory and do not block acceptance.',
        run: 'Run agent review',
        started: 'Agent review started.',
        output: 'Output',
        selectionLabel: 'Review agents',
        selectionSummary: 'Review agents: {count} selected',
        selectionHint: 'Selected agents run automatically when this task enters review. Reviews are advisory.',
        selectionEmpty: 'No review agents selected. Automatic review is skipped and manual review is disabled until you select at least one.',
        selectionSaved: 'Review agents updated.',
        kind: {
          local: 'Local',
          remote: 'Remote',
        },
        status: {
          running: 'Running',
          completed: 'Completed',
          failed: 'Failed',
          timeout: 'Timed out',
          cancelled: 'Cancelled',
          unavailable: 'Unable to review',
        },
        verdict: {
          pass: 'Pass',
          fail: 'Fail',
          unknown: 'No verdict',
          unavailable: 'Unable to review',
        },
        delivery: 'Delivered revision',
        unavailableReason: 'Unable to review',
        reason: {
          commitMissing: 'Delivered commit is missing',
          revisionUnavailable: 'Delivered revision is unavailable',
          baseMissing: 'Delivery base is missing',
          recordedBase: 'Recorded delivery base is unavailable',
          workspaceMissing: 'Executor workspace is missing',
          gitUnreadable: 'Could not read the executor git workspace',
          patchFailed: 'Could not generate the delivered patch',
          patchTooLarge: 'Delivered diff is too large to attach',
          remoteHostMissing: 'Remote executor is missing SSH host details',
          captureFailed: 'Could not capture the delivered revision',
          notWorkTree: 'Recorded delivery base exists but the workspace is not a git work tree',
          recordedBaseUnread: 'so the recorded delivery base cannot be read',
          revisionUnread: 'so the delivered revision cannot be read',
          noRecordedBase: 'no recorded run base and origin/HEAD, origin/main, or origin/master could not be resolved',
          mergeBaseUnresolved: 'did not resolve to a commit SHA',
          mergeBaseFailed: 'could not compute merge-base',
          repoRoot: 'Could not resolve the git repository root',
        },
        trigger: {
          auto: 'Automatic',
          manual: 'Manual',
        },
      },
      environments: {
        title: 'Environments',
        hint: 'Configure where agents run. Local is this machine; add SSH environments, then scan their known CLI agents automatically.',
        loading: 'Reading environments…',
        add: 'Add environment',
        edit: 'Edit',
        delete: 'Delete',
        confirmDelete: 'Confirm delete',
        keep: 'Keep',
        builtin: 'Built-in',
        idLabel: 'Environment id',
        idHint: 'Unique id; cannot be changed after saving.',
        nameLabel: 'Display name',
        hostLabel: 'SSH host',
        hostHint: 'SSH config alias or hostname; key-based auth (BatchMode=yes).',
        hostRequired: 'Enter an SSH host.',
        userLabel: 'SSH user (optional)',
        portLabel: 'SSH port (optional)',
        portInvalid: 'Enter an SSH port between 1 and 65535.',
        localMachine: 'This machine',
        scan: 'Scan',
        scanning: 'Scanning…',
        scanAll: 'Scan all',
        agentCount: 'Agents: {count}',
        saved: 'Environment saved. Scanning for agents…',
        deleted: 'Environment deleted.',
        idRequired: 'Enter an environment id.',
        inUse: 'Delete its agents before removing this environment.',
        save: 'Save environment',
        saving: 'Saving…',
      },
      agents: {
        title: 'Agents',
        hint: 'Bind each CLI agent to an environment, then use it to execute tasks and review results. Changes apply to new runs immediately.',
        loading: 'Reading agents…',
        empty: 'No agents configured.',
        add: 'Add agent',
        edit: 'Edit',
        delete: 'Delete',
        confirmDelete: 'Confirm delete',
        keep: 'Keep',
        idLabel: 'Agent id',
        idHint: 'Unique id; cannot be changed after saving.',
        nameLabel: 'Display name',
        environmentLabel: 'Environment',
        environmentHint: 'The agent runs in this environment; SSH connection details come from the environment configuration.',
        environmentRequired: 'Choose an environment.',
        presetLabel: 'Agent type',
        presetHint: 'Presets fill the command and arguments. Choose Custom command to enter your own.',
        preset: {
          claude: 'Claude Code',
          codex: 'Codex CLI',
          pi: 'Pi',
          kimi: 'Kimi Code',
          custom: 'Custom command',
        },
        commandLabel: 'Command',
        commandHint: 'Executable in the selected environment.',
        argsLabel: 'Arguments (one per line)',
        cwdLabel: 'Working directory (optional)',
        cwdHint: 'Local agents default to the task workspace directory; remote agents default to the remote home directory.',
        timeoutLabel: 'Timeout in seconds',
        timeoutHint: 'Maximum time for one execution or review run (default 300).',
        advancedOpen: 'Advanced options',
        advancedHint: 'Command, arguments, working directory and timeout. Working directory is optional: local agents default to the task workspace, remote agents to the remote home directory.',
        availableTitle: 'Available agents',
        availableHint: 'Agents detected in each configured environment. Add one with a click; details remain editable.',
        availableNone: 'No known agent CLI found in this environment.',
        scan: 'Scan',
        scanning: 'Scanning…',
        addDiscovered: 'Add',
        added: 'Added',
        save: 'Save agent',
        saving: 'Saving…',
        cancel: 'Cancel',
        idRequired: 'Enter an agent id.',
        commandRequired: 'Enter a command.',
        saved: 'Agent saved.',
        deleted: 'Agent deleted.',
      },
      execution: {
        title: 'Agent executions',
        output: 'Output',
        status: {
          running: 'Running',
          completed: 'Completed',
          blocked: 'Blocked',
          failed: 'Failed',
          timeout: 'Timed out',
          cancelled: 'Cancelled',
        },
      },
      event: {
        'task.created': 'Created',
        'task.assigned': 'Assigned',
        'task.updated': 'Updated',
        'task.commented': 'Commented',
        'task.claimed': 'Claimed',
        'run.heartbeat': 'Heartbeat',
        'run.completed': 'Run completed',
        'run.blocked': 'Run blocked',
        'run.failed': 'Run failed',
        'run.expired': 'Lease expired',
        'task.accepted': 'Accepted',
        'task.rejected': 'Rejected',
        'task.unblocked': 'Unblocked',
        'task.cancelled': 'Cancelled',
      },
      actions: {
        heading: 'Actions',
        more: 'More actions',
      },
      action: {
        newSession: 'Run in new session',
        assignedSession: 'Run in assigned session',
        runExistingOpen: 'Run in existing session…',
        sessionInputLabel: 'Existing session id',
        sessionInputPlaceholder: 'session-…',
        sessionHint: 'Use a DSH Session ID for an existing session.',
        runInSession: 'Run in session',
        runAgentOpen: 'Run with agent…',
        runAgentLabel: 'Agent',
        runAgentHint: 'Runs this task with the selected local or remote agent. Only agents that can claim this task are shown.',
        runAgent: 'Run with agent',
        runAgentStarted: 'Started with {agentId}.',
        needAgent: 'Choose an agent first.',
        assignOpen: 'Assign…',
        assignHint: 'Assigning does not start the task; use Run or let the assigned session claim it.',
        assignKindLabel: 'Assignee kind',
        assigneeIdLabel: 'Agent or session id',
        assigneeIdPlaceholder: 'agent or session id',
        assigneeIdHint: 'Enter the DSH Session ID of the agent or session.',
        assign: 'Assign',
        editOpen: 'Edit task…',
        editHeading: 'Edit task',
        blockedByLabel: 'Blocked by (optional)',
        blockedByPlaceholder: 'task_1, task_2',
        blockedByHint: 'Comma-separated task ids that must be done or cancelled before this task can be claimed.',
        save: 'Save changes',
        saving: 'Saving…',
        updated: 'Task updated.',
        assignedHumanNote: 'Assigned to a human. Reassign or choose Unassigned to run it in a session.',
        needsHumanDecision: 'Needs human decision. Automatic rework stopped after 3 attempts. Retry, reassign, or cancel.',
        accept: 'Accept',
        rejectOpen: 'Reject & rework…',
        reject: 'Reject & rework',
        rejectTask: 'Reject & rework',
        rejectReasonLabel: 'Rejection reason (optional)',
        rejectReasonPlaceholder: 'What needs to change?',
        rejectDefault: 'Changes requested',
        unblock: 'Unblock',
        unblockWithoutAnswer: 'Unblock without answering',
        answerResume: 'Answer and resume',
        questionTitle: 'Worker question',
        questionRecommended: 'Recommended',
        answerLabel: 'Your answer',
        answerPlaceholder: 'Pick an option and/or type an answer.',
        needAnswer: 'Pick an option or type an answer first.',
        answered: 'Answer recorded and the task was resumed.',
        cancelOpen: 'Cancel task…',
        cancelConfirmTitle: 'Cancel this task?',
        cancelConfirmBody: 'This stops any active run and moves the task to Cancelled. This cannot be undone.',
        cancelKeep: 'Keep task',
        cancel: 'Cancel task',
        working: 'Working…',
        needSession: 'Enter an existing session id first.',
        needAssignee: 'Enter an agent or session id first.',
        created: 'Task created.',
        started: 'Started in session {sessionId}.',
        assigned: 'Task assigned.',
        accepted: 'Task accepted.',
        rejected: 'Task sent back for changes.',
        unblocked: 'Task unblocked.',
        cancelled: 'Task cancelled.',
        reviewStarted: 'Agent review started.',
        done: 'Action completed.',
      },
    }

    const ZH = {
      panel: '工作板',
      tab: {
        board: '看板',
        settings: '设置',
      },
      eyebrow: 'DSH Work',
      title: '工作板',
      subtitle: '在一块看板上协调任务、会话、租约与人工验收。CLI Agent 在“设置”页签中管理。',
      loading: '正在读取看板…',
      retry: '重试',
      dismiss: '关闭',
      filter: {
        label: '任务筛选',
        active: '未结束',
        completed: '已完成',
        all: '全部',
        accessible: '{label}，{count} 个任务',
      },
      empty: {
        title: '还没有任务',
        body: '创建一个任务开始使用。',
        cta: '新建任务',
        active: {
          title: '没有待处理任务',
          body: '看板上的任务都已验收或取消。',
          cta: '查看已完成',
        },
        completed: {
          title: '还没有已完成任务',
          body: '验收通过和已取消的任务会出现在这里。',
          cta: '查看待处理',
        },
      },
      error: {
        load: '无法读取看板',
        unknown: '出了点问题。',
      },
      status: {
        open: '待领取',
        in_progress: '进行中',
        review: '待验收',
        blocked: '阻塞',
        done: '已完成',
        cancelled: '已取消',
      },
      stats: {
        total: '全部任务',
      },
      lane: {
        empty: '暂无任务',
      },
      priority: {
        low: '低',
        normal: '普通',
        high: '高',
        urgent: '紧急',
      },
      card: {
        assignee: '负责人',
        attempts: '尝试次数',
        session: '会话',
        selected: '已选中',
        accessible: '{title}。{status}。优先级：{priority}',
        attemptN: '第 {n} 次尝试',
        snippetQuestion: '提问：',
        snippetRejected: '驳回：',
        unavailable: '无法评审',
      },
      assignee: {
        unassigned: '未分配',
        kind: {
          agent: 'Agent',
          session: '会话',
          human: '人工',
          system: '系统',
        },
      },
      form: {
        heading: '新建任务',
        titleLabel: '标题',
        titlePlaceholder: '需要完成什么？',
        titleRequired: '请填写任务标题。',
        descriptionLabel: '描述',
        descriptionPlaceholder: '背景、验收标准、相关链接…',
        priorityLabel: '优先级',
        workspaceLabel: '工作区（可选）',
        workspaceNone: '不指定工作区',
        create: '创建任务',
        creating: '创建中…',
        cancel: '取消',
      },
      detail: {
        title: '任务详情',
        close: '关闭任务详情',
        loading: '正在读取任务…',
        error: '无法读取该任务',
        id: '任务 ID',
        revision: '修订号',
        workspace: '工作区',
        created: '创建时间',
        updated: '更新时间',
        none: '无',
        description: '描述',
        noDescription: '没有描述。',
        session: '会话',
        noSession: '尚无会话。',
        copy: '复制',
        copied: '已复制',
        copyFailed: '复制失败',
        copySession: '复制会话 ID',
        copiedLabel: '已复制会话 ID',
        lastError: '最近错误',
        run: '运行',
        noRun: '还没有运行记录。',
        activeRun: '当前运行',
        lastRun: '上次运行',
        runId: '运行 ID',
        runStatus: '状态',
        runActor: '执行者',
        started: '开始时间',
        ended: '结束时间',
        leaseExpires: '租约到期',
        attempts: '尝试次数',
        runs: '运行历史',
        result: '结果',
        noResult: '还没有结果。',
        summary: '摘要',
        completed: '完成时间',
        acceptedBy: '验收人',
        acceptedAt: '验收时间',
        rejectionReason: '驳回原因',
        evidence: '证据',
        noEvidence: '没有证据。',
        artifacts: '产物',
        noArtifacts: '没有产物。',
        events: '事件',
        noEvents: '暂无事件。',
        eventsMore: '仅显示最近 {shown} / {total} 条事件。',
        activity: '活动记录',
        activitySummary: '活动记录，{count} 条事件',
        context: '任务描述与运行信息',
        noActions: '当前状态没有可执行的操作。',
        showMore: '展开',
        showLess: '收起',
      },
      run: {
        status: {
          running: '运行中',
          completed: '已完成',
          blocked: '阻塞',
          failed: '失败',
          expired: '已过期',
          cancelled: '已取消',
        },
      },
      review: {
        title: 'Agent 评审',
        empty: '还没有 Agent 评审。',
        hint: '评审仅供参考，不会阻断人工验收。',
        run: '发起 Agent 评审',
        started: 'Agent 评审已启动。',
        output: '输出',
        selectionLabel: '评审 Agent',
        selectionSummary: '评审 Agent：{count} 个已选',
        selectionHint: '选中的 Agent 会在任务进入待验收时自动运行；评审仅供参考。',
        selectionEmpty: '未选择评审 Agent。自动评审会被跳过，手动评审也已被禁用；请至少选择一个。',
        selectionSaved: '评审 Agent 已更新。',
        kind: {
          local: '本地',
          remote: '远程',
        },
        status: {
          running: '评审中',
          completed: '已完成',
          failed: '失败',
          timeout: '超时',
          cancelled: '已取消',
          unavailable: '无法评审',
        },
        verdict: {
          pass: '通过',
          fail: '不通过',
          unknown: '无结论',
          unavailable: '无法评审',
        },
        delivery: '交付版本',
        unavailableReason: '无法评审',
        reason: {
          commitMissing: '交付的 commit 不存在',
          revisionUnavailable: '交付版本不可用',
          baseMissing: '缺少交付基线',
          recordedBase: '记录的交付基线不可用',
          workspaceMissing: '执行工作区缺失',
          gitUnreadable: '无法读取执行工作区的 git 状态',
          patchFailed: '无法生成交付补丁',
          patchTooLarge: '交付差异过大，无法附上',
          remoteHostMissing: '远程执行环境缺少 SSH 主机信息',
          captureFailed: '无法捕获交付版本',
          notWorkTree: '已记录交付基线，但工作区不是 git 仓库',
          recordedBaseUnread: '因此无法读取已记录的交付基线',
          revisionUnread: '因此无法读取交付版本',
          noRecordedBase: '没有记录的 run 基线，且无法解析 origin/HEAD、origin/main 或 origin/master',
          mergeBaseUnresolved: '未能解析为 commit SHA',
          mergeBaseFailed: '无法计算 merge-base',
          repoRoot: '无法解析 git 仓库根目录',
        },
        trigger: {
          auto: '自动',
          manual: '手动',
        },
      },
      environments: {
        title: '环境管理',
        hint: '配置 Agent 运行的环境。本地是当前机器；可单独添加 SSH 环境，并自动扫描环境中的已知 Agent CLI。',
        loading: '正在读取环境…',
        add: '新增环境',
        edit: '编辑',
        delete: '删除',
        confirmDelete: '确认删除',
        keep: '保留',
        builtin: '内置',
        idLabel: '环境 ID',
        idHint: '唯一 ID，保存后不可修改。',
        nameLabel: '显示名称',
        hostLabel: 'SSH Host',
        hostHint: 'SSH 配置别名或主机名，使用密钥认证（BatchMode=yes）。',
        hostRequired: '请填写 SSH Host。',
        userLabel: 'SSH 用户（可选）',
        portLabel: 'SSH 端口（可选）',
        portInvalid: '请输入 1 到 65535 之间的 SSH 端口。',
        localMachine: '当前机器',
        scan: '扫描',
        scanning: '扫描中…',
        scanAll: '扫描全部',
        agentCount: 'Agent 数：{count}',
        saved: '环境已保存，正在扫描可用 Agent…',
        deleted: '环境已删除。',
        idRequired: '请填写环境 ID。',
        inUse: '请先删除使用此环境的 Agent，再删除环境。',
        save: '保存环境',
        saving: '保存中…',
      },
      agents: {
        title: 'Agent 管理',
        hint: '将每个 CLI Agent 绑定到环境。之后可在任务执行与评审时选择使用这些 Agent；修改对新运行立即生效。',
        loading: '正在读取 Agent…',
        empty: '还没有配置 Agent。',
        add: '新增 Agent',
        edit: '编辑',
        delete: '删除',
        confirmDelete: '确认删除',
        keep: '保留',
        idLabel: 'Agent ID',
        idHint: '唯一 ID，保存后不可修改。',
        nameLabel: '显示名称',
        environmentLabel: '运行环境',
        environmentHint: 'Agent 运行在该环境中；SSH 连接信息来自环境配置。',
        environmentRequired: '请选择环境。',
        presetLabel: 'Agent 类型',
        presetHint: '预置会填入命令与参数；选择“自定义命令”可自行填写。',
        preset: {
          claude: 'Claude Code',
          codex: 'Codex CLI',
          pi: 'Pi',
          kimi: 'Kimi Code',
          custom: '自定义命令',
        },
        commandLabel: '命令',
        commandHint: '在所选环境中执行的命令。',
        argsLabel: '参数（每行一个）',
        cwdLabel: '工作目录（可选）',
        cwdHint: '本地 Agent 默认使用任务工作目录；远程 Agent 默认使用远端 home 目录。',
        timeoutLabel: '超时时间（秒）',
        timeoutHint: '单次执行或评审运行的最长时间（默认 300 秒）。',
        advancedOpen: '高级选项',
        advancedHint: '命令、参数、工作目录与超时。工作目录可选：本地 Agent 默认使用任务工作空间，远程 Agent 默认使用远端 home 目录。',
        availableTitle: '可用 Agent',
        availableHint: '在所有已配置的环境中检测到的 Agent。点击即可添加，连接信息来自环境配置。',
        availableNone: '此环境中未检测到已知的 Agent CLI。',
        scan: '扫描',
        scanning: '扫描中…',
        addDiscovered: '添加',
        added: '已添加',
        save: '保存 Agent',
        saving: '保存中…',
        cancel: '取消',
        idRequired: '请填写 Agent ID。',
        commandRequired: '请填写命令。',
        saved: 'Agent 已保存。',
        deleted: 'Agent 已删除。',
      },
      execution: {
        title: 'Agent 执行',
        output: '输出',
        status: {
          running: '运行中',
          completed: '已完成',
          blocked: '阻塞',
          failed: '失败',
          timeout: '超时',
          cancelled: '已取消',
        },
      },
      event: {
        'task.created': '已创建',
        'task.assigned': '已分配',
        'task.updated': '已更新',
        'task.commented': '已评论',
        'task.claimed': '已领取',
        'run.heartbeat': '心跳',
        'run.completed': '运行完成',
        'run.blocked': '运行阻塞',
        'run.failed': '运行失败',
        'run.expired': '租约过期',
        'task.accepted': '已验收',
        'task.rejected': '已驳回',
        'task.unblocked': '已解除阻塞',
        'task.cancelled': '已取消',
      },
      actions: {
        heading: '操作',
        more: '更多操作',
      },
      action: {
        newSession: '在新会话中运行',
        assignedSession: '在已分配的会话中运行',
        runExistingOpen: '在已有会话中运行…',
        sessionInputLabel: '已有会话 ID',
        sessionInputPlaceholder: 'session-…',
        sessionHint: '请填写已有会话的 DSH 会话 ID。',
        runInSession: '在会话中运行',
        runAgentOpen: '使用 Agent 运行…',
        runAgentLabel: 'Agent',
        runAgentHint: '使用选中的本地或远程 Agent 执行任务；只显示可领取此任务的 Agent。',
        runAgent: '使用 Agent 运行',
        runAgentStarted: '已由 {agentId} 启动。',
        needAgent: '请先选择一个 Agent。',
        assignOpen: '分配…',
        assignHint: '分配不会启动任务；请使用“运行”，或让已分配的会话自行领取。',
        assignKindLabel: '负责人类型',
        assigneeIdLabel: 'Agent 或会话 ID',
        assigneeIdPlaceholder: 'Agent 或会话 ID',
        assigneeIdHint: '请填写 Agent 或会话的 DSH 会话 ID。',
        assign: '分配',
        editOpen: '编辑任务…',
        editHeading: '编辑任务',
        blockedByLabel: '阻塞依赖（可选）',
        blockedByPlaceholder: 'task_1，task_2',
        blockedByHint: '填写逗号分隔的任务 ID，需先完成或取消这些任务才能领取。',
        save: '保存修改',
        saving: '保存中…',
        updated: '任务已更新。',
        assignedHumanNote: '已分配给人工。请重新分配或选择“未分配”，才能在会话中运行。',
        needsHumanDecision: '需要人工决定。自动返工已在 3 次尝试后停止。请重试、重新分配或取消。',
        accept: '验收通过',
        rejectOpen: '驳回并返工…',
        reject: '驳回并返工',
        rejectTask: '驳回并返工',
        rejectReasonLabel: '驳回原因（可选）',
        rejectReasonPlaceholder: '需要修改什么？',
        rejectDefault: '需要修改',
        unblock: '解除阻塞',
        unblockWithoutAnswer: '不回答，直接解除阻塞',
        answerResume: '回答并继续',
        questionTitle: '执行者提问',
        questionRecommended: '建议选项',
        answerLabel: '你的回答',
        answerPlaceholder: '选择一个选项，或填写回答。',
        needAnswer: '请先选择一个选项或填写回答。',
        answered: '已记录回答并继续执行任务。',
        cancelOpen: '取消任务…',
        cancelConfirmTitle: '取消这个任务？',
        cancelConfirmBody: '这会停止当前运行并把任务移到“已取消”，且无法撤销。',
        cancelKeep: '保留任务',
        cancel: '取消任务',
        working: '处理中…',
        needSession: '请先填写已有会话 ID。',
        needAssignee: '请先填写 Agent 或会话 ID。',
        created: '任务已创建。',
        started: '已在会话 {sessionId} 中启动。',
        assigned: '任务已分配。',
        accepted: '任务已验收。',
        rejected: '任务已退回修改。',
        unblocked: '任务已解除阻塞。',
        cancelled: '任务已取消。',
        reviewStarted: 'Agent 评审已启动。',
        done: '操作完成。',
      },
    }

    function flattenDict(source, prefix, target) {
      const out = target || {}
      Object.keys(source).forEach(function (key) {
        const value = source[key]
        const full = prefix ? prefix + '.' + key : key
        if (value && typeof value === 'object') flattenDict(value, full, out)
        else out[full] = value
      })
      return out
    }

    const EN_DICT = flattenDict(EN)
    const ZH_DICT = flattenDict(ZH)

    const CSS = `
      .dw-root { position: relative; box-sizing: border-box; height: 100%; min-height: 0; overflow: hidden; color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-base, transparent); }
      .dw-root *, .dw-root *::before, .dw-root *::after { box-sizing: border-box; }
      .dw-sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
      .dw-page { display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; max-width: 1500px; margin: 0 auto; padding: clamp(.75rem, 2vw, 1.25rem); gap: .75rem; }
      .dw-header { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem .75rem; }
      .dw-tabs { display: inline-flex; flex: none; align-items: center; gap: .125rem; margin: 0; padding: .1875rem; overflow-x: auto; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.08)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.2)); border-radius: .625rem; }
      .dw-tab { position: relative; display: inline-flex; flex: none; align-items: center; gap: .4375rem; margin: 0; padding: .3125rem .625rem; color: var(--dsw-alias-label-secondary, #6f7784); background: transparent; border: 0; border-radius: .4375rem; font: inherit; font-size: .8125rem; cursor: pointer; }
      .dw-tab:hover { color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-interactive-bg-hover, rgba(127,135,148,.1)); }
      .dw-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-layer-1, #fff); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,.06); }
      .dw-tab:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4b63d8); outline-offset: 2px; }
      .dw-header-main { display: flex; flex: 1 1 auto; flex-wrap: wrap; align-items: center; gap: .5rem .75rem; min-width: 0; }
      .dw-title { margin: 0; font-size: 1.25rem; font-weight: 600; line-height: 1.2; letter-spacing: -.01em; overflow-wrap: anywhere; }
      .dw-header-actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: .5rem; margin-left: auto; }
      .dw-toolbar { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: .75rem; min-width: 0; }
      .dw-filter { display: inline-flex; align-items: center; gap: .25rem; max-width: 100%; padding: .25rem; overflow-x: auto; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.08)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.2)); border-radius: .75rem; }
      .dw-filter-button { display: inline-flex; flex: none; align-items: center; justify-content: center; gap: .375rem; min-height: 2rem; padding: .375rem .75rem; color: var(--dsw-alias-label-secondary, #68707c); background: transparent; border: 1px solid transparent; border-radius: .5625rem; font: inherit; font-size: .8125rem; line-height: 1.4; white-space: nowrap; cursor: pointer; transition: background-color .15s ease, color .15s ease, border-color .15s ease; }
      .dw-filter-button:hover { color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-interactive-bg-hover, rgba(127,135,148,.1)); }
      .dw-filter-button[aria-pressed="true"] { color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-layer-1, #fff); border-color: var(--dsw-alias-border-l2, rgba(127,135,148,.3)); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,.06); }
      .dw-filter-label { overflow: hidden; text-overflow: ellipsis; }
      .dw-filter-count { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; font-variant-numeric: tabular-nums; }
      .dw-alert { display: flex; align-items: flex-start; justify-content: space-between; gap: .75rem; margin: 0 0 .75rem; padding: .625rem .75rem; color: var(--dsw-alias-state-error-primary, #c83c3c); background: rgba(200,60,60,.1); border: 1px solid rgba(200,60,60,.3); border-radius: .625rem; font-size: .8125rem; line-height: 1.55; }
      .dw-alert--banner { flex: none; position: sticky; top: 0; z-index: 3; box-shadow: 0 4px 16px rgba(0,0,0,.08); }
      .dw-alert-text { min-width: 0; overflow-wrap: anywhere; }
      .dw-alert-actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: .375rem; }
      .dw-button { display: inline-flex; align-items: center; justify-content: center; gap: .375rem; min-height: 2rem; padding: .4375rem .8125rem; color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l2, rgba(127,135,148,.3)); border-radius: .5625rem; font: inherit; font-size: .8125rem; line-height: 1.5; cursor: pointer; text-decoration: none; white-space: nowrap; transition: background-color .15s ease, border-color .15s ease, color .15s ease; }
      .dw-button:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,135,148,.1)); }
      .dw-button:disabled { opacity: .55; cursor: default; }
      .dw-button:disabled:hover { background: var(--dsw-alias-bg-layer-1, #fff); }
      .dw-button--primary { color: var(--dsw-alias-label-primary-inverted, #fff); background: var(--dsw-alias-button-primary-fill, #405bcf); border-color: transparent; font-weight: 600; }
      .dw-button--primary:hover { background: var(--dsw-alias-button-primary-hover, #3149b8); }
      .dw-button--primary:disabled:hover { background: var(--dsw-alias-button-primary-fill, #405bcf); }
      .dw-button--danger { color: var(--dsw-alias-state-error-primary, #c83c3c); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #c83c3c) 35%, transparent); background: transparent; }
      .dw-button--danger:hover { background: rgba(200,60,60,.12); }
      .dw-button--danger:disabled:hover { background: transparent; }
      .dw-button--quiet { padding-inline: .5rem; border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary, #68707c); }
      .dw-button--quiet:hover { color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-interactive-bg-hover, rgba(127,135,148,.1)); }
      .dw-button--quiet:disabled:hover { background: transparent; }
      .dw-button--small { min-height: 1.75rem; padding: .25rem .5625rem; font-size: .75rem; border-radius: .4375rem; }
      .dw-button--sheet { min-height: 2.25rem; padding: .5rem 1rem; }
      .dw-button--new { min-height: 2.25rem; padding: .5rem 1rem; }
      .dw-icon-button { display: inline-flex; align-items: center; justify-content: center; flex: none; min-width: 2rem; min-height: 2rem; padding: 0; color: var(--dsw-alias-label-tertiary, #8a919c); background: transparent; border: 0; border-radius: .5rem; font: inherit; font-size: 1.125rem; line-height: 1; cursor: pointer; }
      .dw-icon-button:hover { color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-interactive-bg-hover, rgba(127,135,148,.1)); }
      .dw-button:focus-visible, .dw-icon-button:focus-visible, .dw-filter-button:focus-visible, .dw-input:focus-visible, .dw-select:focus-visible, .dw-textarea:focus-visible, .dw-card:focus-visible, .dw-activity-summary:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4b63d8); outline-offset: 2px; }
      .dw-field { display: flex; flex-direction: column; min-width: 0; gap: .3125rem; }
      .dw-label { color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; line-height: 1.4; }
      .dw-input, .dw-select, .dw-textarea { width: 100%; padding: .5rem .625rem; color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-base, transparent); border: 1px solid var(--dsw-alias-border-l2, rgba(127,135,148,.32)); border-radius: .5rem; font: inherit; font-size: .875rem; line-height: 1.5; }
      .dw-textarea { min-height: 4.5rem; resize: vertical; }
      .dw-select { appearance: auto; }
      .dw-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .75rem; overflow-wrap: anywhere; }
      .dw-form-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: .75rem; }
      .dw-form-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-start; gap: .5rem; }
      .dw-loading { padding: 2.25rem 0; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .875rem; text-align: center; }
      .dw-error-panel { padding: 1.5rem; text-align: center; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-state-error-tertiary, rgba(200,60,60,.25)); border-radius: .875rem; }
      .dw-error-title { margin: 0; font-size: 1rem; font-weight: 600; }
      .dw-error-text { margin: .5rem auto 1rem; max-width: 35rem; color: var(--dsw-alias-label-secondary, #68707c); font-size: .8125rem; line-height: 1.6; overflow-wrap: anywhere; }
      .dw-error-panel .dw-form-actions { justify-content: center; }
      .dw-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .5rem; flex: 1 1 auto; min-height: 12rem; padding: 2rem 1.5rem; text-align: center; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px dashed var(--dsw-alias-border-l2, rgba(127,135,148,.32)); border-radius: .875rem; }
      .dw-empty-title { margin: 0; font-size: .9375rem; font-weight: 600; }
      .dw-empty-body { max-width: 35rem; margin: 0; color: var(--dsw-alias-label-secondary, #68707c); font-size: .875rem; line-height: 1.6; }
      .dw-empty-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .5rem; margin-top: .5rem; }
      .dw-body { display: grid; flex: 1 1 auto; grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(0, 1fr); gap: 1rem; align-items: stretch; min-width: 0; min-height: 0; }
      .dw-body--detail { grid-template-columns: minmax(16.5rem, 1fr) minmax(24rem, 31.25rem); }
      .dw-board { min-width: 0; min-height: 0; overflow-y: auto; overflow-x: auto; padding-bottom: .25rem; }
      .dw-lanes { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(15.5rem, 1fr); gap: 1rem; align-items: start; min-width: min-content; overflow-x: auto; padding-bottom: .5rem; }
      .dw-body--detail .dw-lanes { grid-auto-columns: minmax(15.5rem, 15.5rem); }
      .dw-lane { min-width: 15.5rem; padding: .75rem; background: color-mix(in srgb, var(--dsw-alias-label-primary, #20242a) 5%, var(--dsw-alias-bg-base, #fff)); border: 0; border-radius: .8125rem; }
      .dw-lane-head { display: flex; align-items: center; gap: .4375rem; padding: .125rem .125rem .5625rem; }
      .dw-lane-dot { display: inline-block; width: .4375rem; height: .4375rem; flex: none; border-radius: 50%; background: var(--dsw-alias-label-tertiary, #8a919c); }
      .dw-lane-dot--open { background: var(--dsw-alias-brand-primary, #4b63d8); }
      .dw-lane-dot--in_progress { background: var(--dsw-alias-state-warn-primary, #b7791f); }
      .dw-lane-dot--review { background: var(--dsw-alias-brand-primary, #4b63d8); }
      .dw-lane-dot--blocked { background: var(--dsw-alias-state-error-primary, #c83c3c); }
      .dw-lane-dot--done { background: var(--dsw-alias-state-success-primary, #29805d); }
      .dw-lane-dot--cancelled { background: var(--dsw-alias-label-tertiary, #8a919c); }
      .dw-lane-title { margin: 0; font-size: .78125rem; font-weight: 600; line-height: 1.4; }
      .dw-lane-count { margin-left: auto; min-width: 1.25rem; padding: .0625rem .375rem; color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); border-radius: 999px; font-size: .6875rem; line-height: 1.5; text-align: center; font-variant-numeric: tabular-nums; }
      .dw-lane-cards { display: flex; flex-direction: column; gap: .5rem; }
      .dw-lane-empty { margin: 0; padding: .75rem .5rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; line-height: 1.5; text-align: center; }
      .dw-card { position: relative; display: flex; flex-direction: column; align-items: stretch; gap: .5rem; width: 100%; min-height: 2rem; padding: .75rem .875rem; color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary, #20242a) 8%, transparent); border-radius: .625rem; box-shadow: 0 1px 2px rgba(0,0,0,.04); font: inherit; text-align: left; cursor: pointer; transition: border-color .15s ease, background-color .15s ease, box-shadow .15s ease; }
      .dw-card:hover { border-color: var(--dsw-alias-border-l2, rgba(127,135,148,.36)); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.04)); }
      .dw-card--selected { border-color: var(--dsw-alias-brand-primary, #4b63d8); background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4b63d8) 5%, var(--dsw-alias-bg-layer-1, #fff)); box-shadow: inset .1875rem 0 0 var(--dsw-alias-brand-primary, #4b63d8), 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary, #4b63d8) 24%, transparent); }
      .dw-card-title { font-size: .9375rem; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
      .dw-card-row { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem; }
      .dw-card-meta { display: flex; flex-direction: column; gap: .125rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; line-height: 1.45; }
      .dw-card-meta-item { overflow-wrap: anywhere; }
      .dw-card-attempt { color: var(--dsw-alias-label-secondary, #68707c); font-size: .6875rem; font-weight: 600; line-height: 1.4; }
      .dw-card-review { display: inline-flex; align-items: center; align-self: flex-start; padding: .0625rem .4375rem; border: 1px solid transparent; border-radius: 999px; font-size: .6875rem; font-weight: 600; line-height: 1.6; white-space: nowrap; }
      .dw-card-review--unavailable { color: var(--dsw-static-amber-900, #27241f); background: var(--dsw-alias-state-warn-tertiary, #fef5e7); }
      body[data-ds-dark-theme] .dw-card-review--unavailable { color: var(--dsw-alias-state-warn-secondary, #f7ad31); background: var(--dsw-alias-state-warn-tertiary, #27241f); }
      .dw-card-snippet { display: block; overflow: hidden; color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; line-height: 1.45; white-space: nowrap; text-overflow: ellipsis; }
      .dw-priority { display: inline-flex; align-items: center; align-self: flex-start; padding: .0625rem .4375rem; border: 1px solid transparent; border-radius: 999px; font-size: .6875rem; font-weight: 600; line-height: 1.6; white-space: nowrap; }
      .dw-priority--low { color: var(--dsw-alias-label-tertiary, #8a919c); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.12)); }
      .dw-priority--normal { color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.12)); border-color: var(--dsw-alias-border-l1, rgba(127,135,148,.18)); }
      .dw-priority--high { color: var(--dsw-static-amber-900, #27241f); background: var(--dsw-alias-state-warn-tertiary, #fef5e7); }
      body[data-ds-dark-theme] .dw-priority--high { color: var(--dsw-alias-state-warn-label, #a15c00); }
      .dw-priority--urgent { color: var(--dsw-alias-state-error-primary, #c83c3c); background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #c83c3c) 12%, transparent); }
      .dw-scrim { display: none; }
      .dw-detail { display: flex; flex-direction: column; min-width: 0; min-height: 0; max-height: 100%; overflow: hidden; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l2, rgba(127,135,148,.3)); border-radius: .875rem; }
      .dw-detail-head { flex: none; position: sticky; top: 0; z-index: 2; padding: 1rem 1.375rem .875rem; background: var(--dsw-alias-bg-layer-1, #fff); border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      .dw-detail-head-top { display: flex; align-items: flex-start; justify-content: space-between; gap: .75rem; }
      .dw-detail-head-main { flex: 1 1 auto; min-width: 0; }
      .dw-detail-title { margin: .5rem 0 0; font-size: 1.125rem; font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
      .dw-detail-badges { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem; min-width: 0; }
      .dw-detail-actions { flex: none; position: sticky; top: 0; z-index: 1; padding: 1rem 1.375rem; background: var(--dsw-alias-bg-layer-1, #fff); border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      .dw-detail-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: .875rem 1.375rem 1.375rem; }
      .dw-status { display: inline-flex; align-items: center; padding: .125rem .5625rem; color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.1)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.2)); border-radius: 999px; font-size: .71875rem; font-weight: 600; line-height: 1.5; white-space: nowrap; }
      .dw-section { margin-top: .875rem; padding-top: .75rem; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      .dw-detail-scroll > .dw-section:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
      .dw-section-title { margin: 0 0 .5rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; font-weight: 650; letter-spacing: .02em; line-height: 1.4; }
      .dw-muted { margin: 0; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .8125rem; line-height: 1.55; }
      .dw-hint { margin: 0 0 .375rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; line-height: 1.5; overflow-wrap: anywhere; }
      .dw-detail-minilabel { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; font-weight: 600; line-height: 1.45; }
      .dw-facts { display: flex; flex-direction: column; gap: .3125rem; margin-top: .75rem; }
      .dw-fact { display: flex; flex-wrap: wrap; align-items: baseline; gap: .25rem .5rem; font-size: .8125rem; line-height: 1.5; }
      .dw-fact-label { flex: none; min-width: 5rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; }
      .dw-fact-value { min-width: 0; overflow-wrap: anywhere; color: var(--dsw-alias-label-primary, #20242a); }
      .dw-description { margin: 0; color: var(--dsw-alias-label-primary, #20242a); font-size: .875rem; line-height: 1.65; overflow-wrap: anywhere; }
      .dw-error-note { margin: .5rem 0 0; padding: .5rem .625rem; color: var(--dsw-alias-state-error-primary, #c83c3c); background: rgba(200,60,60,.1); border-radius: .5rem; font-size: .8125rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-session-row { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-top: .375rem; }
      .dw-session-id { flex: 1 1 9rem; min-width: 0; padding: .3125rem .5rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.08)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); border-radius: .4375rem; overflow-wrap: anywhere; }
      .dw-copy-control { display: inline-flex; flex: none; align-items: center; gap: .375rem; }
      .dw-action-group { margin-top: 0; padding-top: 0; border-top: 0; }
      .dw-action-row { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-top: .625rem; }
      .dw-detail-actions > .dw-action-row:first-child, .dw-detail-actions > .dw-active-run + .dw-action-row { margin-top: 0; }
      .dw-active-run { margin: .5rem 0 .75rem; padding: .625rem .75rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); border-radius: .625rem; }
      .dw-active-run-head { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem .625rem; }
      .dw-action-panel { margin-top: .75rem; padding: .75rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); border-radius: .625rem; }
      .dw-action-panel .dw-field + .dw-field { margin-top: .5rem; }
      .dw-action-panel > .dw-hint:first-child { margin: 0 0 .5rem; }
      .dw-action-panel .dw-hint { margin: .375rem 0 0; }
      .dw-choice-list { display: flex; flex-direction: column; gap: .375rem; margin: .5rem 0; }
      .dw-choice { display: grid; grid-template-columns: auto 1fr; gap: .25rem .5rem; align-items: start; }
      .dw-choice-label { font-weight: 600; }
      .dw-choice-tradeoff { grid-column: 2; color: var(--dsw-alias-label-secondary, #5c6570); font-size: .875rem; }
      .dw-choice-rec { grid-column: 2; display: inline-flex; align-items: center; justify-self: start; padding: .0625rem .375rem; color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.2)); border-radius: 999px; font-size: .6875rem; font-weight: 600; line-height: 1.5; }
      .dw-detail-actions > .dw-hint { margin: .5rem 0 0; }
      .dw-action-panel--confirm .dw-action-row { margin-top: .625rem; }
      .dw-confirm-title { margin: 0 0 .25rem; font-size: .875rem; font-weight: 600; line-height: 1.45; }
      .dw-more-list { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-top: .5rem; padding: .5rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); border-radius: .625rem; }
      .dw-inline-error { margin: 0 0 .5rem; color: var(--dsw-alias-state-error-primary, #c83c3c); font-size: .75rem; line-height: 1.5; }
      .dw-notice { margin: .5rem 0 0; color: var(--dsw-alias-state-success-primary, #29805d); font-size: .75rem; line-height: 1.5; overflow-wrap: anywhere; }
      .dw-run-status { display: inline-flex; align-items: center; padding: .0625rem .4375rem; border-radius: 999px; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); color: var(--dsw-alias-label-secondary, #68707c); font-size: .6875rem; font-weight: 600; line-height: 1.55; white-space: nowrap; }
      .dw-run-status--running { color: var(--dsw-alias-state-warn-label, #a15c00); }
      .dw-run-status--completed { color: var(--dsw-alias-state-success-primary, #29805d); }
      .dw-run-status--failed { color: var(--dsw-alias-state-error-primary, #c83c3c); }
      .dw-run-status--unavailable { color: var(--dsw-static-amber-900, #27241f); }
      body[data-ds-dark-theme] .dw-run-status--unavailable { color: var(--dsw-alias-state-warn-label, #a15c00); }
      .dw-run-status--blocked, .dw-run-status--expired { color: var(--dsw-alias-state-warn-label, #a15c00); }
      .dw-run-list, .dw-event-list, .dw-list { display: flex; flex-direction: column; gap: .375rem; margin: 0; padding: 0; list-style: none; }
      .dw-run { padding: .5rem .5625rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); border-radius: .5625rem; }
      .dw-run--active { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #4b63d8) 45%, transparent); }
      .dw-run-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .375rem; }
      .dw-run-id { color: var(--dsw-alias-label-primary, #20242a); overflow-wrap: anywhere; }
      .dw-run-meta { margin-top: .25rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; line-height: 1.5; overflow-wrap: anywhere; }
      .dw-run-note { margin-top: .25rem; color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; line-height: 1.55; overflow-wrap: anywhere; }
      .dw-result-summary { margin: 0; color: var(--dsw-alias-label-primary, #20242a); font-size: .875rem; line-height: 1.65; overflow-wrap: anywhere; }
      .dw-result-block { margin-top: .625rem; }
      .dw-result-label { margin: 0 0 .25rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; font-weight: 600; line-height: 1.4; }
      .dw-result-item { color: var(--dsw-alias-label-secondary, #68707c); font-size: .8125rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-event { padding: .375rem 0; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.12)); }
      .dw-event:first-child { border-top: 0; padding-top: 0; }
      .dw-event-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .25rem .5rem; }
      .dw-event-type { color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; font-weight: 600; line-height: 1.45; }
      .dw-event-time { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; line-height: 1.45; }
      .dw-event-meta { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; line-height: 1.45; overflow-wrap: anywhere; }
      .dw-event-data { margin-top: .125rem; color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-event-data .dw-md-h, .dw-event-data .dw-md-h1, .dw-event-data .dw-md-h2, .dw-event-data .dw-md-h3, .dw-event-data .dw-md-h4, .dw-event-data .dw-md-h5, .dw-event-data .dw-md-h6 { margin: .25rem 0; font-size: inherit; font-weight: 650; }
      .dw-activity-summary { display: flex; align-items: center; gap: .5rem; min-height: 2rem; cursor: pointer; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; font-weight: 650; letter-spacing: .02em; line-height: 1.4; list-style: none; }
      .dw-activity-summary::-webkit-details-marker { display: none; }
      .dw-activity-summary::before { content: '▸'; font-size: .75rem; letter-spacing: 0; }
      .dw-activity[open] .dw-activity-summary::before { content: '▾'; }
      .dw-activity-summary:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4b63d8); outline-offset: 2px; border-radius: .25rem; }
      .dw-activity-count { padding: .0625rem .375rem; border-radius: 999px; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.12)); color: var(--dsw-alias-label-secondary, #68707c); font-size: .6875rem; letter-spacing: 0; font-variant-numeric: tabular-nums; }
      .dw-activity-body { padding-top: .375rem; }
      .dw-question-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; }
      .dw-context .dw-section-title { margin-top: .75rem; }
      .dw-context .dw-activity-body > .dw-section-title:first-child { margin-top: 0; }
      .dw-detail-scroll > .dw-activity:first-child, .dw-detail-scroll > .dw-context:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
      .dw-review-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; margin-bottom: .5rem; }
      .dw-review-list { display: flex; flex-direction: column; gap: .5rem; margin: 0; padding: 0; list-style: none; }
      .dw-review { display: flex; flex-direction: column; gap: .25rem; padding: .625rem .75rem; border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); border-radius: .625rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); }
      .dw-review-head { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem .5rem; }
      .dw-review-name { font-size: .8125rem; font-weight: 600; overflow-wrap: anywhere; }
      .dw-review-kind { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; }
      .dw-review-env { color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); border-radius: 999px; padding: .0625rem .375rem; font-size: .6875rem; white-space: nowrap; }
      .dw-review-verdict { color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; font-weight: 600; }
      .dw-review-verdict--unavailable { color: var(--dsw-static-amber-900, #27241f); }
      body[data-ds-dark-theme] .dw-review-verdict--unavailable { color: var(--dsw-alias-state-warn-label, #a15c00); }
      .dw-review--unavailable { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 45%, transparent); }
      .dw-review-delivery { margin: 0; color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; overflow-wrap: anywhere; }
      .dw-review-unavailable { margin: 0; color: var(--dsw-static-amber-900, #27241f); font-size: .8125rem; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
      body[data-ds-dark-theme] .dw-review-unavailable { color: var(--dsw-alias-state-warn-label, #a15c00); }
      .dw-review-meta { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; }
      .dw-review-summary { margin: 0; color: var(--dsw-alias-label-primary, #20242a); font-size: .8125rem; line-height: 1.5; overflow-wrap: anywhere; }
      .dw-md { color: inherit; font-size: inherit; line-height: inherit; overflow-wrap: anywhere; }
      .dw-md-p { margin: 0 0 .625rem; }
      .dw-md-p:last-child, .dw-md > :last-child { margin-bottom: 0; }
      .dw-md-h { margin: .75rem 0 .375rem; color: var(--dsw-alias-label-primary, #20242a); font-weight: 650; line-height: 1.4; }
      .dw-md-h:first-child { margin-top: 0; }
      .dw-md-h1 { font-size: 1.0625rem; }
      .dw-md-h2 { font-size: 1rem; }
      .dw-md-h3, .dw-md-h4, .dw-md-h5, .dw-md-h6 { font-size: .9375rem; }
      .dw-md-list { margin: 0 0 .625rem; padding-left: 1.25rem; }
      .dw-md-list .dw-md-list { margin: .25rem 0 0; }
      .dw-md-list li { margin: .125rem 0; }
      .dw-md-code { padding: .0625rem .3125rem; border-radius: .25rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.12)); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .8125em; }
      .dw-md-pre { margin: 0 0 .625rem; padding: .625rem .75rem; overflow: auto; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.08)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); border-radius: .5rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .75rem; line-height: 1.55; white-space: pre; }
      .dw-md-quote { margin: 0 0 .625rem; padding: .125rem 0 .125rem .75rem; border-left: 3px solid var(--dsw-alias-border-l2, rgba(127,135,148,.36)); color: var(--dsw-alias-label-secondary, #68707c); }
      .dw-md-link { color: var(--dsw-alias-brand-primary, #4b63d8); text-underline-offset: .12em; }
      .dw-md-link:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4b63d8); outline-offset: 2px; border-radius: .2rem; }
      .dw-collapse { display: flex; flex-direction: column; align-items: stretch; gap: .375rem; min-width: 0; }
      .dw-collapse-body { min-width: 0; }
      .dw-collapse--clamped .dw-collapse-body { max-height: calc(1.65em * 12); overflow: hidden; -webkit-mask-image: linear-gradient(to bottom, #000 78%, transparent); mask-image: linear-gradient(to bottom, #000 78%, transparent); }
      .dw-collapse-toggle { align-self: flex-start; }
      .dw-evidence-list { display: flex; flex-direction: column; gap: .375rem; margin: 0; padding-left: 1.25rem; }
      .dw-review-output { color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; }
      .dw-review-output summary { cursor: pointer; }
      .dw-review-pre { margin: .375rem 0 0; padding: .5rem; max-height: 16rem; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; background: var(--dsw-alias-bg-layer-1, #fff); border-radius: .5rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .6875rem; }
      .dw-agent-list { display: flex; flex-direction: column; gap: .5rem; margin: 0; padding: 0; list-style: none; }
      .dw-agent-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; padding: .625rem .75rem; border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); border-radius: .625rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); }
      .dw-agent-main { display: flex; flex-direction: column; gap: .25rem; min-width: 0; flex: 1 1 14rem; }
      .dw-agent-title { display: flex; flex-wrap: wrap; align-items: baseline; gap: .375rem .5rem; }
      .dw-agent-name { font-size: .8125rem; font-weight: 600; overflow-wrap: anywhere; }
      .dw-agent-kind { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; }
      .dw-agent-env { color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); border-radius: 999px; padding: .0625rem .375rem; font-size: .6875rem; white-space: nowrap; }
      .dw-agent-id { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; }
      .dw-agent-command { color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; overflow-wrap: anywhere; }
      .dw-agent-actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: .25rem; }
      .dw-selection { margin-bottom: .75rem; }
      .dw-selection-list { display: flex; flex-direction: column; gap: .375rem; margin: .5rem 0 0; padding: 0; list-style: none; }
      .dw-selection-option { display: flex; align-items: center; gap: .5rem; min-height: 1.75rem; font-size: .8125rem; }
      .dw-checkbox { width: 1rem; height: 1rem; flex: none; accent-color: var(--dsw-alias-brand-primary, #4b63d8); }
      .dw-checkbox-label { display: flex; align-items: center; gap: .375rem; flex-wrap: wrap; }
      .dw-settings-page { display: flex; flex: 1 1 auto; flex-direction: column; gap: 1rem; width: 100%; max-width: 45rem; min-width: 0; min-height: 0; overflow-y: auto; overflow-x: hidden; padding-bottom: .25rem; color: var(--dsw-alias-label-primary, #20242a); }
      .dw-settings-page, .dw-settings-page * { box-sizing: border-box; }
      .dw-settings-form { display: flex; flex-direction: column; gap: .75rem; min-width: 0; }
      .dw-settings-head { display: flex; flex-direction: column; gap: .375rem; min-width: 0; }
      .dw-settings-toolbar { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: .75rem; min-width: 0; }
      .dw-settings-title { margin: 0; font-size: 1rem; line-height: 1.5rem; font-weight: 500; }
      .dw-settings-intro { margin: 0; font-size: .875rem; line-height: 1.375rem; color: var(--dsw-alias-label-tertiary, #8a919c); }
      .dw-settings-section { display: flex; flex-direction: column; gap: .75rem; min-width: 0; }
      .dw-settings-section + .dw-settings-section { padding-top: .75rem; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      .dw-settings-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: .5rem; }
      .dw-settings-advanced { border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); padding-top: .75rem; }
      .dw-settings-advanced > summary { cursor: pointer; color: var(--dsw-alias-label-secondary, #68707c); font-size: .8125rem; font-weight: 600; line-height: 1.5; }
      .dw-settings-advanced > summary:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4b63d8); outline-offset: 2px; border-radius: .25rem; }
      .dw-settings-advanced-body { display: flex; flex-direction: column; gap: .75rem; margin-top: .75rem; min-width: 0; }
      .dw-settings-subtitle { margin: 0; font-size: .9375rem; line-height: 1.4; font-weight: 600; }
      .dw-settings-discovery { display: flex; flex-direction: column; gap: .75rem; margin-top: .25rem; padding-top: .75rem; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      .dw-settings-subgroup { display: flex; flex-direction: column; gap: .375rem; min-width: 0; }
      .dw-discovery-group-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: .375rem .5rem; }
      .dw-env-target { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; overflow-wrap: anywhere; }
      .dw-sheet-overlay { position: absolute; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center; padding: 1rem; background: color-mix(in srgb, var(--dsw-alias-label-primary, #20242a) 28%, transparent); }
      .dw-sheet { display: flex; flex-direction: column; width: min(35rem, 92vw); max-height: calc(100% - 2rem); overflow: hidden; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l2, rgba(127,135,148,.3)); border-radius: 1rem; box-shadow: 0 1.5rem 4rem rgba(0,0,0,.24); }
      .dw-sheet-form { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
      .dw-sheet-head { flex: none; padding: 1.25rem 1.5rem .75rem; }
      .dw-sheet-title { margin: 0; font-size: 1.125rem; font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
      .dw-sheet-body { display: flex; flex: 1 1 auto; flex-direction: column; gap: .75rem; min-height: 0; padding: 0 1.5rem 1rem; overflow-y: auto; }
      .dw-sheet-foot { position: sticky; bottom: 0; display: flex; flex: none; flex-wrap: wrap; justify-content: flex-end; gap: .5rem; padding: .875rem 1.5rem 1rem; background: var(--dsw-alias-bg-layer-1, #fff); border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      @media (max-width: 899px) {
        .dw-header { flex-direction: column; align-items: flex-start; }
        .dw-header-actions { width: 100%; margin-left: 0; }
        .dw-body--detail { grid-template-columns: minmax(0, 1fr); }
        .dw-lanes { grid-auto-flow: row; grid-auto-columns: auto; grid-template-columns: minmax(0, 1fr); overflow-x: visible; }
        .dw-lane { min-width: 0; }
        .dw-detail { position: absolute; top: 0; right: 0; bottom: 0; z-index: 30; width: 100%; max-width: none; max-height: none; border-radius: 0; box-shadow: -1rem 0 2.5rem rgba(0,0,0,.18); }
        .dw-scrim { display: block; position: absolute; inset: 0; z-index: 29; background: color-mix(in srgb, var(--dsw-alias-label-primary, #20242a) 24%, transparent); }
        .dw-page { gap: .75rem; padding: 1rem; }
        .dw-form-grid { grid-template-columns: minmax(0, 1fr); }
      }
      @media (max-width: 559px) {
        .dw-header-actions .dw-button--new { width: 100%; }
        .dw-filter { width: 100%; }
        .dw-filter-button { flex: 1 0 auto; }
        .dw-sheet-overlay { align-items: stretch; padding: 0; }
        .dw-sheet { width: 100%; max-width: none; height: 100%; max-height: 100%; border-radius: 0; }
      }
      @media (prefers-reduced-motion: reduce) {
        .dw-root *, .dw-root *::before, .dw-root *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
      }
    `

    function defaultT(key) { return key }

    function errorMessage(error) {
      if (error && typeof error.message === 'string') return error.message
      if (typeof error === 'string') return error
      return ''
    }

    async function readJsonResponse(response) {
      let data = null
      try {
        data = await response.json()
      } catch (error) {
        const status = response && response.status !== undefined ? response.status : 'error'
        throw new Error('HTTP ' + status)
      }
      if (!response || !response.ok || data === null || typeof data !== 'object' || data.ok !== true) {
        const status = response && response.status !== undefined ? response.status : 'error'
        const message = data && typeof data.message === 'string' && data.message ? data.message : 'HTTP ' + status
        const failure = new Error(message)
        if (data && typeof data.code === 'string') failure.code = data.code
        throw failure
      }
      return data
    }

    async function requestJson(url, options) {
      const opts = options || {}
      const headers = Object.assign({ accept: 'application/json' }, GUARD_HEADERS)
      if (opts.headers) Object.assign(headers, opts.headers)
      const init = { method: opts.method || 'GET', credentials: 'same-origin', cache: 'no-store', headers: headers }
      if (opts.body !== undefined) {
        headers['content-type'] = 'application/json'
        init.body = JSON.stringify(opts.body)
      }
      const response = await fetch(url, init)
      return readJsonResponse(response)
    }

    async function loadState() {
      const data = await requestJson(API_STATE)
      return data.state && typeof data.state === 'object' ? data.state : { board: { name: '' }, tasks: [], workspaces: [], serverTime: 0 }
    }

    async function loadTask(taskId) {
      const data = await requestJson(API_TASK + '?taskId=' + encodeURIComponent(String(taskId)))
      const view = data.view || null
      if (view && Array.isArray(data.reviews)) view.reviews = data.reviews
      return view
    }

    function buildCreateTaskPayload(input) {
      const source = input || {}
      const payload = {
        action: 'create-task',
        title: String(source.title || '').trim(),
        description: typeof source.description === 'string' ? source.description : '',
        priority: PRIORITIES.indexOf(source.priority) !== -1 ? source.priority : 'normal',
      }
      if (source.workspace && typeof source.workspace === 'object') {
        const workspace = {}
        if (typeof source.workspace.workspaceId === 'string' && source.workspace.workspaceId) workspace.workspaceId = source.workspace.workspaceId
        if (typeof source.workspace.cwd === 'string' && source.workspace.cwd) workspace.cwd = source.workspace.cwd
        if (workspace.workspaceId || workspace.cwd) payload.workspace = workspace
      }
      return payload
    }

    async function createTask(input) {
      return requestJson(API_ACTION, { method: 'POST', body: buildCreateTaskPayload(input) })
    }

    function buildAssignPayload(taskId, assignee) {
      const source = assignee || {}
      if (source.kind === 'unassigned') return { action: 'assign-task', taskId: taskId, assignee: { kind: 'unassigned' } }
      const kind = source.kind === 'session' ? 'session' : 'agent'
      const id = typeof source.id === 'string' ? source.id.trim() : ''
      const payload = { action: 'assign-task', taskId: taskId, assignee: { kind: kind, id: id } }
      if (typeof source.name === 'string' && source.name.trim()) payload.assignee.name = source.name.trim()
      return payload
    }

    async function assignTask(taskId, assignee) {
      return requestJson(API_ACTION, { method: 'POST', body: buildAssignPayload(taskId, assignee) })
    }

    function buildUpdatePayload(taskId, input) {
      const source = input || {}
      const payload = { action: 'update-task', taskId: taskId }
      if (source.title !== undefined) payload.title = String(source.title).trim()
      if (source.description !== undefined) payload.description = typeof source.description === 'string' ? source.description : ''
      if (source.priority !== undefined) payload.priority = PRIORITIES.indexOf(source.priority) !== -1 ? source.priority : 'normal'
      if (source.workspace !== undefined) {
        if (source.workspace === null) payload.workspace = null
        else if (typeof source.workspace === 'object') {
          const workspace = {}
          if (typeof source.workspace.workspaceId === 'string' && source.workspace.workspaceId) workspace.workspaceId = source.workspace.workspaceId
          if (typeof source.workspace.cwd === 'string' && source.workspace.cwd) workspace.cwd = source.workspace.cwd
          payload.workspace = Object.keys(workspace).length > 0 ? workspace : null
        }
      }
      if (Array.isArray(source.blockedBy)) {
        const seen = {}
        const blockedBy = []
        source.blockedBy.forEach(function (entry) {
          const id = typeof entry === 'string' ? entry.trim() : ''
          if (!id || seen[id]) return
          seen[id] = true
          blockedBy.push(id)
        })
        payload.blockedBy = blockedBy
      }
      if (typeof source.expectedRevision === 'number' && Number.isInteger(source.expectedRevision) && source.expectedRevision >= 1) {
        payload.expectedRevision = source.expectedRevision
      }
      return payload
    }

    async function updateTask(taskId, input) {
      return requestJson(API_ACTION, { method: 'POST', body: buildUpdatePayload(taskId, input) })
    }

    function buildStartPayload(taskId, options) {
      const opts = options || {}
      const sessionId = typeof opts.sessionId === 'string' ? opts.sessionId.trim() : ''
      if (sessionId) return { action: 'start-task', taskId: taskId, target: 'session', sessionId: sessionId }
      return { action: 'start-task', taskId: taskId, target: 'new-session' }
    }

    async function startTask(taskId, options) {
      return requestJson(API_ACTION, { method: 'POST', body: buildStartPayload(taskId, options) })
    }

    function buildRunAgentPayload(taskId, agentId) {
      return { action: 'run-agent', taskId: taskId, agentId: String(agentId || '').trim() }
    }

    async function runAgent(taskId, agentId) {
      return requestJson(API_ACTION, { method: 'POST', body: buildRunAgentPayload(taskId, agentId) })
    }

    function buildSetTaskAgentsPayload(taskId, selection) {
      const source = selection || {}
      const payload = { action: 'set-task-agents', taskId: taskId }
      if (Object.prototype.hasOwnProperty.call(source, 'executeAgentId')) payload.executeAgentId = source.executeAgentId
      if (Object.prototype.hasOwnProperty.call(source, 'reviewAgentIds')) payload.reviewAgentIds = source.reviewAgentIds
      return payload
    }

    async function setTaskAgents(taskId, selection) {
      return requestJson(API_ACTION, { method: 'POST', body: buildSetTaskAgentsPayload(taskId, selection) })
    }

    function buildRejectPayload(taskId, reason) {
      const payload = { action: 'reject-task', taskId: taskId }
      const text = typeof reason === 'string' ? reason.trim() : ''
      if (text) payload.reason = text
      return payload
    }

    async function rejectTask(taskId, reason) {
      return requestJson(API_ACTION, { method: 'POST', body: buildRejectPayload(taskId, reason) })
    }

    async function acceptTask(taskId) {
      return requestJson(API_ACTION, { method: 'POST', body: { action: 'accept-task', taskId: taskId } })
    }

    async function unblockTask(taskId) {
      return requestJson(API_ACTION, { method: 'POST', body: { action: 'unblock-task', taskId: taskId } })
    }

    function buildAnswerBlockPayload(taskId, option, text) {
      const payload = { action: 'answer-block', taskId: taskId }
      const selected = typeof option === 'string' ? option.trim() : ''
      const answer = typeof text === 'string' ? text.trim() : ''
      if (selected) payload.option = selected
      if (answer) payload.text = answer
      return payload
    }

    async function answerBlock(taskId, option, text) {
      return requestJson(API_ACTION, { method: 'POST', body: buildAnswerBlockPayload(taskId, option, text) })
    }

    function latestBlockQuestion(runs) {
      const list = Array.isArray(runs) ? runs : []
      for (let index = list.length - 1; index >= 0; index -= 1) {
        const run = list[index]
        if (run && run.status === 'blocked' && run.question && typeof run.question === 'object') return run.question
      }
      return null
    }

    async function cancelTask(taskId) {
      return requestJson(API_ACTION, { method: 'POST', body: { action: 'cancel-task', taskId: taskId } })
    }

    async function runReview(taskId, agentIds) {
      const body = { action: 'run-review', taskId: taskId }
      if (Array.isArray(agentIds)) body.agentIds = agentIds
      return requestJson(API_ACTION, { method: 'POST', body: body })
    }

    function buildSaveAgentPayload(agent, originalId) {
      const payload = { action: 'save-agent', agent: agent }
      if (typeof originalId === 'string' && originalId) payload.originalId = originalId
      return payload
    }

    async function saveAgent(agent, originalId) {
      return requestJson(API_ACTION, { method: 'POST', body: buildSaveAgentPayload(agent, originalId) })
    }

    async function deleteAgent(agentId) {
      return requestJson(API_ACTION, { method: 'POST', body: { action: 'delete-agent', agentId: agentId } })
    }

    async function discoverAgents(environmentIds) {
      const body = { action: 'discover-agents' }
      if (Array.isArray(environmentIds)) {
        const list = []
        environmentIds.forEach(function (environmentId) {
          if (typeof environmentId !== 'string') return
          const value = environmentId.trim()
          if (value && list.indexOf(value) === -1) list.push(value)
        })
        if (list.length > 0) body.environmentIds = list
      }
      return requestJson(API_ACTION, { method: 'POST', body: body })
    }

    async function saveEnvironment(environment, originalId) {
      const payload = { action: 'save-environment', environment: environment }
      if (typeof originalId === 'string' && originalId) payload.originalId = originalId
      return requestJson(API_ACTION, { method: 'POST', body: payload })
    }

    async function deleteEnvironment(environmentId) {
      return requestJson(API_ACTION, { method: 'POST', body: { action: 'delete-environment', environmentId: environmentId } })
    }

    function actionsForStatus(status) {
      const list = ACTIONS_BY_STATUS[status]
      return Array.isArray(list) ? list.slice() : []
    }

    function capabilities(status) {
      const actions = actionsForStatus(status)
      return {
        runNew: actions.indexOf('run-new') !== -1,
        runSession: actions.indexOf('run-session') !== -1,
        assign: actions.indexOf('assign') !== -1,
        edit: actions.indexOf('edit') !== -1,
        accept: actions.indexOf('accept') !== -1,
        reject: actions.indexOf('reject') !== -1,
        unblock: actions.indexOf('unblock') !== -1,
        cancel: actions.indexOf('cancel') !== -1,
      }
    }

    function computeStats(tasks) {
      const list = Array.isArray(tasks) ? tasks : []
      const stats = { total: list.length }
      STATUSES.forEach(function (status) { stats[status] = 0 })
      list.forEach(function (task) {
        if (task && STATUSES.indexOf(task.status) !== -1) stats[task.status] += 1
      })
      return stats
    }

    function findTask(tasks, id) {
      if (!Array.isArray(tasks)) return null
      for (let i = 0; i < tasks.length; i += 1) {
        if (tasks[i] && tasks[i].id === id) return tasks[i]
      }
      return null
    }

    function isObject(value) {
      return value !== null && typeof value === 'object'
    }

    function statusesForFilter(filter) {
      const list = FILTER_STATUSES[filter]
      return Array.isArray(list) ? list.slice() : []
    }

    function statusInFilter(status, filter) {
      return statusesForFilter(filter).indexOf(status) !== -1
    }

    function tasksForFilter(tasks, filter) {
      const list = Array.isArray(tasks) ? tasks : []
      const statuses = statusesForFilter(filter)
      return list.filter(function (task) { return task && statuses.indexOf(task.status) !== -1 })
    }

    function filterCounts(tasks) {
      const list = Array.isArray(tasks) ? tasks : []
      const counts = { active: 0, completed: 0, all: 0 }
      list.forEach(function (task) {
        if (!task || STATUSES.indexOf(task.status) === -1) return
        counts.all += 1
        if (statusInFilter(task.status, 'active')) counts.active += 1
        if (statusInFilter(task.status, 'completed')) counts.completed += 1
      })
      return counts
    }

    function filterAfterAction(action) {
      const key = typeof action === 'string' ? action : ''
      if (Object.prototype.hasOwnProperty.call(FILTER_AFTER_ACTION, key)) return FILTER_AFTER_ACTION[key]
      return null
    }

    function normalizeAssigneeKind(assignee) {
      if (!isObject(assignee) || typeof assignee.kind !== 'string' || !assignee.kind) return 'unassigned'
      return assignee.kind
    }

    function assignedSessionId(assignee) {
      if (!isObject(assignee)) return ''
      if (assignee.kind !== 'agent' && assignee.kind !== 'session') return ''
      return typeof assignee.id === 'string' ? assignee.id.trim() : ''
    }

    function executionActorForAgent(agent) {
      if (!isObject(agent)) return { id: '', name: '' }
      const id = typeof agent.id === 'string' ? agent.id.trim() : ''
      const name = typeof agent.name === 'string' && agent.name.trim() ? agent.name.trim() : id
      return { id: id ? 'agent:' + id : '', name: name }
    }

    function agentCanClaimTask(agent, task) {
      if (!isObject(agent) || !isObject(task)) return false
      const assignee = isObject(task.assignee) ? task.assignee : { kind: 'unassigned' }
      if (assignee.kind === 'unassigned') return true
      if (assignee.kind === 'human') return false
      if (assignee.kind !== 'agent' && assignee.kind !== 'session') return false
      const actor = executionActorForAgent(agent)
      const idMatch = typeof assignee.id === 'string' && assignee.id === actor.id
      const nameMatch = typeof assignee.name === 'string' && assignee.name === actor.name
      return idMatch || nameMatch
    }

    function eligibleAgentsForTask(agents, task) {
      const list = Array.isArray(agents) ? agents.filter(function (agent) { return isObject(agent) && typeof agent.id === 'string' && agent.id }) : []
      if (!isObject(task)) return list
      return list.filter(function (agent) { return agentCanClaimTask(agent, task) })
    }

    function taskAgentSelection(taskAgents, taskId) {
      if (!isObject(taskAgents) || typeof taskId !== 'string' || !taskId) return {}
      const selection = taskAgents[taskId]
      return isObject(selection) ? selection : {}
    }

    function selectedReviewAgentIds(agents, selection) {
      const list = Array.isArray(agents) ? agents.filter(function (agent) { return isObject(agent) && typeof agent.id === 'string' && agent.id }) : []
      if (isObject(selection) && Array.isArray(selection.reviewAgentIds)) {
        const wanted = {}
        selection.reviewAgentIds.forEach(function (id) { if (typeof id === 'string') wanted[id] = true })
        return list.filter(function (agent) { return wanted[agent.id] === true }).map(function (agent) { return agent.id })
      }
      return list.map(function (agent) { return agent.id })
    }

    function defaultExecutionAgentId(eligibleAgents, selection) {
      const list = Array.isArray(eligibleAgents) ? eligibleAgents : []
      const saved = isObject(selection) && typeof selection.executeAgentId === 'string' ? selection.executeAgentId : ''
      if (saved && list.some(function (agent) { return agent && agent.id === saved })) return saved
      return list.length > 0 && list[0] && typeof list[0].id === 'string' ? list[0].id : ''
    }

    function reviewSelectionPatch(agents, orderedIds) {
      const ids = Array.isArray(orderedIds) ? orderedIds.slice() : []
      const total = Array.isArray(agents) ? agents.length : 0
      return ids.length === total ? { reviewAgentIds: null } : { reviewAgentIds: ids }
    }

    function reviewAgentIdsForRun(selection, displayedIds) {
      if (isObject(selection) && Array.isArray(selection.reviewAgentIds)) {
        return Array.isArray(displayedIds) ? displayedIds.slice() : []
      }
      return undefined
    }

    const AGENT_PRESETS = {
      claude: { command: 'claude', args: ['-p'] },
      codex: { command: 'codex', args: ['exec', '--skip-git-repo-check', '-'] },
      pi: { command: 'pi', args: ['-p', '--no-session'] },
      kimi: { command: '/bin/sh', args: ['-c', 'exec kimi -p "$(cat)" --output-format text'] },
    }

    function commandBase(value) {
      const text = String(value || '')
      const index = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'))
      return index === -1 ? text : text.slice(index + 1)
    }

    function agentInvocationForPreset(preset) {
      const entry = AGENT_PRESETS[preset]
      return entry ? { command: entry.command, args: entry.args.slice() } : { command: '', args: [] }
    }

    function agentPresetFor(agent) {
      if (!isObject(agent)) return 'custom'
      const command = typeof agent.command === 'string' ? agent.command.trim() : ''
      const args = Array.isArray(agent.args) ? agent.args : []
      const base = commandBase(command)
      const keys = ['claude', 'codex', 'pi']
      for (let index = 0; index < keys.length; index += 1) {
        const preset = keys[index]
        const invocation = AGENT_PRESETS[preset]
        if (base === commandBase(invocation.command) && args.length === invocation.args.length && args.every(function (value, i) { return value === invocation.args[i] })) return preset
      }
      if ((base === 'sh' || base === 'bash') && args.length === 2 && args[0] === '-c' && typeof args[1] === 'string' && args[1].includes('kimi') && args[1].includes(' -p ') && args[1].includes('--output-format')) return 'kimi'
      return 'custom'
    }

    function agentSummary(agent) {
      if (!isObject(agent)) return ''
      const kind = agent.kind === 'remote' ? 'remote' : 'local'
      const parts = []
      if (kind === 'remote') {
        const user = agent.user ? String(agent.user) + '@' : ''
        const port = agent.port ? ':' + String(agent.port) : ''
        parts.push('ssh ' + user + String(agent.host || '') + port)
      }
      if (agent.cwd) parts.push('cwd ' + String(agent.cwd))
      let invocation = String(agent.command || '')
      if (Array.isArray(agent.args) && agent.args.length > 0) invocation += ' ' + agent.args.join(' ')
      if (invocation.length > 80) invocation = invocation.slice(0, 77) + '…'
      if (invocation) parts.push(invocation)
      return parts.join(' · ')
    }

    function environmentList(environments) {
      if (!Array.isArray(environments)) return []
      const list = environments.filter(function (entry) { return isObject(entry) && typeof entry.id === 'string' && entry.id })
      if (!list.some(function (entry) { return entry.id === 'local' })) {
        list.unshift({ id: 'local', name: 'Local', kind: 'local' })
      }
      return list
    }

    function environmentById(environments, id) {
      const list = environmentList(environments)
      for (let index = 0; index < list.length; index += 1) {
        if (list[index].id === id) return list[index]
      }
      return null
    }

    function environmentSummary(environment, t) {
      if (!isObject(environment)) return ''
      if (environment.kind !== 'remote') return t ? t('environments.localMachine') : 'This machine'
      const user = environment.user ? String(environment.user) + '@' : ''
      const port = environment.port ? ':' + String(environment.port) : ''
      return 'ssh ' + user + String(environment.host || '') + port
    }

    function agentEnvironmentId(agent, environments) {
      if (!isObject(agent)) return 'local'
      const list = environmentList(environments)
      if (typeof agent.environmentId === 'string' && list.some(function (entry) { return entry.id === agent.environmentId })) return agent.environmentId
      if (agent.kind === 'remote') {
        const match = list.find(function (entry) {
          return entry.kind === 'remote' && entry.host === agent.host && (entry.user || '') === (agent.user || '') && (entry.port || 0) === (agent.port || 0)
        })
        if (match) return match.id
      }
      return 'local'
    }

    function agentEnvironment(agent, environments) {
      const id = agentEnvironmentId(agent, environments)
      return environmentById(environments, id) || { id: 'local', name: 'Local', kind: 'local' }
    }

    function agentEnvironmentName(agent, environments, t) {
      const environment = agentEnvironment(agent, environments)
      if (typeof environment.name === 'string' && environment.name) return environment.name
      return environment.kind === 'remote' ? String(environment.host || 'Remote') : (t ? t('review.kind.local') : 'Local')
    }

    function agentSelectionLabel(agent, environments, t) {
      if (!isObject(agent)) return ''
      const name = String(agent.name || agent.id || '')
      const environmentName = agentEnvironmentName(agent, environments, t)
      return name + ' · ' + environmentName
    }

    function buildEnvironmentDiscovery(environments, scans) {
      const list = environmentList(environments)
      const byId = {}
      ;(Array.isArray(scans) ? scans : []).forEach(function (scan) {
        if (isObject(scan) && typeof scan.environmentId === 'string') byId[scan.environmentId] = scan
      })
      const orderedScans = list.map(function (environment) { return byId[environment.id] }).filter(Boolean)
      const local = []
      const remote = []
      orderedScans.forEach(function (scan) {
        const agents = Array.isArray(scan.agents) ? scan.agents : []
        if (scan.kind === 'local') {
          agents.forEach(function (entry) { local.push(entry) })
        } else {
          remote.push({ host: scan.host, agents: agents, error: scan.error || null, environmentId: scan.environmentId, environmentName: scan.environmentName })
        }
      })
      return { local: local, remote: remote, environmentScans: orderedScans }
    }

    function primaryActionForStatus(status, assignee, options) {
      const kind = normalizeAssigneeKind(assignee)
      if (status === 'open') {
        if (kind === 'agent' || kind === 'session') return 'run-assigned'
        if (kind === 'human') return null
        return 'run-new'
      }
      if (status === 'review') return 'accept'
      if (status === 'blocked') return options && options.hasQuestion ? 'answer' : 'unblock'
      return null
    }

    function actionGroupsForTask(task, options) {
      const status = task && typeof task.status === 'string' ? task.status : ''
      const assignee = task && task.assignee
      const kind = normalizeAssigneeKind(assignee)
      const primaryAction = primaryActionForStatus(status, assignee, options)
      const primary = primaryAction ? [primaryAction] : []
      let secondary = []
      let overflow = []
      if (status === 'open') {
        if (kind !== 'human') secondary = options && options.hasAgents ? ['run-agent', 'run-session'] : ['run-session']
        overflow = ['edit', 'assign', 'cancel']
      } else if (status === 'review') {
        secondary = ['reject']
        overflow = ['edit']
      } else if (status === 'in_progress') {
        overflow = ['edit', 'cancel']
      } else if (status === 'blocked') {
        overflow = options && options.hasQuestion ? ['unblock', 'edit', 'cancel'] : ['edit', 'cancel']
      }
      return { primary: primary, secondary: secondary, overflow: overflow }
    }

    function escapeAction(state) {
      const source = state || {}
      if (source.sheetOpen) {
        if (source.busy === 'create') return null
        return 'sheet'
      }
      if (source.inspectorOpen) return 'inspector'
      return null
    }

    function focusElement(element) {
      if (!element || typeof element.focus !== 'function') return false
      try {
        element.focus()
        return true
      } catch (error) {
        return false
      }
    }

    function restoreFocus(preferred, fallback) {
      const candidates = [preferred, fallback]
      for (let i = 0; i < candidates.length; i += 1) {
        const element = candidates[i]
        if (!element || element.isConnected === false) continue
        if (focusElement(element)) return true
      }
      return false
    }

    function formatActor(actor, t) {
      if (!isObject(actor)) return ''
      const kind = typeof actor.kind === 'string' ? actor.kind : ''
      const kindLabel = kind ? t('assignee.kind.' + kind) : ''
      const id = typeof actor.id === 'string' && actor.id ? actor.id : ''
      const name = typeof actor.name === 'string' && actor.name && actor.name !== id ? actor.name : ''
      const detail = [id, name].filter(Boolean).join(' · ')
      if (kindLabel && detail) return kindLabel + ' · ' + detail
      return kindLabel || detail || ''
    }

    function formatAssignee(assignee, t) {
      if (!isObject(assignee) || !assignee.kind || assignee.kind === 'unassigned') return t('assignee.unassigned')
      const kindLabel = t('assignee.kind.' + assignee.kind)
      const detail = assignee.id || assignee.name || ''
      return detail ? kindLabel + ' · ' + detail : kindLabel
    }

    function formatWorkspace(workspace, t) {
      if (!isObject(workspace)) return t('detail.none')
      const parts = []
      if (typeof workspace.workspaceId === 'string' && workspace.workspaceId) parts.push(workspace.workspaceId)
      if (typeof workspace.cwd === 'string' && workspace.cwd) parts.push(workspace.cwd)
      return parts.length ? parts.join(' · ') : t('detail.none')
    }

    function uiLocale(t) {
      if (typeof t === 'function' && t('title') === ZH.title) return 'zh-CN'
      return 'en-US'
    }

    function reviewIsUnavailable(review) {
      return !!(review && (review.status === 'unavailable' || review.verdict === 'unavailable'))
    }

    function currentResultCompletedAt(task) {
      const result = task && task.result && typeof task.result === 'object' ? task.result : null
      return result && typeof result.completedAt === 'number' && isFinite(result.completedAt) ? result.completedAt : null
    }

    function latestReviewsForCurrentResult(reviews, task) {
      const list = Array.isArray(reviews) ? reviews : []
      const completedAt = currentResultCompletedAt(task)
      const latest = {}
      for (let i = 0; i < list.length; i += 1) {
        const review = list[i]
        if (!review || typeof review !== 'object') continue
        if (completedAt !== null && review.resultCompletedAt !== completedAt) continue
        const key = String(review.reviewerId || review.id || ('review-' + i))
        const previous = latest[key]
        const started = typeof review.startedAt === 'number' ? review.startedAt : 0
        const previousStarted = previous && typeof previous.startedAt === 'number' ? previous.startedAt : -1
        if (!previous || started >= previousStarted) latest[key] = review
      }
      return Object.keys(latest).map(function (key) { return latest[key] })
    }

    function localizeCaptureDetail(detail, t) {
      const text = String(detail || '').trim()
      if (!text) return ''
      const rules = [
        [/^so the recorded delivery base cannot be read$/i, 'review.reason.recordedBaseUnread'],
        [/^so the delivered revision cannot be read$/i, 'review.reason.revisionUnread'],
        [/^no recorded run base and origin\/HEAD, origin\/main, or origin\/master could not be resolved$/i, 'review.reason.noRecordedBase'],
        [/^merge-base with .+ did not resolve to a commit SHA$/i, 'review.reason.mergeBaseUnresolved'],
        [/^could not compute merge-base\b/i, 'review.reason.mergeBaseFailed'],
        [/^could not resolve the git repository root$/i, 'review.reason.repoRoot'],
      ]
      for (let i = 0; i < rules.length; i += 1) {
        if (rules[i][0].test(text)) return t(rules[i][1])
      }
      return text
    }

    function localizeUnavailableReason(reason, t) {
      const translate = typeof t === 'function' ? t : defaultT
      const text = String(reason || '').trim()
      if (!text) return translate('review.unavailableReason')
      if (uiLocale(translate) !== 'zh-CN') return text
      const rules = [
        [/^recorded delivery base exists but the workspace is not a git work tree/i, 'review.reason.notWorkTree'],
        [/^delivered commit\b.*\bis missing\b/i, 'review.reason.commitMissing'],
        [/^delivered revision is unavailable/i, 'review.reason.revisionUnavailable'],
        [/^delivery base is missing/i, 'review.reason.baseMissing'],
        [/^recorded delivery base/i, 'review.reason.recordedBase'],
        [/^executor workspace is missing/i, 'review.reason.workspaceMissing'],
        [/^could not read the executor git workspace/i, 'review.reason.gitUnreadable'],
        [/^could not resolve the git repository root/i, 'review.reason.repoRoot'],
        [/^could not generate the delivered patch/i, 'review.reason.patchFailed'],
        [/^delivered diff is too large/i, 'review.reason.patchTooLarge'],
        [/^remote executor is missing SSH host details/i, 'review.reason.remoteHostMissing'],
        [/^could not capture the delivered revision/i, 'review.reason.captureFailed'],
      ]
      for (let i = 0; i < rules.length; i += 1) {
        const match = text.match(rules[i][0])
        if (match) {
          const mapped = translate(rules[i][1])
          const rest = text.slice(match[0].length).replace(/^[:\s,，]+/, '').trim()
          if (!rest) {
            const sha = text.match(/\b[0-9a-f]{7,64}\b/i)
            return sha ? mapped + '：' + sha[0] : mapped
          }
          const sha = rest.match(/^[0-9a-f]{7,64}$/i)
          if (sha) return mapped + '：' + sha[0]
          const detail = localizeCaptureDetail(rest, translate)
          return mapped + '：' + detail
        }
      }
      return text
    }

    function pad2(value) {
      return value < 10 ? '0' + String(value) : String(value)
    }

    function formatTimestamp(value, t) {
      if (typeof value !== 'number' || !isFinite(value)) return ''
      const date = new Date(value)
      const locale = typeof t === 'string' ? t : uiLocale(t)
      if (locale === 'zh-CN' || locale === 'zh') {
        return date.getFullYear() + '/' + pad2(date.getMonth() + 1) + '/' + pad2(date.getDate()) + ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes())
      }
      try {
        return date.toLocaleString(locale || 'en-US', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      } catch (error) {
        return date.toISOString()
      }
    }

    function localizeEventValue(value, t) {
      if (typeof value !== 'string' || !value) return value
      if (typeof t !== 'function') return value
      if (value === 'changes requested') return t('action.rejectDefault')
      if (STATUSES.indexOf(value) !== -1) return t('status.' + value)
      if (RUN_STATUSES.indexOf(value) !== -1) return t('run.status.' + value)
      return value
    }

    function formatArtifact(artifact) {
      if (typeof artifact === 'string') return artifact
      if (!isObject(artifact)) return ''
      const path = typeof artifact.path === 'string' ? artifact.path : ''
      const label = typeof artifact.label === 'string' ? artifact.label : ''
      if (label && path && label !== path) return label + ' — ' + path
      return label || path
    }

    function summarizeEventData(event, t) {
      const data = event && event.data
      if (!isObject(data)) return ''
      if (typeof data.body === 'string' && data.body) return data.body
      if (typeof data.reason === 'string' && data.reason) {
        const reason = localizeEventValue(data.reason, t)
        if (data.question && typeof data.question === 'object' && typeof data.question.text === 'string' && data.question.text) {
          return reason + ' — ' + data.question.text
        }
        return reason
      }
      if (typeof data.error === 'string' && data.error) return data.error
      if (typeof data.status === 'string' && data.status) return localizeEventValue(data.status, t)
      if (typeof data.runId === 'string' && data.runId) {
        const rest = {}
        Object.keys(data).forEach(function (key) { if (key !== 'runId') rest[key] = data[key] })
        if (Object.keys(rest).length === 0) return data.runId
        try { return data.runId + ' ' + JSON.stringify(rest) } catch (error) { return data.runId }
      }
      try { return JSON.stringify(data) } catch (error) { return '' }
    }

    function isSafeHttpUrl(url) {
      if (typeof url !== 'string') return false
      const trimmed = url.trim()
      if (!trimmed || trimmed.length > 2000) return false
      if (/[\s<>"'`\\]/.test(trimmed)) return false
      for (let i = 0; i < trimmed.length; i += 1) {
        if (trimmed.charCodeAt(i) < 32) return false
      }
      const lower = trimmed.toLowerCase()
      if (lower.indexOf('http://') !== 0 && lower.indexOf('https://') !== 0) return false
      try {
        const parsed = new URL(trimmed)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      } catch (error) {
        return false
      }
    }

    function mdCharAt(source, index) {
      if (index < 0 || index >= source.length) return ''
      return source.charAt(index)
    }

    function isMdSpace(ch) {
      return ch === '' || /\s/.test(ch)
    }

    function isMdPunct(ch) {
      if (!ch || isMdSpace(ch)) return false
      if (/^[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]$/.test(ch)) return true
      try { return /\p{P}/u.test(ch) } catch (error) { return false }
    }

    function delimiterRunLength(source, index) {
      const ch = source.charAt(index)
      if (ch !== '*' && ch !== '_') return 0
      let length = 1
      while (source.charAt(index + length) === ch) length += 1
      return length
    }

    function delimiterFlanking(source, index, length) {
      const before = mdCharAt(source, index - 1)
      const after = mdCharAt(source, index + length)
      const left = !isMdSpace(after) && (!isMdPunct(after) || isMdSpace(before) || isMdPunct(before))
      const right = !isMdSpace(before) && (!isMdPunct(before) || isMdSpace(after) || isMdPunct(after))
      return { left: left, right: right }
    }

    function canOpenDelimiter(source, index, length, marker) {
      const flank = delimiterFlanking(source, index, length)
      if (marker === '_') return flank.left && (!flank.right || isMdPunct(mdCharAt(source, index - 1)))
      return flank.left
    }

    function canCloseDelimiter(source, index, length, marker) {
      const flank = delimiterFlanking(source, index, length)
      if (marker === '_') return flank.right && (!flank.left || isMdPunct(mdCharAt(source, index + length)))
      return flank.right
    }

    function findClosingDelimiter(source, from, marker, minLength) {
      let index = from
      while (index < source.length) {
        if (source.charAt(index) !== marker) {
          index += 1
          continue
        }
        const run = delimiterRunLength(source, index)
        if (run >= minLength && canCloseDelimiter(source, index, run, marker)) return index
        index += run
      }
      return -1
    }

    function renderInlineMarkdown(text) {
      const source = String(text || '')
      const nodes = []
      let i = 0
      let buffer = ''
      function flush() {
        if (!buffer) return
        nodes.push(buffer)
        buffer = ''
      }
      while (i < source.length) {
        const ch = source.charAt(i)
        if (ch === '`') {
          let ticks = 1
          while (source.charAt(i + ticks) === '`') ticks += 1
          const marker = '`'.repeat(ticks)
          const close = source.indexOf(marker, i + ticks)
          if (close !== -1) {
            flush()
            nodes.push(h('code', { className: 'dw-md-code' }, source.slice(i + ticks, close)))
            i = close + ticks
            continue
          }
        }
        if (ch === '[' && source.charAt(i - 1) !== '!') {
          const closeLabel = source.indexOf(']', i + 1)
          if (closeLabel !== -1 && source.charAt(closeLabel + 1) === '(') {
            const closeUrl = source.indexOf(')', closeLabel + 2)
            if (closeUrl !== -1) {
              const label = source.slice(i + 1, closeLabel)
              let href = source.slice(closeLabel + 2, closeUrl).trim()
              const space = href.search(/\s/)
              if (space !== -1) href = href.slice(0, space)
              if (isSafeHttpUrl(href)) {
                flush()
                nodes.push(h.apply(null, ['a', {
                  href: href,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'dw-md-link',
                }].concat(renderInlineMarkdown(label))))
                i = closeUrl + 1
                continue
              }
            }
          }
        }
        if (ch === '*' || ch === '_') {
          const run = delimiterRunLength(source, i)
          if (run >= 2 && canOpenDelimiter(source, i, run, ch)) {
            const close = findClosingDelimiter(source, i + run, ch, 2)
            if (close !== -1 && close > i + run) {
              flush()
              nodes.push(h.apply(null, ['strong', null].concat(renderInlineMarkdown(source.slice(i + 2, close)))))
              i = close + 2
              continue
            }
          }
          if (canOpenDelimiter(source, i, run, ch)) {
            const close = findClosingDelimiter(source, i + run, ch, 1)
            if (close !== -1 && close > i + run) {
              flush()
              nodes.push(h.apply(null, ['em', null].concat(renderInlineMarkdown(source.slice(i + 1, close)))))
              i = close + 1
              continue
            }
          }
          buffer += source.slice(i, i + run)
          i += run
          continue
        }
        buffer += ch
        i += 1
      }
      flush()
      return nodes
    }

    function markdownFence(line) {
      const match = String(line || '').match(/^ {0,3}(```+|~~~+)(.*)$/)
      if (!match) return null
      return { marker: match[1].charAt(0), size: match[1].length, info: match[2] }
    }

    function markdownHeading(line) {
      const match = String(line || '').match(/^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+\s*)?$/)
      if (!match) return null
      return { level: match[1].length, text: match[2] }
    }

    function markdownQuote(line) {
      const match = String(line || '').match(/^ {0,3}>\s?(.*)$/)
      return match ? match[1] : null
    }

    function markdownListItem(line) {
      const match = String(line || '').match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)
      if (!match) return null
      const indent = match[1].replace(/\t/g, '  ').length
      const ordered = /^\d/.test(match[2])
      return { indent: indent, ordered: ordered, text: match[3] }
    }

    function isMarkdownBlockStart(line) {
      return !!(markdownFence(line) || markdownHeading(line) || markdownQuote(line) !== null || markdownListItem(line))
    }

    function renderMarkdownBlocks(lines) {
      const blocks = []
      let i = 0
      while (i < lines.length) {
        const line = lines[i]
        if (/^\s*$/.test(line)) {
          i += 1
          continue
        }
        const fence = markdownFence(line)
        if (fence) {
          const body = []
          i += 1
          while (i < lines.length) {
            const close = markdownFence(lines[i])
            if (close && close.marker === fence.marker && close.size >= fence.size && /^\s*$/.test(close.info)) break
            body.push(lines[i])
            i += 1
          }
          if (i < lines.length) i += 1
          blocks.push(h('pre', { className: 'dw-md-pre' }, h('code', null, body.join('\n'))))
          continue
        }
        const heading = markdownHeading(line)
        if (heading) {
          const tag = 'h' + heading.level
          blocks.push(h.apply(null, [tag, { className: 'dw-md-h dw-md-h' + heading.level }].concat(renderInlineMarkdown(heading.text))))
          i += 1
          continue
        }
        if (markdownQuote(line) !== null) {
          const quoted = []
          while (i < lines.length && markdownQuote(lines[i]) !== null) {
            quoted.push(markdownQuote(lines[i]))
            i += 1
          }
          blocks.push(h.apply(null, ['blockquote', { className: 'dw-md-quote' }].concat(renderMarkdownBlocks(quoted))))
          continue
        }
        const firstItem = markdownListItem(line)
        if (firstItem && firstItem.indent < 2) {
          const ordered = firstItem.ordered
          const items = []
          while (i < lines.length) {
            if (/^\s*$/.test(lines[i])) {
              const next = i + 1 < lines.length ? markdownListItem(lines[i + 1]) : null
              if (!next) break
              i += 1
              continue
            }
            const item = markdownListItem(lines[i])
            if (!item) break
            if (item.indent >= 2) {
              if (!items.length) break
              const nestedOrdered = item.ordered
              const nested = []
              while (i < lines.length) {
                const child = markdownListItem(lines[i])
                if (!child || child.indent < 2) break
                nested.push(h.apply(null, ['li', null].concat(renderInlineMarkdown(child.text))))
                i += 1
              }
              const last = items[items.length - 1]
              last.nested = h.apply(null, [nestedOrdered ? 'ol' : 'ul', { className: 'dw-md-list' }].concat(nested))
              continue
            }
            if (item.ordered !== ordered) break
            items.push({ text: item.text, nested: null })
            i += 1
          }
          const listChildren = items.map(function (item, index) {
            const children = renderInlineMarkdown(item.text)
            if (item.nested) children.push(item.nested)
            return h.apply(null, ['li', { key: 'item-' + index }].concat(children))
          })
          blocks.push(h.apply(null, [ordered ? 'ol' : 'ul', { className: 'dw-md-list' }].concat(listChildren)))
          continue
        }
        const para = [line]
        i += 1
        while (i < lines.length && !/^\s*$/.test(lines[i]) && !isMarkdownBlockStart(lines[i])) {
          para.push(lines[i])
          i += 1
        }
        blocks.push(h.apply(null, ['p', { className: 'dw-md-p' }].concat(renderInlineMarkdown(para.join(' ')))))
      }
      return blocks
    }

    function renderMarkdown(source) {
      const text = source == null ? '' : String(source).replace(/\r\n/g, '\n').replace(/\r/g, '\n')
      if (!text) return []
      return renderMarkdownBlocks(text.split('\n'))
    }

    function MarkdownView(props) {
      const source = props && props.source != null ? String(props.source) : ''
      const nodes = renderMarkdown(source)
      const className = 'dw-md' + (props && props.className ? ' ' + props.className : '')
      return h.apply(null, ['div', { className: className }].concat(nodes))
    }

    function firstContentLine(text) {
      const lines = String(text || '').split(/\r?\n/)
      let inFence = false
      for (let i = 0; i < lines.length; i += 1) {
        let line = lines[i].replace(/^\s+|\s+$/g, '')
        if (/^(```+|~~~+)/.test(line)) {
          inFence = !inFence
          continue
        }
        if (inFence || !line) continue
        line = line.replace(/^#{1,6}\s+/, '').replace(/^>\s?/, '').replace(/^[-*+]\s+/, '').replace(/^\d+[.)]\s+/, '')
        line = line.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1').replace(/`+/g, '').replace(/[*_]{1,2}/g, '')
        line = line.replace(/^\s+|\s+$/g, '')
        if (line) return line
      }
      return ''
    }

    function cardSnippet(task, t) {
      if (!task || typeof task !== 'object') return ''
      const translate = typeof t === 'function' ? t : defaultT
      if (task.status === 'blocked' && typeof task.lastError === 'string' && task.lastError) {
        return (typeof t === 'function' ? translate('card.snippetQuestion') : '') + firstContentLine(task.lastError)
      }
      const result = task.result && typeof task.result === 'object' ? task.result : null
      if (result && typeof result.rejectionReason === 'string' && result.rejectionReason) {
        return (typeof t === 'function' ? translate('card.snippetRejected') : '') + firstContentLine(result.rejectionReason)
      }
      if (result && typeof result.summary === 'string' && result.summary) return firstContentLine(result.summary)
      if (typeof task.lastError === 'string' && task.lastError) return firstContentLine(task.lastError)
      return ''
    }

    function detailSectionOrder(status) {
      if (status === 'open' || status === 'in_progress') {
        return ['description', 'result', 'reviews', 'executions', 'context', 'activity']
      }
      return ['result', 'reviews', 'executions', 'context', 'activity']
    }

    function taskHasBlockQuestion(runs) {
      const question = latestBlockQuestion(runs)
      if (!question || typeof question !== 'object') return false
      if (typeof question.text === 'string' && question.text.trim()) return true
      return Array.isArray(question.options) && question.options.some(function (entry) {
        return entry && typeof entry.label === 'string' && entry.label
      })
    }

    function isLongSection(source, limit) {
      const maxLines = typeof limit === 'number' && limit > 0 ? limit : 12
      const text = source == null ? '' : String(source)
      if (!text) return false
      const lines = text.split(/\n/)
      if (lines.length > maxLines) return true
      let visual = 0
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i]
        const width = /[\u3400-\u9fff]/.test(line) ? 28 : 64
        visual += Math.max(1, Math.ceil(Math.max(line.length, 1) / width))
        if (visual > maxLines) return true
      }
      return false
    }

    function CollapsibleBlock(props) {
      const t = props && typeof props.t === 'function' ? props.t : defaultT
      const [expanded, setExpanded] = React.useState(false)
      const long = !!(props && props.long)
      const collapsed = long && !expanded
      return h('div', { className: 'dw-collapse' + (collapsed ? ' dw-collapse--clamped' : '') },
        h('div', { className: 'dw-collapse-body' }, props ? props.children : null),
        long ? h('button', {
          type: 'button',
          className: 'dw-button dw-button--quiet dw-button--small dw-collapse-toggle',
          'aria-expanded': expanded ? 'true' : 'false',
          onClick: function () { setExpanded(!expanded) },
        }, expanded ? t('detail.showLess') : t('detail.showMore')) : null
      )
    }

    function MarkdownSection(props) {
      const source = props && props.source != null ? String(props.source) : ''
      return h(CollapsibleBlock, { t: props && props.t, long: isLongSection(source) },
        h(MarkdownView, { source: source, className: props && props.className })
      )
    }

    function workspaceOptionValue(workspace) {
      if (!isObject(workspace)) return ''
      return workspace.id || workspace.workspaceId || workspace.path || workspace.cwd || ''
    }

    function toTaskWorkspace(workspace) {
      if (!isObject(workspace)) return null
      const result = {}
      const id = workspace.id || workspace.workspaceId
      const cwd = workspace.path || workspace.cwd
      if (id) result.workspaceId = id
      if (cwd) result.cwd = cwd
      if (!result.workspaceId && !result.cwd) return null
      return result
    }

    function compareTasks(a, b) {
      const rankA = PRIORITY_RANK[a && a.priority] !== undefined ? PRIORITY_RANK[a.priority] : 2
      const rankB = PRIORITY_RANK[b && b.priority] !== undefined ? PRIORITY_RANK[b.priority] : 2
      if (rankA !== rankB) return rankA - rankB
      const timeA = a && typeof a.createdAt === 'number' ? a.createdAt : 0
      const timeB = b && typeof b.createdAt === 'number' ? b.createdAt : 0
      if (timeA !== timeB) return timeB - timeA
      return String(a && a.id).localeCompare(String(b && b.id))
    }

    function copyText(text) {
      if (typeof navigator !== 'undefined' && navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        return Promise.resolve(navigator.clipboard.writeText(text))
      }
      if (typeof document !== 'undefined' && document && typeof document.createElement === 'function' && document.body) {
        try {
          const area = document.createElement('textarea')
          area.value = text
          area.setAttribute('readonly', 'readonly')
          if (area.style) { area.style.position = 'fixed'; area.style.opacity = '0' }
          document.body.appendChild(area)
          if (typeof area.select === 'function') area.select()
          const ok = typeof document.execCommand === 'function' && document.execCommand('copy')
          if (area.parentNode && typeof area.parentNode.removeChild === 'function') area.parentNode.removeChild(area)
          if (ok) return Promise.resolve()
        } catch (error) {
          return Promise.reject(error)
        }
      }
      return Promise.reject(new Error('clipboard unavailable'))
    }

    function WorkBoardIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 18
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('rect', { x: 3, y: 4, width: 5, height: 16, rx: 1.2 }),
        h('rect', { x: 10, y: 4, width: 5, height: 10, rx: 1.2 }),
        h('rect', { x: 17, y: 4, width: 4, height: 13, rx: 1.2 }),
        h('path', { d: 'M11.6 18.2l1.8 1.8 3.4-3.8' })
      )
    }

    function renderFact(label, value) {
      if (value === null || value === undefined || value === '') return null
      return h('div', { className: 'dw-fact' },
        h('span', { className: 'dw-fact-label' }, label),
        h('span', { className: 'dw-fact-value' }, value)
      )
    }

    function renderFacts(items) {
      const list = (Array.isArray(items) ? items : []).filter(Boolean)
      if (list.length === 0) return null
      return h('div', { className: 'dw-facts' }, ...list)
    }

    function runStatusLabel(status, t) {
      if (RUN_STATUSES.indexOf(status) !== -1) return t('run.status.' + status)
      return typeof status === 'string' ? status : ''
    }

    function CreateTaskForm(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const workspaces = Array.isArray(props.workspaces) ? props.workspaces : []
      const [title, setTitle] = React.useState('')
      const [description, setDescription] = React.useState('')
      const [priority, setPriority] = React.useState('normal')
      const [workspaceValue, setWorkspaceValue] = React.useState('')
      const [localError, setLocalError] = React.useState('')
      const submitting = props.busy === 'create'
      const errorText = localError || props.error || ''
      const titleId = props.titleId || 'dsh-work-new-task-title'

      function handleSubmit(event) {
        event.preventDefault()
        if (submitting) return
        const trimmed = title.trim()
        if (!trimmed) { setLocalError(t('form.titleRequired')); return }
        setLocalError('')
        const selected = workspaces.find(function (workspace) { return workspaceOptionValue(workspace) === workspaceValue })
        const input = { title: trimmed, description: description, priority: priority }
        const workspace = toTaskWorkspace(selected)
        if (workspace) input.workspace = workspace
        Promise.resolve(props.onCreate(input)).then(function (ok) {
          if (ok) {
            setTitle('')
            setDescription('')
            setWorkspaceValue('')
          }
        })
      }

      function dismissError() {
        setLocalError('')
        if (typeof props.onDismissError === 'function') props.onDismissError()
      }

      return h('form', { className: 'dw-sheet-form', onSubmit: handleSubmit, noValidate: true },
        h('div', { className: 'dw-sheet-head' },
          h('h2', { id: titleId, className: 'dw-sheet-title' }, t('form.heading'))
        ),
        h('div', { className: 'dw-sheet-body' },
          errorText ? h('div', { className: 'dw-alert', role: 'alert' },
            h('span', { className: 'dw-alert-text' }, errorText),
            h('button', { type: 'button', className: 'dw-button dw-button--quiet dw-button--small', onClick: dismissError }, t('dismiss'))
          ) : null,
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-task-title' }, t('form.titleLabel')),
            h('input', { id: 'dsh-work-task-title', className: 'dw-input', type: 'text', value: title, placeholder: t('form.titlePlaceholder'), required: true, maxLength: 200, disabled: submitting, autoFocus: true, onChange: function (event) { setTitle(event.target.value) } })
          ),
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-task-description' }, t('form.descriptionLabel')),
            h('textarea', { id: 'dsh-work-task-description', className: 'dw-textarea', rows: 3, value: description, placeholder: t('form.descriptionPlaceholder'), disabled: submitting, onChange: function (event) { setDescription(event.target.value) } })
          ),
          h('div', { className: 'dw-form-grid' },
            h('div', { className: 'dw-field' },
              h('label', { className: 'dw-label', htmlFor: 'dsh-work-task-priority' }, t('form.priorityLabel')),
              h('select', { id: 'dsh-work-task-priority', className: 'dw-select', value: priority, disabled: submitting, onChange: function (event) { setPriority(event.target.value) } },
                PRIORITIES.map(function (value) { return h('option', { key: value, value: value }, t('priority.' + value)) })
              )
            ),
            h('div', { className: 'dw-field' },
              h('label', { className: 'dw-label', htmlFor: 'dsh-work-task-workspace' }, t('form.workspaceLabel')),
              h('select', { id: 'dsh-work-task-workspace', className: 'dw-select', value: workspaceValue, disabled: submitting, onChange: function (event) { setWorkspaceValue(event.target.value) } },
                h('option', { value: '' }, t('form.workspaceNone')),
                workspaces.map(function (workspace) {
                  const value = workspaceOptionValue(workspace)
                  const label = workspace && (workspace.title || workspace.path || workspace.id) ? (workspace.title || workspace.path || workspace.id) : value
                  return h('option', { key: value, value: value }, String(label))
                })
              )
            )
          )
        ),
        h('div', { className: 'dw-sheet-foot' },
          h('button', { type: 'button', className: 'dw-button dw-button--sheet', disabled: submitting, onClick: function () { if (typeof props.onCancel === 'function') props.onCancel() } }, t('form.cancel')),
          h('button', { type: 'submit', className: 'dw-button dw-button--primary dw-button--sheet', disabled: submitting, 'aria-busy': submitting ? 'true' : undefined }, submitting ? t('form.creating') : t('form.create'))
        )
      )
    }

    function NewTaskSheet(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const busy = props.busy === 'create'
      const titleId = 'dsh-work-new-task-title'
      const dialogRef = React.useRef(null)

      function closeIfAllowed() {
        if (busy) return
        if (typeof props.onCancel === 'function') props.onCancel()
      }

      function handleKeyDown(event) {
        if (!event) return
        if (event.key === 'Escape' && !busy) {
          if (typeof event.preventDefault === 'function') event.preventDefault()
          closeIfAllowed()
          return
        }
        if (event.key !== 'Tab' || !dialogRef.current || typeof dialogRef.current.querySelectorAll !== 'function') return
        const nodes = dialogRef.current.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')
        const focusable = []
        for (let i = 0; i < nodes.length; i += 1) {
          const node = nodes[i]
          if (node && !node.disabled) focusable.push(node)
        }
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        const active = typeof document !== 'undefined' && document ? document.activeElement : null
        const inside = active && typeof dialogRef.current.contains === 'function' ? dialogRef.current.contains(active) : false
        if (event.shiftKey) {
          if (!inside || active === first) {
            if (typeof event.preventDefault === 'function') event.preventDefault()
            focusElement(last)
          }
        } else if (!inside || active === last) {
          if (typeof event.preventDefault === 'function') event.preventDefault()
          focusElement(first)
        }
      }

      return h('div', {
        className: 'dw-sheet-overlay',
        onClick: function (event) {
          if (event && event.target === event.currentTarget) closeIfAllowed()
        },
      },
        h('div', {
          ref: dialogRef,
          className: 'dw-sheet',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': titleId,
          onKeyDown: handleKeyDown,
          onClick: function (event) { if (event && typeof event.stopPropagation === 'function') event.stopPropagation() },
        },
          h(CreateTaskForm, Object.assign({}, props, { titleId: titleId }))
        )
      )
    }

    function AgentsSettingsPage(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const tRef = React.useRef(t)
      tRef.current = t
      const mountedRef = React.useRef(true)
      const [agents, setAgents] = React.useState([])
      const [environments, setEnvironments] = React.useState([])
      const [loading, setLoading] = React.useState(true)
      const [loadError, setLoadError] = React.useState('')
      const [busy, setBusy] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const [editingId, setEditingId] = React.useState(null)
      const [idValue, setIdValue] = React.useState('')
      const [nameValue, setNameValue] = React.useState('')
      const [environmentValue, setEnvironmentValue] = React.useState('local')
      const [presetValue, setPresetValue] = React.useState('claude')
      const [advancedOpen, setAdvancedOpen] = React.useState(false)
      const [commandValue, setCommandValue] = React.useState('')
      const [argsValue, setArgsValue] = React.useState('')
      const [cwdValue, setCwdValue] = React.useState('')
      const [timeoutValue, setTimeoutValue] = React.useState('')
      const [localError, setLocalError] = React.useState('')
      const [deletingId, setDeletingId] = React.useState('')
      const [editingEnvId, setEditingEnvId] = React.useState(null)
      const [envIdValue, setEnvIdValue] = React.useState('')
      const [envNameValue, setEnvNameValue] = React.useState('')
      const [envHostValue, setEnvHostValue] = React.useState('')
      const [envUserValue, setEnvUserValue] = React.useState('')
      const [envPortValue, setEnvPortValue] = React.useState('')
      const [envError, setEnvError] = React.useState('')
      const [deletingEnvId, setDeletingEnvId] = React.useState('')
      const [discovery, setDiscovery] = React.useState({ local: [], remote: [], environmentScans: [] })
      const [scanningIds, setScanningIds] = React.useState([])
      const [discoveryError, setDiscoveryError] = React.useState('')
      const busyAny = busy !== ''
      const editingExisting = editingId !== null && editingId !== ''
      const editingEnvExisting = editingEnvId !== null && editingEnvId !== ''
      const scanAllBusy = scanningIds.length > 0
      const errorText = localError || envError || loadError || ''

      const loadWorkspace = React.useCallback(function (options) {
        const initial = !(options && options.silent)
        if (initial) setLoading(true)
        setLoadError('')
        return loadState().then(function (state) {
          const list = state && Array.isArray(state.agents) ? state.agents : []
          const envs = state && Array.isArray(state.environments) ? state.environments : []
          if (mountedRef.current) {
            setAgents(list)
            setEnvironments(envs)
          }
          return { agents: list, environments: environmentList(envs) }
        }).catch(function (error) {
          if (mountedRef.current) setLoadError(errorMessage(error) || tRef.current('error.unknown'))
        }).then(function (data) {
          if (mountedRef.current && initial) setLoading(false)
          return data
        })
      }, [])

      function runDiscovery(environmentListInput, onlyIds) {
        const envs = environmentList(environmentListInput)
        const ids = Array.isArray(onlyIds)
          ? onlyIds.filter(function (id) { return typeof id === 'string' && id.trim().length > 0 }).map(function (id) { return id.trim() })
          : []
        if (!mountedRef.current || envs.length === 0) return Promise.resolve()
        const targets = ids.length > 0 ? ids : envs.map(function (environment) { return environment.id })
        setScanningIds(targets)
        setDiscoveryError('')
        return discoverAgents(ids.length > 0 ? ids : undefined).then(function (data) {
          if (!mountedRef.current) return
          const value = data && isObject(data.discovery) ? data.discovery : null
          const incoming = value && Array.isArray(value.environmentScans) ? value.environmentScans : []
          setDiscovery(function (previous) {
            const scans = ids.length > 0 ? (previous.environmentScans || []).concat(incoming) : incoming
            return buildEnvironmentDiscovery(envs, scans)
          })
        }).catch(function (error) {
          if (mountedRef.current) setDiscoveryError(errorMessage(error) || tRef.current('error.unknown'))
        }).then(function () {
          if (mountedRef.current) setScanningIds([])
        })
      }

      React.useEffect(function () {
        mountedRef.current = true
        loadWorkspace({ silent: false }).then(function (data) {
          if (data) return runDiscovery(data.environments, [])
          return undefined
        })
        return function () { mountedRef.current = false }
      }, [loadWorkspace])

      function startEdit(agent) {
        const source = isObject(agent) ? agent : null
        const preset = source ? agentPresetFor(source) : 'claude'
        const invocation = source && preset === 'custom'
          ? { command: source.command ? String(source.command) : '', args: Array.isArray(source.args) ? source.args : [] }
          : agentInvocationForPreset(preset)
        setEditingId(source && source.id ? String(source.id) : '')
        setIdValue(source && source.id ? String(source.id) : '')
        setNameValue(source && source.name ? String(source.name) : '')
        setEnvironmentValue(source ? agentEnvironmentId(source, environments) : (environments[0] && environments[0].id) || 'local')
        setPresetValue(preset)
        setCommandValue(invocation.command)
        setArgsValue(invocation.args.join('\n'))
        setCwdValue(source && source.cwd ? String(source.cwd) : '')
        setTimeoutValue(source && source.timeoutSeconds !== undefined && source.timeoutSeconds !== null ? String(source.timeoutSeconds) : '')
        setAdvancedOpen(preset === 'custom')
        setEditingEnvId(null)
        setEnvError('')
        setLocalError('')
        setNotice('')
        setDeletingId('')
        setDeletingEnvId('')
      }

      function cancelEdit() {
        if (busyAny) return
        setEditingId(null)
        setLocalError('')
        setAdvancedOpen(false)
      }

      function startEnvEdit(environment) {
        if (busyAny) return
        const source = isObject(environment) ? environment : null
        if (source && source.kind === 'local') return
        setEditingId(null)
        setLocalError('')
        setEnvError('')
        setNotice('')
        setDeletingId('')
        setDeletingEnvId('')
        setEditingEnvId(source && source.id ? String(source.id) : '')
        setEnvIdValue(source && source.id ? String(source.id) : '')
        setEnvNameValue(source && source.name ? String(source.name) : '')
        setEnvHostValue(source && source.host ? String(source.host) : '')
        setEnvUserValue(source && source.user ? String(source.user) : '')
        setEnvPortValue(source && source.port !== undefined && source.port !== null ? String(source.port) : '')
      }

      function cancelEnvEdit() {
        if (busyAny) return
        setEditingEnvId(null)
        setEnvError('')
      }

      function handleEnvSubmit(event) {
        event.preventDefault()
        if (busyAny) return
        const id = envIdValue.trim()
        const host = envHostValue.trim()
        if (!id) { setEnvError(t('environments.idRequired')); return }
        if (!host) { setEnvError(t('environments.hostRequired')); return }
        const environment = { id: id, name: envNameValue.trim() || id, kind: 'remote', host: host }
        if (envUserValue.trim()) environment.user = envUserValue.trim()
        if (envPortValue.trim()) {
          const port = Number(envPortValue.trim())
          if (!Number.isInteger(port) || port < 1 || port > 65535) { setEnvError(t('environments.portInvalid')); return }
          environment.port = port
          }
        setEnvError('')
        setNotice('')
        setBusy('save-environment')
        Promise.resolve(saveEnvironment(environment, editingEnvExisting ? editingEnvId : undefined)).then(function () {
          if (!mountedRef.current) return undefined
          setNotice(tRef.current('environments.saved'))
          setEditingEnvId(null)
          setDeletingEnvId('')
          return loadWorkspace({ silent: true }).then(function (data) {
            if (data) return runDiscovery(data.environments, [environment.id])
            return undefined
          })
        }).catch(function (error) {
          if (mountedRef.current) setEnvError(errorMessage(error) || tRef.current('error.unknown'))
        }).then(function () {
          if (mountedRef.current) setBusy('')
        })
      }

      function handleEnvDelete(environmentId) {
        if (busyAny) return
        setEnvError('')
        setNotice('')
        setBusy('delete-environment')
        Promise.resolve(deleteEnvironment(environmentId)).then(function () {
          if (!mountedRef.current) return undefined
          setNotice(tRef.current('environments.deleted'))
          setDeletingEnvId('')
          return loadWorkspace({ silent: true }).then(function (data) {
            if (!data) return undefined
            setDiscovery(function (previous) {
              const scans = (previous.environmentScans || []).filter(function (scan) { return scan.environmentId !== environmentId })
              return buildEnvironmentDiscovery(data.environments, scans)
            })
            return undefined
          })
        }).catch(function (error) {
          if (mountedRef.current) setEnvError(errorMessage(error) || tRef.current('error.unknown'))
        }).then(function () {
          if (mountedRef.current) setBusy('')
        })
      }

      function scanEnvironment(environmentId) {
        if (busyAny || scanAllBusy) return
        setDiscoveryError('')
        runDiscovery(environments, [environmentId])
      }

      function handlePresetChange(event) {
        const next = ['claude', 'codex', 'pi', 'kimi'].indexOf(event.target.value) !== -1 ? event.target.value : 'custom'
        setPresetValue(next)
        if (next === 'custom') {
          setAdvancedOpen(true)
        } else {
          const invocation = agentInvocationForPreset(next)
          setCommandValue(invocation.command)
          setArgsValue(invocation.args.join('\n'))
        }
        setLocalError('')
      }

      function handleSubmit(event) {
        event.preventDefault()
        if (busyAny) return
        const id = idValue.trim()
        const command = commandValue.trim()
        if (!id) { setLocalError(t('agents.idRequired')); return }
        if (!command) { setLocalError(t('agents.commandRequired')); setAdvancedOpen(true); return }
        if (!environmentValue || !environments.some(function (entry) { return entry.id === environmentValue })) { setLocalError(t('agents.environmentRequired')); return }
        const agent = { id: id, environmentId: environmentValue, command: command }
        if (nameValue.trim()) agent.name = nameValue.trim()
        const args = argsValue.split('\n').map(function (line) { return line.trim() }).filter(function (line) { return line.length > 0 })
        if (args.length > 0) agent.args = args
        if (cwdValue.trim()) agent.cwd = cwdValue.trim()
        if (timeoutValue.trim()) agent.timeoutSeconds = Number(timeoutValue.trim())
        setLocalError('')
        setNotice('')
        setBusy('save-agent')
        Promise.resolve(saveAgent(agent, editingExisting ? editingId : undefined)).then(function () {
          if (!mountedRef.current) return undefined
          setNotice(tRef.current('agents.saved'))
          setEditingId(null)
          setDeletingId('')
          setAdvancedOpen(false)
          return loadWorkspace({ silent: true }).then(function () { return undefined })
        }).catch(function (error) {
          if (mountedRef.current) setLocalError(errorMessage(error) || tRef.current('error.unknown'))
        }).then(function () {
          if (mountedRef.current) setBusy('')
        })
      }

      function handleDelete(agentId) {
        if (busyAny) return
        setLocalError('')
        setNotice('')
        setBusy('delete-agent')
        Promise.resolve(deleteAgent(agentId)).then(function () {
          if (!mountedRef.current) return undefined
          setNotice(tRef.current('agents.deleted'))
          setDeletingId('')
          return loadWorkspace({ silent: true }).then(function () { return undefined })
        }).catch(function (error) {
          if (mountedRef.current) setLocalError(errorMessage(error) || tRef.current('error.unknown'))
        }).then(function () {
          if (mountedRef.current) setBusy('')
        })
      }

      function field(id, label, control, hint) {
        return h('div', { className: 'dw-field' },
          h('label', { className: 'dw-label', htmlFor: id }, label),
          control,
          hint ? h('p', { className: 'dw-hint' }, hint) : null
        )
      }

      function discoveredAlreadyConfigured(entry) {
        if (!isObject(entry)) return false
        const environmentId = typeof entry.environmentId === 'string' && entry.environmentId
          ? entry.environmentId
          : (entry.kind === 'local' ? 'local' : (function () {
              const match = environmentList(environments).find(function (env) { return env.kind === 'remote' && env.host === entry.host })
              return match ? match.id : 'local'
            })())
        return agents.some(function (agent) {
          if (!isObject(agent)) return false
          if (agentEnvironmentId(agent, environments) !== environmentId) return false
          return agentPresetFor(agent) === entry.preset
        })
      }

      function handleAddDiscovered(entry) {
        if (busyAny || scanAllBusy || !isObject(entry)) return
        if (discoveredAlreadyConfigured(entry)) return
        const existingIds = agents.map(function (agent) { return agent && agent.id ? String(agent.id) : '' })
        let id = typeof entry.suggestedId === 'string' && entry.suggestedId ? entry.suggestedId : ('agent-' + String(entry.preset || 'custom'))
        const baseId = id
        let suffix = 2
        while (existingIds.indexOf(id) !== -1) {
          id = baseId + '-' + suffix
          suffix += 1
        }
        let environmentId = typeof entry.environmentId === 'string' ? entry.environmentId : ''
        if (!environmentId || !environments.some(function (env) { return env.id === environmentId })) {
          const match = environments.find(function (env) { return entry.kind === 'local' ? env.kind === 'local' : (env.kind === 'remote' && env.host === entry.host) })
          environmentId = match ? match.id : 'local'
        }
        const agent = {
          id: id,
          name: typeof entry.suggestedName === 'string' && entry.suggestedName ? entry.suggestedName : (entry.label || id),
          environmentId: environmentId,
          command: String(entry.command || ''),
        }
        if (Array.isArray(entry.args) && entry.args.length > 0) agent.args = entry.args.slice()
        setLocalError('')
        setNotice('')
        setDiscoveryError('')
        setBusy('save-agent')
        Promise.resolve(saveAgent(agent)).then(function () {
          if (!mountedRef.current) return undefined
          setNotice(tRef.current('agents.saved'))
          return loadWorkspace({ silent: true }).then(function () { return undefined })
        }).catch(function (error) {
          if (mountedRef.current) setLocalError(errorMessage(error) || tRef.current('error.unknown'))
        }).then(function () {
          if (mountedRef.current) setBusy('')
        })
      }

      function alertNode() {
        if (!errorText) return null
        return h('div', { className: 'dw-alert', role: 'alert' },
          h('span', { className: 'dw-alert-text' }, errorText),
          h('span', { className: 'dw-alert-actions' },
            loadError ? h('button', { type: 'button', className: 'dw-button dw-button--small', disabled: busyAny, onClick: function () {
              loadWorkspace({ silent: false }).then(function (data) { if (data) return runDiscovery(data.environments, []) })
            } }, t('retry')) : null,
            h('button', { type: 'button', className: 'dw-button dw-button--quiet dw-button--small', onClick: function () { setLocalError(''); setEnvError(''); setLoadError('') } }, t('dismiss'))
          )
        )
      }

      function noticeNode() {
        if (!notice) return null
        return h('p', { className: 'dw-notice', role: 'status' }, notice)
      }

      function discoveryRow(entry, index) {
        const configured = discoveredAlreadyConfigured(entry)
        const key = (entry && entry.environmentId ? entry.environmentId : (entry && entry.kind) || 'env') + ':' + (entry && entry.preset ? entry.preset : index)
        return h('li', { key: key, className: 'dw-agent-row' },
          h('div', { className: 'dw-agent-main' },
            h('div', { className: 'dw-agent-title' },
              h('span', { className: 'dw-agent-name' }, String(entry && (entry.suggestedName || entry.label) ? (entry.suggestedName || entry.label) : '')),
              h('span', { className: 'dw-agent-env' }, agentEnvironmentName(entry, environments, t)),
              h('span', { className: 'dw-agent-id dw-mono' }, String(entry && entry.path ? entry.path : (entry && entry.command ? entry.command : '')))
            )
          ),
          h('div', { className: 'dw-agent-actions' },
            h('button', { type: 'button', className: 'dw-button dw-button--small' + (configured ? '' : ' dw-button--primary'), disabled: busyAny || scanAllBusy || configured, onClick: function () { handleAddDiscovered(entry) } }, configured ? t('agents.added') : t('agents.addDiscovered'))
          )
        )
      }

      const envByScanId = {}
      ;(discovery && Array.isArray(discovery.environmentScans) ? discovery.environmentScans : []).forEach(function (scan) {
        if (isObject(scan) && typeof scan.environmentId === 'string') envByScanId[scan.environmentId] = scan
      })
      const discoveryNode = h('div', { className: 'dw-settings-discovery' },
        h('div', { className: 'dw-settings-head' },
          h('h3', { className: 'dw-settings-subtitle' }, t('agents.availableTitle')),
          h('p', { className: 'dw-settings-intro' }, t('agents.availableHint'))
        ),
        discoveryError ? h('div', { className: 'dw-alert', role: 'alert' },
          h('span', { className: 'dw-alert-text' }, discoveryError),
          h('button', { type: 'button', className: 'dw-button dw-button--quiet dw-button--small', onClick: function () { setDiscoveryError('') } }, t('dismiss'))
        ) : null,
        ...environmentList(environments).map(function (environment) {
          const scan = envByScanId[environment.id]
          const entries = scan && Array.isArray(scan.agents) ? scan.agents : []
          const scanning = scanningIds.indexOf(environment.id) !== -1
          const target = environmentSummary(environment, t)
          return h('div', { key: environment.id, className: 'dw-settings-subgroup' },
            h('div', { className: 'dw-discovery-group-head' },
              h('h4', { className: 'dw-result-label' }, String(environment.name || environment.id)),
              h('span', { className: 'dw-env-target' }, target)
            ),
            scanning
              ? h('p', { className: 'dw-muted' }, t('agents.scanning'))
              : (scan && scan.error
                ? h('p', { className: 'dw-error-note' }, String(scan.error))
                : (scan
                  ? (entries.length === 0
                    ? h('p', { className: 'dw-muted' }, t('agents.availableNone'))
                    : h('ul', { className: 'dw-agent-list' }, ...entries.map(discoveryRow)))
                  : h('p', { className: 'dw-muted' }, t('agents.scanning'))))
          )
        })
      )

      let content
      if (editingEnvId !== null) {
        content = h('form', { className: 'dw-settings-form', onSubmit: handleEnvSubmit, noValidate: true },
          h('div', { className: 'dw-settings-head' },
            h('h2', { className: 'dw-settings-title' }, editingEnvExisting ? t('environments.edit') : t('environments.add')),
            h('p', { className: 'dw-settings-intro' }, t('environments.hint'))
          ),
          alertNode(),
          field('dsh-work-env-id', t('environments.idLabel'),
            h('input', { id: 'dsh-work-env-id', className: 'dw-input dw-mono', type: 'text', value: envIdValue, disabled: busyAny || editingEnvExisting, autoFocus: !editingEnvExisting, onChange: function (event) { setEnvIdValue(event.target.value) } }),
            t('environments.idHint')
          ),
          field('dsh-work-env-name', t('environments.nameLabel'),
            h('input', { id: 'dsh-work-env-name', className: 'dw-input', type: 'text', value: envNameValue, disabled: busyAny, autoFocus: editingEnvExisting, onChange: function (event) { setEnvNameValue(event.target.value) } })
          ),
          field('dsh-work-env-host', t('environments.hostLabel'),
            h('input', { id: 'dsh-work-env-host', className: 'dw-input dw-mono', type: 'text', value: envHostValue, disabled: busyAny, placeholder: 'vultr', onChange: function (event) { setEnvHostValue(event.target.value) } }),
            t('environments.hostHint')
          ),
          h('div', { className: 'dw-form-grid' },
            field('dsh-work-env-user', t('environments.userLabel'),
              h('input', { id: 'dsh-work-env-user', className: 'dw-input dw-mono', type: 'text', value: envUserValue, disabled: busyAny, onChange: function (event) { setEnvUserValue(event.target.value) } })
            ),
            field('dsh-work-env-port', t('environments.portLabel'),
              h('input', { id: 'dsh-work-env-port', className: 'dw-input', type: 'text', inputMode: 'numeric', value: envPortValue, disabled: busyAny, onChange: function (event) { setEnvPortValue(event.target.value) } })
            )
          ),
          h('div', { className: 'dw-settings-actions' },
            h('button', { type: 'button', className: 'dw-button', disabled: busyAny, onClick: cancelEnvEdit }, t('agents.cancel')),
            h('button', { type: 'submit', className: 'dw-button dw-button--primary', disabled: busyAny, 'aria-busy': busy === 'save-environment' ? 'true' : undefined }, busy === 'save-environment' ? t('environments.saving') : t('environments.save'))
          )
        )
      } else if (editingId !== null) {
        content = h('form', { className: 'dw-settings-form', onSubmit: handleSubmit, noValidate: true },
          h('div', { className: 'dw-settings-head' },
            h('h2', { className: 'dw-settings-title' }, editingExisting ? t('agents.edit') : t('agents.add')),
            h('p', { className: 'dw-settings-intro' }, t('agents.hint'))
          ),
          alertNode(),
          field('dsh-work-agent-id', t('agents.idLabel'),
            h('input', { id: 'dsh-work-agent-id', className: 'dw-input dw-mono', type: 'text', value: idValue, disabled: busyAny || editingExisting, autoFocus: !editingExisting, onChange: function (event) { setIdValue(event.target.value) } }),
            t('agents.idHint')
          ),
          field('dsh-work-agent-name', t('agents.nameLabel'),
            h('input', { id: 'dsh-work-agent-name', className: 'dw-input', type: 'text', value: nameValue, disabled: busyAny, autoFocus: editingExisting, onChange: function (event) { setNameValue(event.target.value) } })
          ),
          field('dsh-work-agent-environment', t('agents.environmentLabel'),
            h('select', { id: 'dsh-work-agent-environment', className: 'dw-select', value: environmentValue, disabled: busyAny, onChange: function (event) { setEnvironmentValue(event.target.value) } },
              ...environmentList(environments).map(function (environment) {
                return h('option', { key: environment.id, value: environment.id }, String(environment.name || environment.id) + ' · ' + environmentSummary(environment, t))
              })
            ),
            t('agents.environmentHint')
          ),
          field('dsh-work-agent-preset', t('agents.presetLabel'),
            h('select', { id: 'dsh-work-agent-preset', className: 'dw-select', value: presetValue, disabled: busyAny, onChange: handlePresetChange },
              h('option', { value: 'claude' }, t('agents.preset.claude')),
              h('option', { value: 'codex' }, t('agents.preset.codex')),
              h('option', { value: 'pi' }, t('agents.preset.pi')),
              h('option', { value: 'kimi' }, t('agents.preset.kimi')),
              h('option', { value: 'custom' }, t('agents.preset.custom'))
            ),
            t('agents.presetHint')
          ),
          h('details', {
            className: 'dw-settings-advanced',
            open: advancedOpen,
            onToggle: function (event) { setAdvancedOpen(!!(event && event.currentTarget && event.currentTarget.open)) },
          },
            h('summary', null, t('agents.advancedOpen')),
            h('div', { className: 'dw-settings-advanced-body' },
              h('p', { className: 'dw-hint' }, t('agents.advancedHint')),
              field('dsh-work-agent-command', t('agents.commandLabel'),
                h('input', { id: 'dsh-work-agent-command', className: 'dw-input dw-mono', type: 'text', value: commandValue, disabled: busyAny, onChange: function (event) { setCommandValue(event.target.value); if (presetValue !== 'custom') setPresetValue('custom') } }),
                t('agents.commandHint')
              ),
              field('dsh-work-agent-args', t('agents.argsLabel'),
                h('textarea', { id: 'dsh-work-agent-args', className: 'dw-textarea dw-mono', rows: 3, value: argsValue, disabled: busyAny, onChange: function (event) { setArgsValue(event.target.value); if (presetValue !== 'custom') setPresetValue('custom') } })
              ),
              field('dsh-work-agent-cwd', t('agents.cwdLabel'),
                h('input', { id: 'dsh-work-agent-cwd', className: 'dw-input dw-mono', type: 'text', value: cwdValue, disabled: busyAny, onChange: function (event) { setCwdValue(event.target.value) } }),
                t('agents.cwdHint')
              ),
              field('dsh-work-agent-timeout', t('agents.timeoutLabel'),
                h('input', { id: 'dsh-work-agent-timeout', className: 'dw-input', type: 'text', inputMode: 'decimal', value: timeoutValue, disabled: busyAny, onChange: function (event) { setTimeoutValue(event.target.value) } }),
                t('agents.timeoutHint')
              )
            )
          ),
          h('div', { className: 'dw-settings-actions' },
            h('button', { type: 'button', className: 'dw-button', disabled: busyAny, onClick: cancelEdit }, t('agents.cancel')),
            h('button', { type: 'submit', className: 'dw-button dw-button--primary', disabled: busyAny, 'aria-busy': busy === 'save-agent' ? 'true' : undefined }, busy === 'save-agent' ? t('agents.saving') : t('agents.save'))
          )
        )
      } else {
        const environmentRows = environmentList(environments).map(function (environment) {
          const envId = String(environment.id)
          const local = environment.kind !== 'remote'
          const confirming = deletingEnvId === envId
          const count = agents.filter(function (agent) { return agentEnvironmentId(agent, environments) === envId }).length
          const scanning = scanningIds.indexOf(envId) !== -1
          const target = environmentSummary(environment, t)
          return h('li', { key: envId, className: 'dw-agent-row dw-env-row' },
            h('div', { className: 'dw-agent-main' },
              h('div', { className: 'dw-agent-title' },
                h('span', { className: 'dw-agent-name' }, String(environment.name || envId)),
                h('span', { className: 'dw-agent-kind' }, local ? t('environments.builtin') : t('review.kind.remote')),
                h('span', { className: 'dw-agent-id dw-mono' }, envId)
              ),
              h('div', { className: 'dw-agent-command dw-mono' }, target + ' · ' + t('environments.agentCount').replace('{count}', String(count)))
            ),
            h('div', { className: 'dw-agent-actions' },
              h('button', { key: 'scan', type: 'button', className: 'dw-button dw-button--small', disabled: busyAny || scanAllBusy, onClick: function () { scanEnvironment(envId) } }, scanning ? t('environments.scanning') : t('environments.scan')),
              local ? null : (confirming
                ? [
                    h('button', { key: 'confirm', type: 'button', className: 'dw-button dw-button--danger dw-button--small', disabled: busyAny, onClick: function () { handleEnvDelete(envId) } }, t('environments.confirmDelete')),
                    h('button', { key: 'keep', type: 'button', className: 'dw-button dw-button--quiet dw-button--small', disabled: busyAny, onClick: function () { setDeletingEnvId('') } }, t('environments.keep')),
                  ]
                : [
                    h('button', { key: 'edit', type: 'button', className: 'dw-button dw-button--small', disabled: busyAny, onClick: function () { startEnvEdit(environment) } }, t('environments.edit')),
                    h('button', { key: 'delete', type: 'button', className: 'dw-button dw-button--quiet dw-button--small', disabled: busyAny, onClick: function () { setDeletingEnvId(envId) } }, t('environments.delete')),
                  ])
            )
          )
        })
        const agentRows = agents.map(function (agent, index) {
          const agentId = agent && agent.id ? String(agent.id) : 'agent-' + index
          const confirming = deletingId === agentId
          return h('li', { key: agentId, className: 'dw-agent-row' },
            h('div', { className: 'dw-agent-main' },
              h('div', { className: 'dw-agent-title' },
                h('span', { className: 'dw-agent-name' }, String(agent && (agent.name || agent.id) ? (agent.name || agent.id) : '')),
                h('span', { className: 'dw-agent-env' }, agentEnvironmentName(agent, environments, t)),
                h('span', { className: 'dw-agent-id dw-mono' }, agentId)
              ),
              h('div', { className: 'dw-agent-command dw-mono' }, agentSummary(agent))
            ),
            h('div', { className: 'dw-agent-actions' },
              confirming
                ? [
                    h('button', { key: 'confirm', type: 'button', className: 'dw-button dw-button--danger dw-button--small', disabled: busyAny, onClick: function () { handleDelete(agentId) } }, t('agents.confirmDelete')),
                    h('button', { key: 'keep', type: 'button', className: 'dw-button dw-button--quiet dw-button--small', disabled: busyAny, onClick: function () { setDeletingId('') } }, t('agents.keep')),
                  ]
                : [
                    h('button', { key: 'edit', type: 'button', className: 'dw-button dw-button--small', disabled: busyAny, onClick: function () { startEdit(agent) } }, t('agents.edit')),
                    h('button', { key: 'delete', type: 'button', className: 'dw-button dw-button--quiet dw-button--small', disabled: busyAny, onClick: function () { setDeletingId(agentId) } }, t('agents.delete')),
                  ]
            )
          )
        })
        content = h('div', { className: 'dw-settings-form' },
          alertNode(),
          noticeNode(),
          h('div', { className: 'dw-settings-section' },
            h('div', { className: 'dw-settings-head' },
              h('div', { className: 'dw-settings-toolbar' },
                h('div', { className: 'dw-settings-head' },
                  h('h2', { className: 'dw-settings-title' }, t('environments.title')),
                  h('p', { className: 'dw-settings-intro' }, t('environments.hint'))
                ),
                h('div', { className: 'dw-settings-actions' },
                  h('button', { type: 'button', className: 'dw-button', disabled: busyAny || loading || scanAllBusy, onClick: function () { setDiscoveryError(''); runDiscovery(environments, []) } }, scanAllBusy ? t('environments.scanning') : t('environments.scanAll')),
                  h('button', { type: 'button', className: 'dw-button dw-button--primary', disabled: busyAny || loading, onClick: function () { startEnvEdit(null) } }, t('environments.add'))
                )
              )
            ),
            loading
              ? h('p', { className: 'dw-muted' }, t('environments.loading'))
              : h('ul', { className: 'dw-agent-list' }, ...environmentRows)
          ),
          h('div', { className: 'dw-settings-section' },
            h('div', { className: 'dw-settings-head' },
              h('div', { className: 'dw-settings-toolbar' },
                h('div', { className: 'dw-settings-head' },
                  h('h2', { className: 'dw-settings-title' }, t('agents.title')),
                  h('p', { className: 'dw-settings-intro' }, t('agents.hint'))
                ),
                h('button', { type: 'button', className: 'dw-button dw-button--primary', disabled: busyAny || loading, onClick: function () { startEdit(null) } }, t('agents.add'))
              )
            ),
            loading
              ? h('p', { className: 'dw-muted' }, t('agents.loading'))
              : (agents.length === 0
                ? h('p', { className: 'dw-muted' }, t('agents.empty'))
                : h('ul', { className: 'dw-agent-list' }, ...agentRows))
          ),
          discoveryNode
        )
      }

      return h('section', { className: 'dw-settings-page', 'aria-label': t('agents.title') }, content)
    }
    function TaskCard(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const task = props.task || {}
      const priority = PRIORITIES.indexOf(task.priority) !== -1 ? task.priority : 'normal'
      const statusLabel = STATUSES.indexOf(task.status) !== -1 ? t('status.' + task.status) : String(task.status || '')
      const title = String(task.title || task.id || '')
      const kind = normalizeAssigneeKind(task.assignee)
      const hasAssignee = kind !== 'unassigned' && !!task.assignee
      const assigneeText = hasAssignee ? formatAssignee(task.assignee, t) : ''
      const attempts = typeof task.attempts === 'number' && task.attempts > 1 ? task.attempts : 0
      const snippet = cardSnippet(task, t)
      const reviews = latestReviewsForCurrentResult(props.reviews, task)
      const unableReview = task.status === 'review' && reviews.some(reviewIsUnavailable)
      const unableLabel = unableReview ? t('card.unavailable') : ''
      const ariaLabel = t('card.accessible')
        .replace('{title}', title)
        .replace('{status}', statusLabel)
        .replace('{priority}', t('priority.' + priority))
        + (attempts ? ' · ' + t('card.attemptN').replace('{n}', String(attempts)) : '')
        + (unableLabel ? ' · ' + unableLabel : '')
        + (hasAssignee ? ' · ' + t('card.assignee') + ': ' + assigneeText : '')
        + (snippet ? ' · ' + snippet : '')
      return h('button', {
        type: 'button',
        className: 'dw-card' + (props.selected ? ' dw-card--selected' : ''),
        onClick: function () { if (typeof props.onSelect === 'function') props.onSelect(task.id) },
        'aria-pressed': props.selected ? 'true' : 'false',
        'aria-label': ariaLabel,
      },
        h('span', { className: 'dw-card-title' }, title),
        (priority === 'high' || priority === 'urgent' || attempts || unableReview) ? h('span', { className: 'dw-card-row' },
          (priority === 'high' || priority === 'urgent') ? h('span', { className: 'dw-priority dw-priority--' + priority }, t('priority.' + priority)) : null,
          attempts ? h('span', { className: 'dw-card-attempt' }, t('card.attemptN').replace('{n}', String(attempts))) : null,
          unableReview ? h('span', { className: 'dw-card-review dw-card-review--unavailable' }, unableLabel) : null
        ) : null,
        snippet ? h('span', { className: 'dw-card-snippet' }, snippet) : null,
        hasAssignee ? h('span', { className: 'dw-card-meta' },
          h('span', { className: 'dw-card-meta-item' }, t('card.assignee') + ': ' + assigneeText)
        ) : null
      )
    }

    function TaskBoard(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const tasks = Array.isArray(props.tasks) ? props.tasks : []
      const statuses = Array.isArray(props.statuses) && props.statuses.length ? props.statuses : STATUSES
      return h('div', { className: 'dw-lanes' },
        statuses.map(function (status) {
          const laneTasks = tasks.filter(function (task) { return task && task.status === status }).slice().sort(compareTasks)
          return h('section', { key: status, className: 'dw-lane', 'aria-label': t('status.' + status) },
            h('header', { className: 'dw-lane-head' },
              h('span', { className: 'dw-lane-dot dw-lane-dot--' + status, 'aria-hidden': 'true' }),
              h('h2', { className: 'dw-lane-title' }, t('status.' + status)),
              h('span', { className: 'dw-lane-count' }, String(laneTasks.length))
            ),
            h('div', { className: 'dw-lane-cards' },
              laneTasks.length === 0
                ? h('p', { className: 'dw-lane-empty' }, t('lane.empty'))
                : laneTasks.map(function (task) {
                    const taskReviews = props.reviews && Array.isArray(props.reviews[task.id]) ? props.reviews[task.id] : []
                    return h(TaskCard, { key: task.id, t: t, task: task, reviews: taskReviews, selected: task.id === props.selectedId, onSelect: props.onSelect })
                  })
            )
          )
        })
      )
    }

    function TaskDetail(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const taskId = props.taskId
      const view = props.view || null
      const viewTask = view && view.task && view.task.id === taskId ? view.task : null
      const task = viewTask || props.task || null
      const runs = view && Array.isArray(view.runs) ? view.runs : []
      const events = view && Array.isArray(view.events) ? view.events : []
      const [copyState, setCopyState] = React.useState('')
      const [openAction, setOpenAction] = React.useState('')
      const [moreOpen, setMoreOpen] = React.useState(false)
      const [sessionInput, setSessionInput] = React.useState('')
      const [assignKind, setAssignKind] = React.useState('agent')
      const [assigneeInput, setAssigneeInput] = React.useState('')
      const [rejectReason, setRejectReason] = React.useState('')
      const [answerOption, setAnswerOption] = React.useState('')
      const [answerText, setAnswerText] = React.useState('')
      const [editTitle, setEditTitle] = React.useState('')
      const [editDescription, setEditDescription] = React.useState('')
      const [editPriority, setEditPriority] = React.useState('normal')
      const [editWorkspace, setEditWorkspace] = React.useState('')
      const [editBlockedBy, setEditBlockedBy] = React.useState('')
      const [inputError, setInputError] = React.useState('')
      const [runAgentId, setRunAgentId] = React.useState('')
      const [reviewDraft, setReviewDraft] = React.useState(null)
      const busy = props.busy || ''
      const busyAny = busy !== ''
      const taskStatus = task ? task.status : ''
      const activeRun = task && task.activeRunId ? runs.find(function (run) { return run && run.id === task.activeRunId }) : null
      const lastRun = runs.length ? runs[runs.length - 1] : null
      const focusRun = activeRun || lastRun
      const priority = task && PRIORITIES.indexOf(task.priority) !== -1 ? task.priority : 'normal'
      const agents = Array.isArray(props.agents) ? props.agents : []
      const environments = Array.isArray(props.environments) ? props.environments : []
      const eligibleAgents = eligibleAgentsForTask(agents, task)
      const selection = taskAgentSelection(props.taskAgents, task ? task.id : '')
      const selectedReviewIds = selectedReviewAgentIds(agents, selection)
      const displayedReviewIds = Array.isArray(reviewDraft) ? reviewDraft : selectedReviewIds
      const selectionKey = selectedReviewIds.join('|')
      const defaultRunAgentId = defaultExecutionAgentId(eligibleAgents, selection)
      const selectedRunAgentId = runAgentId && eligibleAgents.some(function (agent) { return agent && agent.id === runAgentId }) ? runAgentId : defaultRunAgentId

      React.useEffect(function () {
        setOpenAction('')
        setMoreOpen(false)
        setInputError('')
        setAnswerOption('')
        setAnswerText('')
      }, [taskId, taskStatus])

      React.useEffect(function () {
        setReviewDraft(null)
      }, [taskId, taskStatus, selectionKey])

      React.useEffect(function () {
        if (copyState !== 'copied' && copyState !== 'failed') return undefined
        if (typeof setTimeout !== 'function') return undefined
        const timer = setTimeout(function () { setCopyState('') }, 2000)
        return function () { if (typeof clearTimeout === 'function') clearTimeout(timer) }
      }, [copyState])

      function currentSessionId() {
        if (focusRun && focusRun.sessionId) return String(focusRun.sessionId)
        if (task && task.sessionId) return String(task.sessionId)
        return ''
      }

      function handleCopySession() {
        const selected = currentSessionId()
        if (!selected) return
        copyText(selected).then(function () { setCopyState('copied') }).catch(function () { setCopyState('failed') })
      }

      function copyButton() {
        const label = copyState === 'copied' ? t('detail.copied') : copyState === 'failed' ? t('detail.copyFailed') : t('detail.copy')
        const aria = copyState === 'copied' ? t('detail.copiedLabel') : copyState === 'failed' ? t('detail.copyFailed') : t('detail.copySession')
        const statusText = copyState === 'copied' ? t('detail.copied') : copyState === 'failed' ? t('detail.copyFailed') : ''
        return h('span', { className: 'dw-copy-control' },
          h('button', { type: 'button', className: 'dw-button dw-button--small', onClick: handleCopySession, 'aria-label': aria, disabled: !currentSessionId() }, label),
          h('span', { className: 'dw-sr-only', role: 'status', 'aria-live': 'polite' }, statusText)
        )
      }

      function runDetail(key, runFactory, message, closePanelKey) {
        setInputError('')
        const pending = typeof props.onAction === 'function' ? props.onAction(key, runFactory, message) : null
        return Promise.resolve(pending).then(function (outcome) {
          if (outcome && outcome.ok === false) return outcome
          if (closePanelKey) setOpenAction('')
          setMoreOpen(false)
          return outcome
        })
      }

      function startedMessage(fallbackSession) {
        const fallback = fallbackSession ? String(fallbackSession) : ''
        return function (result) {
          const sid = result && result.sessionId ? String(result.sessionId) : fallback
          return sid ? t('action.started').replace('{sessionId}', sid) : t('action.done')
        }
      }

      const header = h('header', { className: 'dw-detail-head' },
        h('div', { className: 'dw-detail-head-top' },
          h('div', { className: 'dw-detail-badges' },
            task ? h('span', { className: 'dw-status' }, t('status.' + task.status)) : null,
            task ? h('span', { className: 'dw-priority dw-priority--' + priority }, t('priority.' + priority)) : null
          ),
          h('button', { type: 'button', className: 'dw-icon-button', onClick: props.onClose, 'aria-label': t('detail.close'), title: t('detail.close') }, '×')
        ),
        h('div', { className: 'dw-detail-head-main' },
          h('h2', { className: 'dw-detail-title' }, task ? String(task.title || task.id) : t('detail.title'))
        )
      )

      if (!task) {
        return h('aside', { className: 'dw-detail', 'aria-label': t('detail.title') },
          header,
          h('div', { className: 'dw-detail-scroll' },
            props.error ? h('div', { className: 'dw-alert', role: 'alert' },
              h('span', { className: 'dw-alert-text' }, props.error),
              h('button', { type: 'button', className: 'dw-button dw-button--small', onClick: props.onRetry }, t('retry'))
            ) : null,
            props.loading ? h('p', { className: 'dw-muted' }, t('detail.loading')) : null,
            !props.loading && !props.error ? h('p', { className: 'dw-muted' }, t('detail.error')) : null
          )
        )
      }

      const hasQuestion = task.status === 'blocked' && taskHasBlockQuestion(runs)
      const groups = actionGroupsForTask(task, { hasAgents: eligibleAgents.length > 0, hasQuestion: hasQuestion })
      const hasOverflow = groups.overflow.length > 0
      const hasActions = groups.primary.length > 0 || groups.secondary.length > 0 || hasOverflow

      function actionButton(key, label, handler, className) {
        return h('button', {
          type: 'button',
          className: 'dw-button' + (className ? ' ' + className : ''),
          disabled: busyAny,
          'aria-busy': busy === key ? 'true' : undefined,
          onClick: handler,
        }, busy === key ? t('action.working') : label)
      }

      function toggleAction(key, label, controls) {
        return h('button', {
          type: 'button',
          className: 'dw-button dw-button--quiet',
          disabled: busyAny,
          'aria-expanded': openAction === key ? 'true' : 'false',
          'aria-controls': controls,
          onClick: function () {
            setMoreOpen(false)
            setOpenAction(openAction === key ? '' : key)
          },
        }, label)
      }

      function runNew() {
        runDetail('run-new', function () { return startTask(task.id) }, startedMessage(task.sessionId), '')
      }

      function runAssigned() {
        const sid = assignedSessionId(task.assignee)
        if (!sid) { setInputError(t('action.needAssignee')); return }
        runDetail('run-assigned', function () { return startTask(task.id, { sessionId: sid }) }, startedMessage(sid), '')
      }

      function runExisting() {
        const sid = sessionInput.trim()
        if (!sid) { setInputError(t('action.needSession')); return }
        runDetail('run-session', function () { return startTask(task.id, { sessionId: sid }) }, startedMessage(sid), 'run-session')
      }

      function runWithAgent() {
        if (!selectedRunAgentId) { setInputError(t('action.needAgent')); return }
        const chosen = eligibleAgents.find(function (agent) { return agent && agent.id === selectedRunAgentId })
        const label = chosen && (chosen.name || chosen.id) ? String(chosen.name || chosen.id) : selectedRunAgentId
        runDetail('run-agent', function () { return runAgent(task.id, selectedRunAgentId) }, t('action.runAgentStarted').replace('{agentId}', label), '')
      }

      function handleToggleReviewAgent(agentId, currentIds) {
        const next = Array.isArray(currentIds) ? currentIds.slice() : []
        const index = next.indexOf(agentId)
        if (index === -1) next.push(agentId)
        else next.splice(index, 1)
        const ordered = agents.filter(function (agent) { return next.indexOf(agent.id) !== -1 }).map(function (agent) { return agent.id })
        setReviewDraft(ordered)
        const selectionPatch = reviewSelectionPatch(agents, ordered)
        const pending = runDetail('set-task-agents', function () { return setTaskAgents(task.id, selectionPatch) }, t('review.selectionSaved'), '')
        Promise.resolve(pending).then(function (outcome) {
          if (outcome && outcome.ok === false) setReviewDraft(null)
        })
      }

      function runAssign() {
        const id = assigneeInput.trim()
        if (assignKind !== 'unassigned' && !id) { setInputError(t('action.needAssignee')); return }
        const assignee = assignKind === 'unassigned' ? { kind: 'unassigned' } : { kind: assignKind, id: id }
        runDetail('assign', function () { return assignTask(task.id, assignee) }, t('action.assigned'), 'assign')
      }

      function startEdit() {
        setMoreOpen(false)
        setInputError('')
        setEditTitle(task ? String(task.title || '') : '')
        setEditDescription(task && typeof task.description === 'string' ? task.description : '')
        setEditPriority(task && PRIORITIES.indexOf(task.priority) !== -1 ? task.priority : 'normal')
        setEditWorkspace(workspaceOptionValue(task && task.workspace))
        setEditBlockedBy(task && Array.isArray(task.blockedBy) ? task.blockedBy.join(', ') : '')
        setOpenAction('edit')
      }

      function runEdit() {
        const trimmed = editTitle.trim()
        if (!trimmed) { setInputError(t('form.titleRequired')); return }
        const blockedBy = editBlockedBy.split(',').map(function (entry) { return entry.trim() }).filter(Boolean)
        let workspace = null
        if (editWorkspace) {
          const selected = (Array.isArray(props.workspaces) ? props.workspaces : []).find(function (item) { return workspaceOptionValue(item) === editWorkspace })
          if (selected) workspace = toTaskWorkspace(selected)
          else if (task && task.workspace && workspaceOptionValue(task.workspace) === editWorkspace) workspace = task.workspace
        }
        runDetail('edit', function () {
          return updateTask(task.id, {
            title: trimmed,
            description: editDescription,
            priority: editPriority,
            workspace: workspace,
            blockedBy: blockedBy,
          })
        }, t('action.updated'), 'edit')
      }

      function runAccept() {
        runDetail('accept', function () { return acceptTask(task.id) }, t('action.accepted'), '')
      }

      function runReject() {
        runDetail('reject', function () { return rejectTask(task.id, rejectReason) }, t('action.rejected'), 'reject')
      }

      function runUnblock() {
        runDetail('unblock', function () { return unblockTask(task.id) }, t('action.unblocked'), '')
      }

      function runAnswer() {
        if (!answerOption && !answerText.trim()) { setInputError(t('action.needAnswer')); return }
        runDetail('answer', function () { return answerBlock(task.id, answerOption, answerText) }, t('action.answered'), '')
      }

      function runCancel() {
        runDetail('cancel', function () { return cancelTask(task.id) }, t('action.cancelled'), 'cancel')
      }

      function runAgentReview() {
        if (displayedReviewIds.length === 0) { setInputError(t('review.selectionEmpty')); return }
        runDetail('run-review', function () { return runReview(task.id, reviewAgentIdsForRun(selection, displayedReviewIds)) }, t('action.reviewStarted'), '')
      }

      const actionChildren = []
      if (props.actionError) {
        actionChildren.push(h('div', { className: 'dw-alert', role: 'alert' },
          h('span', { className: 'dw-alert-text' }, props.actionError),
          h('button', { type: 'button', className: 'dw-button dw-button--quiet dw-button--small', onClick: props.onDismissActionError }, t('dismiss'))
        ))
      }
      if (inputError) actionChildren.push(h('p', { className: 'dw-inline-error', role: 'alert' }, inputError))

      const activeSessionId = activeRun ? (activeRun.sessionId || task.sessionId || '') : (task.status === 'in_progress' ? (task.sessionId || '') : '')
      if (activeRun || (task.status === 'in_progress' && task.sessionId)) {
        actionChildren.push(h('div', { className: 'dw-active-run' },
          h('div', { className: 'dw-active-run-head' },
            h('span', { className: 'dw-detail-minilabel' }, t('detail.activeRun')),
            activeRun ? h('span', { className: 'dw-run-status dw-run-status--' + activeRun.status }, runStatusLabel(activeRun.status, t)) : null,
            activeRun && activeRun.id ? h('span', { className: 'dw-mono' }, String(activeRun.id)) : null
          ),
          activeSessionId ? h('div', { className: 'dw-session-row' },
            h('code', { className: 'dw-session-id dw-mono' }, String(activeSessionId)),
            copyButton()
          ) : null
        ))
      }

      if (hasQuestion) {
        const question = latestBlockQuestion(runs)
        const optionNodes = []
        if (question && Array.isArray(question.options)) {
          question.options.forEach(function (entry, index) {
            if (!entry || typeof entry.label !== 'string') return
            const label = String(entry.label)
            optionNodes.push(h('label', { key: label || ('opt-' + index), className: 'dw-choice' },
              h('input', {
                type: 'radio',
                name: 'dsh-work-block-option',
                value: label,
                checked: answerOption === label,
                disabled: busyAny,
                onChange: function () { setAnswerOption(label) },
              }),
              h('span', { className: 'dw-choice-label' }, label),
              entry.tradeoff ? h('span', { className: 'dw-choice-tradeoff' }, String(entry.tradeoff)) : null,
              question.recommended === label ? h('span', { className: 'dw-choice-rec' }, t('action.questionRecommended')) : null
            ))
          })
        }
        actionChildren.push(h('div', { id: 'dsh-work-answer-block', className: 'dw-action-panel' },
          h('div', { className: 'dw-question-head' },
            h('h3', { className: 'dw-detail-minilabel' }, t('action.questionTitle')),
            h('button', { type: 'button', className: 'dw-button dw-button--primary', disabled: busyAny, 'aria-busy': busy === 'answer' ? 'true' : undefined, onClick: function () { runAnswer() } }, busy === 'answer' ? t('action.working') : t('action.answerResume'))
          ),
          question && question.text ? h(MarkdownSection, { t: t, source: question.text, className: 'dw-description' }) : (task.lastError ? h('p', { className: 'dw-error-note' }, String(task.lastError)) : null),
          optionNodes.length ? h('div', { className: 'dw-choice-list', role: 'radiogroup', 'aria-label': t('action.questionTitle') }, ...optionNodes) : null,
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-block-answer' }, t('action.answerLabel')),
            h('textarea', { id: 'dsh-work-block-answer', className: 'dw-textarea', rows: 2, value: answerText, placeholder: t('action.answerPlaceholder'), disabled: busyAny, onChange: function (event) { setAnswerText(event.target.value) } })
          )
        ))
      }

      if (hasActions) {
        const row = []
        const primary = groups.primary.length ? groups.primary[0] : null
        if (primary === 'run-new') row.push(actionButton('run-new', t('action.newSession'), runNew, 'dw-button--primary'))
        else if (primary === 'run-assigned') row.push(actionButton('run-assigned', t('action.assignedSession'), runAssigned, 'dw-button--primary'))
        else if (primary === 'accept') row.push(actionButton('accept', t('action.accept'), runAccept, 'dw-button--primary'))
        else if (primary === 'answer' && !hasQuestion) row.push(actionButton('answer', t('action.answerResume'), function () { runAnswer() }, 'dw-button--primary'))
        else if (primary === 'unblock') row.push(actionButton('unblock', t('action.unblock'), runUnblock, 'dw-button--primary'))
        if (groups.secondary.indexOf('run-session') !== -1) row.push(toggleAction('run-session', t('action.runExistingOpen'), 'dsh-work-run-session'))
        if (groups.secondary.indexOf('run-agent') !== -1) row.push(toggleAction('run-agent', t('action.runAgentOpen'), 'dsh-work-run-agent'))
        if (groups.secondary.indexOf('reject') !== -1) row.push(toggleAction('reject', t('action.rejectOpen'), 'dsh-work-reject'))
        if (hasOverflow) {
          row.push(h('button', {
            type: 'button',
            className: 'dw-button dw-button--quiet',
            disabled: busyAny,
            'aria-expanded': moreOpen ? 'true' : 'false',
            'aria-controls': 'dsh-work-more-list',
            'aria-haspopup': 'true',
            onClick: function () { setMoreOpen(!moreOpen) },
          }, t('actions.more')))
        }
        if (row.length) actionChildren.push(h('div', { className: 'dw-action-row' }, ...row))

        if (hasOverflow && moreOpen) {
          const items = groups.overflow.map(function (action) {
            if (action === 'edit') {
              return h('button', {
                key: 'edit',
                type: 'button',
                className: 'dw-button dw-button--quiet',
                disabled: busyAny,
                'aria-expanded': openAction === 'edit' ? 'true' : 'false',
                'aria-controls': 'dsh-work-edit',
                onClick: function () { setMoreOpen(false); if (openAction === 'edit') setOpenAction(''); else startEdit() },
              }, t('action.editOpen'))
            }
            if (action === 'assign') {
              return h('button', {
                key: 'assign',
                type: 'button',
                className: 'dw-button dw-button--quiet',
                disabled: busyAny,
                'aria-expanded': openAction === 'assign' ? 'true' : 'false',
                'aria-controls': 'dsh-work-assign',
                onClick: function () { setMoreOpen(false); setOpenAction(openAction === 'assign' ? '' : 'assign') },
              }, t('action.assignOpen'))
            }
            if (action === 'cancel') {
              return h('button', {
                key: 'cancel',
                type: 'button',
                className: 'dw-button dw-button--danger',
                disabled: busyAny,
                'aria-expanded': openAction === 'cancel' ? 'true' : 'false',
                'aria-controls': 'dsh-work-cancel',
                onClick: function () { setMoreOpen(false); setOpenAction(openAction === 'cancel' ? '' : 'cancel') },
              }, t('action.cancelOpen'))
            }
            if (action === 'unblock') {
              return h('button', {
                key: 'unblock',
                type: 'button',
                className: 'dw-button dw-button--quiet',
                disabled: busyAny,
                'aria-busy': busy === 'unblock' ? 'true' : undefined,
                onClick: function () { setMoreOpen(false); runUnblock() },
              }, busy === 'unblock' ? t('action.working') : t(hasQuestion ? 'action.unblockWithoutAnswer' : 'action.unblock'))
            }
            return null
          }).filter(Boolean)
          actionChildren.push(h('div', { id: 'dsh-work-more-list', className: 'dw-more-list', role: 'group', 'aria-label': t('actions.more') }, ...items))
        }
      }

      if (task.status === 'open' && normalizeAssigneeKind(task.assignee) === 'human') {
        const needsDecision = Number(task.attempts) >= 3
        actionChildren.push(h('p', { className: 'dw-hint' }, t(needsDecision ? 'action.needsHumanDecision' : 'action.assignedHumanNote')))
      }

      if (props.notice) actionChildren.push(h('p', { className: 'dw-notice', role: 'status' }, props.notice))

      if (task.status === 'open' && groups.secondary.indexOf('run-session') !== -1 && openAction === 'run-session') {
        actionChildren.push(h('div', { id: 'dsh-work-run-session', className: 'dw-action-panel' },
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-session-input' }, t('action.sessionInputLabel')),
            h('input', { id: 'dsh-work-session-input', className: 'dw-input dw-mono', type: 'text', value: sessionInput, placeholder: t('action.sessionInputPlaceholder'), disabled: busyAny, onChange: function (event) { setSessionInput(event.target.value) } })
          ),
          h('p', { className: 'dw-hint' }, t('action.sessionHint')),
          h('div', { className: 'dw-action-row' },
            h('button', { type: 'button', className: 'dw-button', disabled: busyAny, 'aria-busy': busy === 'run-session' ? 'true' : undefined, onClick: function () { runExisting() } }, busy === 'run-session' ? t('action.working') : t('action.runInSession'))
          )
        ))
      }

      if (task.status === 'open' && groups.secondary.indexOf('run-agent') !== -1 && openAction === 'run-agent') {
        actionChildren.push(h('div', { id: 'dsh-work-run-agent', className: 'dw-action-panel' },
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-run-agent-select' }, t('action.runAgentLabel')),
            h('select', { id: 'dsh-work-run-agent-select', className: 'dw-select', value: selectedRunAgentId, disabled: busyAny, onChange: function (event) { setRunAgentId(event.target.value) } },
              eligibleAgents.map(function (agent) {
                return h('option', { key: agent.id, value: agent.id }, agentSelectionLabel(agent, environments, t))
              })
            )
          ),
          h('p', { className: 'dw-hint' }, t('action.runAgentHint')),
          h('div', { className: 'dw-action-row' },
            h('button', { type: 'button', className: 'dw-button', disabled: busyAny || !selectedRunAgentId, 'aria-busy': busy === 'run-agent' ? 'true' : undefined, onClick: function () { runWithAgent() } }, busy === 'run-agent' ? t('action.working') : t('action.runAgent'))
          )
        ))
      }

      if (task.status === 'open' && groups.overflow.indexOf('assign') !== -1 && openAction === 'assign') {
        actionChildren.push(h('div', { id: 'dsh-work-assign', className: 'dw-action-panel' },
          h('p', { className: 'dw-hint' }, t('action.assignHint')),
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-assignee-kind' }, t('action.assignKindLabel')),
            h('select', { id: 'dsh-work-assignee-kind', className: 'dw-select', value: assignKind, disabled: busyAny, onChange: function (event) { setAssignKind(event.target.value) } },
              h('option', { value: 'agent' }, t('assignee.kind.agent')),
              h('option', { value: 'session' }, t('assignee.kind.session')),
              h('option', { value: 'unassigned' }, t('assignee.unassigned'))
            )
          ),
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-assignee-input' }, t('action.assigneeIdLabel')),
            h('input', { id: 'dsh-work-assignee-input', className: 'dw-input dw-mono', type: 'text', value: assigneeInput, placeholder: t('action.assigneeIdPlaceholder'), disabled: busyAny || assignKind === 'unassigned', onChange: function (event) { setAssigneeInput(event.target.value) } }),
            h('p', { className: 'dw-hint' }, t('action.assigneeIdHint'))
          ),
          h('div', { className: 'dw-action-row' },
            h('button', { type: 'button', className: 'dw-button', disabled: busyAny, 'aria-busy': busy === 'assign' ? 'true' : undefined, onClick: function () { runAssign() } }, busy === 'assign' ? t('action.working') : t('action.assign'))
          )
        ))
      }

      if (groups.overflow.indexOf('edit') !== -1 && openAction === 'edit') {
        const workspaceOptions = []
        const seenWorkspace = {}
        ;(Array.isArray(props.workspaces) ? props.workspaces : []).forEach(function (workspace) {
          const value = workspaceOptionValue(workspace)
          if (!value || seenWorkspace[value]) return
          seenWorkspace[value] = true
          const label = workspace && (workspace.title || workspace.path || workspace.id) ? (workspace.title || workspace.path || workspace.id) : value
          workspaceOptions.push({ value: value, label: String(label) })
        })
        if (editWorkspace && !seenWorkspace[editWorkspace]) {
          workspaceOptions.push({ value: editWorkspace, label: task.workspace ? formatWorkspace(task.workspace, t) : editWorkspace })
        }
        actionChildren.push(h('div', { id: 'dsh-work-edit', className: 'dw-action-panel' },
          h('h3', { className: 'dw-detail-minilabel' }, t('action.editHeading')),
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-edit-title' }, t('form.titleLabel')),
            h('input', { id: 'dsh-work-edit-title', className: 'dw-input', type: 'text', value: editTitle, placeholder: t('form.titlePlaceholder'), required: true, maxLength: 200, disabled: busyAny, onChange: function (event) { setEditTitle(event.target.value) } })
          ),
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-edit-description' }, t('form.descriptionLabel')),
            h('textarea', { id: 'dsh-work-edit-description', className: 'dw-textarea', rows: 4, value: editDescription, placeholder: t('form.descriptionPlaceholder'), disabled: busyAny, onChange: function (event) { setEditDescription(event.target.value) } })
          ),
          h('div', { className: 'dw-form-grid' },
            h('div', { className: 'dw-field' },
              h('label', { className: 'dw-label', htmlFor: 'dsh-work-edit-priority' }, t('form.priorityLabel')),
              h('select', { id: 'dsh-work-edit-priority', className: 'dw-select', value: editPriority, disabled: busyAny, onChange: function (event) { setEditPriority(event.target.value) } },
                PRIORITIES.map(function (value) { return h('option', { key: value, value: value }, t('priority.' + value)) })
              )
            ),
            h('div', { className: 'dw-field' },
              h('label', { className: 'dw-label', htmlFor: 'dsh-work-edit-workspace' }, t('form.workspaceLabel')),
              h('select', { id: 'dsh-work-edit-workspace', className: 'dw-select', value: editWorkspace, disabled: busyAny, onChange: function (event) { setEditWorkspace(event.target.value) } },
                h('option', { value: '' }, t('form.workspaceNone')),
                workspaceOptions.map(function (option) { return h('option', { key: option.value, value: option.value }, option.label) })
              )
            )
          ),
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-edit-blockedby' }, t('action.blockedByLabel')),
            h('input', { id: 'dsh-work-edit-blockedby', className: 'dw-input dw-mono', type: 'text', value: editBlockedBy, placeholder: t('action.blockedByPlaceholder'), disabled: busyAny, onChange: function (event) { setEditBlockedBy(event.target.value) } }),
            h('p', { className: 'dw-hint' }, t('action.blockedByHint'))
          ),
          h('div', { className: 'dw-action-row' },
            h('button', { type: 'button', className: 'dw-button', disabled: busyAny, onClick: function () { setOpenAction('') } }, t('form.cancel')),
            h('button', { type: 'button', className: 'dw-button dw-button--primary', disabled: busyAny, 'aria-busy': busy === 'edit' ? 'true' : undefined, onClick: function () { runEdit() } }, busy === 'edit' ? t('action.saving') : t('action.save'))
          )
        ))
      }

      if (task.status === 'blocked' && !hasQuestion) {
        const question = latestBlockQuestion(runs)
        const optionNodes = []
        if (question && Array.isArray(question.options)) {
          question.options.forEach(function (entry, index) {
            if (!entry || typeof entry.label !== 'string') return
            const label = String(entry.label)
            optionNodes.push(h('label', { key: label || ('opt-' + index), className: 'dw-choice' },
              h('input', {
                type: 'radio',
                name: 'dsh-work-block-option',
                value: label,
                checked: answerOption === label,
                disabled: busyAny,
                onChange: function () { setAnswerOption(label) },
              }),
              h('span', { className: 'dw-choice-label' }, label),
              entry.tradeoff ? h('span', { className: 'dw-choice-tradeoff' }, String(entry.tradeoff)) : null,
              question.recommended === label ? h('span', { className: 'dw-choice-rec' }, t('action.questionRecommended')) : null
            ))
          })
        }
        actionChildren.push(h('div', { id: 'dsh-work-answer-block', className: 'dw-action-panel' },
          h('h3', { className: 'dw-detail-minilabel' }, t('action.questionTitle')),
          question && question.text ? h(MarkdownSection, { t: t, source: question.text, className: 'dw-description' }) : (task.lastError ? h('p', { className: 'dw-error-note' }, String(task.lastError)) : null),
          optionNodes.length ? h('div', { className: 'dw-choice-list', role: 'radiogroup', 'aria-label': t('action.questionTitle') }, ...optionNodes) : null,
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-block-answer' }, t('action.answerLabel')),
            h('textarea', { id: 'dsh-work-block-answer', className: 'dw-textarea', rows: 2, value: answerText, placeholder: t('action.answerPlaceholder'), disabled: busyAny, onChange: function (event) { setAnswerText(event.target.value) } })
          ),
          h('div', { className: 'dw-action-row' },
            h('button', { type: 'button', className: 'dw-button dw-button--primary', disabled: busyAny, 'aria-busy': busy === 'answer' ? 'true' : undefined, onClick: function () { runAnswer() } }, busy === 'answer' ? t('action.working') : t('action.answerResume'))
          )
        ))
      }

      if (task.status === 'review' && groups.secondary.indexOf('reject') !== -1 && openAction === 'reject') {
        actionChildren.push(h('div', { id: 'dsh-work-reject', className: 'dw-action-panel' },
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-reject-reason' }, t('action.rejectReasonLabel')),
            h('textarea', { id: 'dsh-work-reject-reason', className: 'dw-textarea', rows: 2, value: rejectReason, placeholder: t('action.rejectReasonPlaceholder'), disabled: busyAny, onChange: function (event) { setRejectReason(event.target.value) } })
          ),
          h('div', { className: 'dw-action-row' },
            h('button', { type: 'button', className: 'dw-button dw-button--danger', disabled: busyAny, 'aria-busy': busy === 'reject' ? 'true' : undefined, onClick: function () { runReject() } }, busy === 'reject' ? t('action.working') : t('action.rejectTask'))
          )
        ))
      }

      if (groups.overflow.indexOf('cancel') !== -1 && openAction === 'cancel') {
        actionChildren.push(h('div', { id: 'dsh-work-cancel', className: 'dw-action-panel dw-action-panel--confirm', role: 'group', 'aria-label': t('action.cancelOpen') },
          h('p', { className: 'dw-confirm-title' }, t('action.cancelConfirmTitle')),
          h('p', { className: 'dw-muted' }, t('action.cancelConfirmBody')),
          h('div', { className: 'dw-action-row' },
            h('button', { type: 'button', className: 'dw-button', disabled: busyAny, onClick: function () { setOpenAction('') } }, t('action.cancelKeep')),
            h('button', { type: 'button', className: 'dw-button dw-button--danger', disabled: busyAny, 'aria-busy': busy === 'cancel' ? 'true' : undefined, onClick: function () { runCancel() } }, busy === 'cancel' ? t('action.working') : t('action.cancel'))
          )
        ))
      }

      const actionsNode = actionChildren.length ? h('section', { className: 'dw-detail-actions', 'aria-label': t('actions.heading') },
        h('h3', { className: 'dw-sr-only' }, t('actions.heading')),
        ...actionChildren
      ) : null

      const bodyChildren = []
      if (props.error) {
        bodyChildren.push(h('div', { className: 'dw-alert', role: 'alert' },
          h('span', { className: 'dw-alert-text' }, props.error),
          h('button', { type: 'button', className: 'dw-button dw-button--small', onClick: props.onRetry }, t('retry'))
        ))
      }
      if (props.loading && !view) bodyChildren.push(h('p', { className: 'dw-muted' }, t('detail.loading')))

      const keepDescriptionVisible = task.status === 'open' || task.status === 'in_progress'
      const descriptionBody = task.description ? h(MarkdownSection, { t: t, source: task.description, className: 'dw-description' }) : h('p', { className: 'dw-muted' }, t('detail.noDescription'))
      const descriptionSection = h('section', { className: 'dw-section' },
        h('h3', { className: 'dw-section-title' }, t('detail.description')),
        descriptionBody
      )
      const metaFacts = [
        renderFact(t('detail.id'), h('span', { className: 'dw-mono' }, String(task.id))),
        renderFact(t('detail.revision'), String(typeof task.revision === 'number' ? task.revision : '')),
        renderFact(t('detail.workspace'), formatWorkspace(task.workspace, t)),
        renderFact(t('detail.created'), formatTimestamp(task.createdAt, t) || t('detail.none')),
        renderFact(t('detail.updated'), formatTimestamp(task.updatedAt, t) || t('detail.none')),
      ].filter(Boolean)

      const runChildren = []
      if (focusRun || task.lastError) {
        if (focusRun) {
          const runStatus = focusRun.status
          runChildren.push(h('div', { className: 'dw-detail-badges' },
            h('span', { className: 'dw-status' }, activeRun ? t('detail.activeRun') : t('detail.lastRun')),
            h('span', { className: 'dw-run-status dw-run-status--' + (RUN_STATUSES.indexOf(runStatus) !== -1 ? runStatus : '') }, runStatusLabel(runStatus, t))
          ))
          const runSession = focusRun.sessionId || task.sessionId || ''
          if (runSession) {
            runChildren.push(h('div', { className: 'dw-field' },
              h('span', { className: 'dw-label' }, t('detail.session')),
              h('div', { className: 'dw-session-row' },
                h('code', { className: 'dw-session-id dw-mono' }, String(runSession)),
                copyButton()
              )
            ))
          }
          const runFacts = [
            renderFact(t('detail.attempts'), String(typeof task.attempts === 'number' ? task.attempts : 0)),
            renderFact(t('detail.runActor'), formatActor(focusRun.actor, t)),
            renderFact(t('detail.started'), formatTimestamp(focusRun.startedAt, t)),
            renderFact(t('detail.ended'), focusRun.endedAt ? formatTimestamp(focusRun.endedAt, t) : ''),
          ].filter(Boolean)
          if (runFacts.length) runChildren.push(h('div', { className: 'dw-facts' }, ...runFacts))
          if (focusRun.error) runChildren.push(h('p', { className: 'dw-error-note' }, String(focusRun.error)))
          if (focusRun.reason && !(task.status === 'blocked' && hasQuestion)) runChildren.push(h('p', { className: 'dw-error-note' }, String(focusRun.reason)))
          if (focusRun.question && focusRun.question.text && !(task.status === 'blocked' && hasQuestion)) {
            runChildren.push(h(MarkdownSection, { t: t, source: focusRun.question.text, className: 'dw-result-summary' }))
          }
          const resultSummary = isObject(task.result) && typeof task.result.summary === 'string' ? String(task.result.summary).trim() : ''
          const runSummary = typeof focusRun.summary === 'string' ? String(focusRun.summary).trim() : ''
          if (runSummary && runSummary !== resultSummary) runChildren.push(h(MarkdownSection, { t: t, source: focusRun.summary, className: 'dw-result-summary' }))
          metaFacts.push(renderFact(t('detail.runId'), h('span', { className: 'dw-mono' }, String(focusRun.id || ''))))
          if (focusRun.leaseExpiresAt) metaFacts.push(renderFact(t('detail.leaseExpires'), formatTimestamp(focusRun.leaseExpiresAt, t)))
        } else {
          runChildren.push(h('p', { className: 'dw-muted' }, t('detail.noRun')))
        }
        if (task.lastError && !(task.status === 'blocked' && hasQuestion) && (!focusRun || (task.lastError !== focusRun.error && task.lastError !== focusRun.reason))) {
          runChildren.push(h('p', { className: 'dw-error-note' }, String(task.lastError)))
        }
        if (runs.length > 1) {
          runChildren.push(h('div', { className: 'dw-result-block' },
            h('p', { className: 'dw-result-label' }, t('detail.runs')),
            h('ol', { className: 'dw-run-list' }, runs.slice().reverse().map(function (run, index) {
              const runId = run && run.id ? String(run.id) : ''
              const metaParts = []
              if (run && run.sessionId) metaParts.push(t('card.session') + ': ' + String(run.sessionId))
              if (run && typeof run.startedAt === 'number') metaParts.push(formatTimestamp(run.startedAt, t))
              if (run && typeof run.endedAt === 'number') metaParts.push(t('detail.ended') + ': ' + formatTimestamp(run.endedAt, t))
              const note = run && (run.error || run.reason || run.summary)
              const status = run && run.status ? String(run.status) : ''
              return h('li', { key: runId || 'run-' + index, className: 'dw-run' + (task.activeRunId && run && run.id === task.activeRunId ? ' dw-run--active' : '') },
                h('div', { className: 'dw-run-head' },
                  h('span', { className: 'dw-run-id dw-mono' }, runId),
                  h('span', { className: 'dw-run-status dw-run-status--' + status }, runStatusLabel(status, t))
                ),
                metaParts.length ? h('div', { className: 'dw-run-meta' }, metaParts.join(' · ')) : null,
                note ? (run && run.summary && String(note) === String(run.summary)
                  ? h(MarkdownView, { source: run.summary, className: 'dw-run-note' })
                  : h('div', { className: 'dw-run-note' }, String(note))) : null
              )
            }))
          ))
        }
        var runSection = h('section', { className: 'dw-section' },
          h('h3', { className: 'dw-section-title' }, t('detail.run')),
          ...runChildren
        )
      } else {
        var runSection = null
      }

      const result = isObject(task.result) ? task.result : null
      if (result) {
        const resultChildren = []
        if (result.summary) resultChildren.push(h(MarkdownSection, { t: t, source: result.summary, className: 'dw-result-summary' }))
        const resultFacts = [
          result.completedAt ? renderFact(t('detail.completed'), formatTimestamp(result.completedAt, t)) : null,
          result.acceptedAt ? renderFact(t('detail.acceptedAt'), formatTimestamp(result.acceptedAt, t)) : null,
          result.acceptedBy ? renderFact(t('detail.acceptedBy'), formatActor(result.acceptedBy, t)) : null,
        ].filter(Boolean)
        if (resultFacts.length) resultChildren.push(h('div', { className: 'dw-facts' }, ...resultFacts))
        if (result.rejectionReason) resultChildren.push(h('p', { className: 'dw-error-note' }, String(result.rejectionReason)))
        resultChildren.push(h('div', { className: 'dw-result-block' },
          h('p', { className: 'dw-result-label' }, t('detail.evidence')),
          Array.isArray(result.evidence) && result.evidence.length
            ? h(CollapsibleBlock, { t: t, long: result.evidence.length > 12 || isLongSection(result.evidence.join('\n')) },
              h('ul', { className: 'dw-evidence-list' }, result.evidence.map(function (item, index) { return h('li', { key: 'evidence-' + index, className: 'dw-result-item' }, String(item)) }))
            )
            : h('p', { className: 'dw-muted' }, t('detail.noEvidence'))
        ))
        resultChildren.push(h('div', { className: 'dw-result-block' },
          h('p', { className: 'dw-result-label' }, t('detail.artifacts')),
          Array.isArray(result.artifacts) && result.artifacts.length
            ? h('ul', { className: 'dw-list' }, result.artifacts.map(function (artifact, index) { return h('li', { key: 'artifact-' + index, className: 'dw-result-item dw-mono' }, formatArtifact(artifact)) }))
            : h('p', { className: 'dw-muted' }, t('detail.noArtifacts'))
        ))
        var resultSection = h('section', { className: 'dw-section' },
          h('h3', { className: 'dw-section-title' }, t('detail.result')),
          ...resultChildren
        )
      } else {
        var resultSection = null
      }

      const reviews = Array.isArray(props.reviews) ? props.reviews : []
      const executions = Array.isArray(props.executions) ? props.executions : []
      const terminalTask = task.status === 'done' || task.status === 'cancelled'
      if (agents.length > 0 || reviews.length > 0) {
        const anyReviewRunning = reviews.some(function (review) { return review && review.status === 'running' })
        const reviewChildren = []
        if (agents.length > 0 && !terminalTask) {
          reviewChildren.push(h('details', { className: 'dw-selection dw-activity', 'aria-busy': busy === 'set-task-agents' ? 'true' : undefined },
            h('summary', { className: 'dw-activity-summary' }, t('review.selectionSummary').replace('{count}', String(displayedReviewIds.length))),
            h('div', { className: 'dw-activity-body', role: 'group', 'aria-label': t('review.selectionLabel') },
              h('ul', { className: 'dw-selection-list' }, agents.map(function (agent, index) {
                const agentId = String(agent.id)
                const checkboxId = 'dsh-work-review-agent-' + index
                const checked = displayedReviewIds.indexOf(agentId) !== -1
                return h('li', { key: agentId, className: 'dw-selection-option' },
                  h('input', {
                    id: checkboxId,
                    type: 'checkbox',
                    className: 'dw-checkbox',
                    checked: checked,
                    disabled: busyAny,
                    onChange: function () { handleToggleReviewAgent(agentId, displayedReviewIds) },
                  }),
                  h('label', { htmlFor: checkboxId, className: 'dw-checkbox-label' },
                    h('span', null, String(agent.name || agent.id)),
                    h('span', { className: 'dw-agent-env' }, agentEnvironmentName(agent, environments, t))
                  )
                )
              })),
              h('p', { className: 'dw-hint' }, t('review.selectionHint')),
              displayedReviewIds.length === 0 ? h('p', { className: 'dw-hint' }, t('review.selectionEmpty')) : null
            )
          ))
        }
        if (task.status === 'review' && agents.length > 0) {
          reviewChildren.push(h('div', { className: 'dw-review-toolbar' },
            h('p', { className: 'dw-hint' }, t('review.hint')),
            h('button', {
              type: 'button',
              className: 'dw-button dw-button--small',
              disabled: busyAny || anyReviewRunning || displayedReviewIds.length === 0,
              'aria-busy': busy === 'run-review' ? 'true' : undefined,
              onClick: runAgentReview,
            }, busy === 'run-review' ? t('action.working') : t('review.run'))
          ))
        }
        if (reviews.length === 0) {
          reviewChildren.push(h('p', { className: 'dw-muted' }, t('review.empty')))
        } else {
          const ordered = reviews.slice().sort(function (a, b) { return (b && b.startedAt ? b.startedAt : 0) - (a && a.startedAt ? a.startedAt : 0) })
          reviewChildren.push(h('ul', { className: 'dw-review-list' }, ordered.map(function (review, index) {
            const status = review && typeof review.status === 'string' ? review.status : 'failed'
            const kind = review && review.kind === 'remote' ? 'remote' : 'local'
            const trigger = review && review.trigger === 'manual' ? 'manual' : 'auto'
            const verdict = review && typeof review.verdict === 'string' ? review.verdict : ''
            const unable = status === 'unavailable' || verdict === 'unavailable'
            const delivery = review && review.delivery && typeof review.delivery === 'object' ? review.delivery : null
            const deliveryCommit = delivery && typeof delivery.commit === 'string' ? delivery.commit : ''
            const deliveryBranch = delivery && typeof delivery.branch === 'string' ? delivery.branch : ''
            const deliveryText = deliveryCommit
              ? t('review.delivery') + ': ' + (deliveryBranch ? deliveryBranch + ' @ ' : '') + deliveryCommit
              : ''
            const unableReason = unable
              ? localizeUnavailableReason((review && (review.error || review.summary)) || t('review.unavailableReason'), t)
              : ''
            const meta = [t('review.trigger.' + trigger), review && review.startedAt ? formatTimestamp(review.startedAt, t) : ''].filter(Boolean).join(' · ')
            const reviewer = agents.find(function (agent) { return agent && agent.id === review.reviewerId })
            const reviewerEnvironment = reviewer ? agentEnvironmentName(reviewer, environments, t) : ''
            return h('li', { key: review && review.id ? String(review.id) : 'review-' + index, className: 'dw-review' + (unable ? ' dw-review--unavailable' : '') },
              h('div', { className: 'dw-review-head' },
                h('span', { className: 'dw-review-name' }, String(review && (review.reviewerName || review.reviewerId) ? (review.reviewerName || review.reviewerId) : '')),
                h('span', { className: 'dw-review-kind' }, t('review.kind.' + kind)),
                reviewerEnvironment ? h('span', { className: 'dw-review-env' }, reviewerEnvironment) : null,
                h('span', { className: 'dw-run-status dw-run-status--' + status }, t('review.status.' + status)),
                verdict && !(unable && verdict === 'unavailable') ? h('span', { className: 'dw-review-verdict' + (verdict === 'unavailable' ? ' dw-review-verdict--unavailable' : '') }, t('review.verdict.' + verdict)) : null
              ),
              meta ? h('div', { className: 'dw-review-meta' }, meta) : null,
              deliveryText ? h('p', { className: 'dw-review-delivery dw-mono' }, deliveryText) : null,
              unableReason ? h('p', { className: 'dw-review-unavailable' }, unableReason) : null,
              !unable && review && review.summary ? h(MarkdownSection, { t: t, source: review.summary, className: 'dw-review-summary' }) : null,
              !unable && review && review.error ? h('p', { className: 'dw-error-note' }, String(review.error)) : null,
              review && review.output ? h('details', { className: 'dw-review-output' },
                h('summary', null, t('review.output')),
                h(CollapsibleBlock, { t: t, long: isLongSection(review.output) },
                  h('pre', { className: 'dw-review-pre' }, String(review.output))
                )
              ) : null
            )
          })))
        }
        var reviewsSection = task.status === 'blocked'
          ? h('details', { className: 'dw-section dw-activity dw-reviews' },
            h('summary', { className: 'dw-activity-summary' }, t('review.title')),
            h('div', { className: 'dw-activity-body' }, ...reviewChildren)
          )
          : h('section', { className: 'dw-section' },
            h('h3', { className: 'dw-section-title' }, t('review.title')),
            ...reviewChildren
          )
      } else {
        var reviewsSection = null
      }

      if (executions.length > 0) {
        const ordered = executions.slice().sort(function (a, b) { return (b && b.startedAt ? b.startedAt : 0) - (a && a.startedAt ? a.startedAt : 0) })
        var executionsSection = h('section', { className: 'dw-section' },
          h('h3', { className: 'dw-section-title' }, t('execution.title')),
          h('ul', { className: 'dw-review-list' }, ordered.map(function (execution, index) {
            const status = execution && typeof execution.status === 'string' ? execution.status : 'failed'
            const kind = execution && execution.kind === 'remote' ? 'remote' : 'local'
            const metaParts = [t('review.kind.' + kind)]
            if (execution && execution.startedAt) metaParts.push(formatTimestamp(execution.startedAt, t))
            if (execution && execution.endedAt) metaParts.push('→ ' + formatTimestamp(execution.endedAt, t))
            const executor = agents.find(function (agent) { return agent && agent.id === execution.agentId })
            const executorEnvironment = executor ? agentEnvironmentName(executor, environments, t) : ''
            return h('li', { key: execution && execution.id ? String(execution.id) : 'execution-' + index, className: 'dw-review' },
              h('div', { className: 'dw-review-head' },
                h('span', { className: 'dw-review-name' }, String(execution && (execution.agentName || execution.agentId) ? (execution.agentName || execution.agentId) : '')),
                h('span', { className: 'dw-review-kind' }, t('review.kind.' + kind)),
                executorEnvironment ? h('span', { className: 'dw-review-env' }, executorEnvironment) : null,
                h('span', { className: 'dw-run-status dw-run-status--' + status }, t('execution.status.' + status))
              ),
              h('div', { className: 'dw-review-meta' }, metaParts.join(' · ')),
              execution && execution.summary ? h(MarkdownSection, { t: t, source: execution.summary, className: 'dw-review-summary' }) : null,
              execution && execution.reason ? h('p', { className: 'dw-error-note' }, String(execution.reason)) : null,
              execution && execution.error ? h('p', { className: 'dw-error-note' }, String(execution.error)) : null,
              execution && execution.output ? h('details', { className: 'dw-review-output' },
                h('summary', null, t('execution.output')),
                h(CollapsibleBlock, { t: t, long: isLongSection(execution.output) },
                  h('pre', { className: 'dw-review-pre' }, String(execution.output))
                )
              ) : null
            )
          }))
        )
      } else {
        var executionsSection = null
      }

      const activityChildren = []
      if (events.length === 0) {
        activityChildren.push(h('p', { className: 'dw-muted' }, t('detail.noEvents')))
      } else {
        if (events.length > MAX_EVENTS) {
          activityChildren.push(h('p', { className: 'dw-hint' }, t('detail.eventsMore').replace('{shown}', String(MAX_EVENTS)).replace('{total}', String(events.length))))
        }
        const shownEvents = events.slice(Math.max(0, events.length - MAX_EVENTS)).reverse()
        activityChildren.push(h('ul', { className: 'dw-event-list' }, shownEvents.map(function (event, index) {
          const dataText = summarizeEventData(event, t)
          const eventType = event && typeof event.type === 'string' ? event.type : ''
          const seqText = event && event.seq !== undefined ? '#' + String(event.seq) : ''
          const actorText = event && event.actor ? formatActor(event.actor, t) : ''
          const commentBody = eventType === 'task.commented' && event && event.data && typeof event.data.body === 'string' ? event.data.body : ''
          return h('li', { key: event && event.id ? String(event.id) : 'event-' + index, className: 'dw-event' },
            h('div', { className: 'dw-event-head' },
              h('span', { className: 'dw-event-type' }, eventType ? t('event.' + eventType) : ''),
              h('span', { className: 'dw-event-time' }, event ? formatTimestamp(event.at, t) : '')
            ),
            h('div', { className: 'dw-event-meta' }, [seqText, actorText].filter(Boolean).join(' · ')),
            commentBody
              ? h(MarkdownSection, { t: t, source: commentBody, className: 'dw-event-data' })
              : (dataText ? h('div', { className: 'dw-event-data' }, dataText) : null)
          )
        })))
      }
      const activitySection = h('details', { className: 'dw-section dw-activity' },
        h('summary', { className: 'dw-activity-summary', 'aria-label': t('detail.activitySummary').replace('{count}', String(events.length)) },
          h('span', { className: 'dw-activity-title' }, t('detail.activity')),
          h('span', { className: 'dw-activity-count' }, String(events.length))
        ),
        h('div', { className: 'dw-activity-body' }, ...activityChildren)
      )

      const contextChildren = []
      if (!keepDescriptionVisible) {
        contextChildren.push(h('h3', { className: 'dw-section-title' }, t('detail.description')))
        contextChildren.push(descriptionBody)
      }
      if (runChildren.length) {
        contextChildren.push(h('h3', { className: 'dw-section-title dw-context-run-title' }, t('detail.run')))
        runChildren.forEach(function (child) { contextChildren.push(child) })
      }
      const visibleMeta = metaFacts.filter(Boolean)
      if (visibleMeta.length) contextChildren.push(renderFacts(visibleMeta))
      const contextSection = h('details', { className: 'dw-section dw-activity dw-context' },
        h('summary', { className: 'dw-activity-summary' }, t('detail.context')),
        h('div', { className: 'dw-activity-body' }, ...contextChildren)
      )

      const sections = {
        description: keepDescriptionVisible ? descriptionSection : null,
        result: resultSection,
        reviews: reviewsSection,
        executions: executionsSection,
        context: contextSection,
        activity: activitySection,
      }
      detailSectionOrder(task.status).forEach(function (key) {
        if (sections[key]) bodyChildren.push(sections[key])
      })

      return h('aside', { className: 'dw-detail', 'aria-label': t('detail.title') },
        header,
        actionsNode,
        h('div', { className: 'dw-detail-scroll' }, ...bodyChildren)
      )
    }

    function WorkBoardPage(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const tRef = React.useRef(t)
      tRef.current = t
      const mountedRef = React.useRef(true)
      const busyRef = React.useRef(false)
      const stateSeqRef = React.useRef(0)
      const newTaskButtonRef = React.useRef(null)
      const sheetReturnRef = React.useRef(null)
      const inspectorReturnRef = React.useRef(null)
      const [snapshot, setSnapshot] = React.useState(null)
      const [loading, setLoading] = React.useState(true)
      const [stateError, setStateError] = React.useState('')
      const [filter, setFilter] = React.useState('active')
      const [tab, setTab] = React.useState('board')
      const [sheetOpen, setSheetOpen] = React.useState(false)
      const [selectedId, setSelectedId] = React.useState(null)
      const [detail, setDetail] = React.useState(null)
      const [detailLoading, setDetailLoading] = React.useState(false)
      const [detailError, setDetailError] = React.useState('')
      const [detailTick, setDetailTick] = React.useState(0)
      const [busy, setBusy] = React.useState('')
      const [actionError, setActionError] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const [formError, setFormError] = React.useState('')

      const fetchState = React.useCallback(function (options) {
        const initial = !!(options && options.initial)
        if (initial) setLoading(true)
        const seq = stateSeqRef.current + 1
        stateSeqRef.current = seq
        return loadState().then(function (next) {
          if (!mountedRef.current || seq !== stateSeqRef.current) return
          setSnapshot(next)
          setStateError('')
        }).catch(function (error) {
          if (!mountedRef.current || seq !== stateSeqRef.current) return
          setStateError(errorMessage(error) || tRef.current('error.unknown'))
        }).then(function () {
          if (!mountedRef.current || seq !== stateSeqRef.current) return
          setLoading(false)
        })
      }, [])

      React.useEffect(function () {
        mountedRef.current = true
        fetchState({ initial: true })
        const timer = setInterval(function () { fetchState() }, POLL_MS)
        return function () {
          clearInterval(timer)
          mountedRef.current = false
        }
      }, [fetchState])

      const tasks = snapshot && Array.isArray(snapshot.tasks) ? snapshot.tasks : []
      const workspaces = snapshot && Array.isArray(snapshot.workspaces) ? snapshot.workspaces : []
      const selectedTask = selectedId ? findTask(tasks, selectedId) : null
      const selectedRevision = selectedTask ? selectedTask.revision : null

      React.useEffect(function () {
        if (!selectedId) return undefined
        let cancelled = false
        setDetailLoading(true)
        setDetailError('')
        loadTask(selectedId).then(function (view) {
          if (cancelled || !mountedRef.current) return
          setDetail(view)
        }).catch(function (error) {
          if (cancelled || !mountedRef.current) return
          setDetailError(errorMessage(error) || tRef.current('error.unknown'))
        }).then(function () {
          if (cancelled || !mountedRef.current) return
          setDetailLoading(false)
        })
        return function () { cancelled = true }
      }, [selectedId, selectedRevision, detailTick])

      function currentOpener() {
        if (typeof document === 'undefined' || !document) return null
        const active = document.activeElement
        if (!active || active === document.body || active === document.documentElement) return null
        return active
      }

      function openSheet() {
        sheetReturnRef.current = currentOpener()
        setFormError('')
        setSheetOpen(true)
      }

      function closeSheet() {
        setSheetOpen(false)
        setFormError('')
        const opener = sheetReturnRef.current
        sheetReturnRef.current = null
        restoreFocus(opener, newTaskButtonRef.current)
      }

      function handleSelect(taskId) {
        if (!taskId || taskId === selectedId) return
        inspectorReturnRef.current = currentOpener()
        setSelectedId(taskId)
        setDetail(null)
        setDetailError('')
        setActionError('')
        setNotice('')
      }

      function handleCloseDetail() {
        setSelectedId(null)
        setDetail(null)
        setDetailError('')
        setActionError('')
        setNotice('')
        const opener = inspectorReturnRef.current
        inspectorReturnRef.current = null
        restoreFocus(opener, newTaskButtonRef.current)
      }

      function changeFilter(key) {
        if (key === filter) return
        setFilter(key)
        if (!selectedId) return
        const selected = tasks.find(function (task) { return task && task.id === selectedId })
        if (!selected || !statusInFilter(selected.status, key)) handleCloseDetail()
      }

      React.useEffect(function () {
        if (typeof document === 'undefined' || !document || typeof document.addEventListener !== 'function') return undefined
        function onKeyDown(event) {
          if (!event || event.key !== 'Escape' || event.defaultPrevented) return
          if (tab !== 'board') return
          const target = escapeAction({ sheetOpen: sheetOpen, inspectorOpen: !!selectedId, busy: busy })
          if (!target) return
          if (typeof event.preventDefault === 'function') event.preventDefault()
          if (target === 'sheet') closeSheet()
          else handleCloseDetail()
        }
        document.addEventListener('keydown', onKeyDown)
        return function () { document.removeEventListener('keydown', onKeyDown) }
      }, [sheetOpen, selectedId, busy, tab])

      function refreshAll() {
        setDetailTick(function (count) { return count + 1 })
        return fetchState()
      }

      function performAction(key, runFactory) {
        if (busyRef.current) return Promise.resolve({ ok: false, skipped: true })
        busyRef.current = true
        setBusy(key)
        return Promise.resolve().then(runFactory).then(function (result) {
          if (!mountedRef.current) return { ok: true, result: result }
          return refreshAll().then(function () { return { ok: true, result: result } })
        }).catch(function (error) {
          return { ok: false, error: errorMessage(error) || tRef.current('error.unknown') }
        }).then(function (outcome) {
          busyRef.current = false
          if (mountedRef.current) setBusy('')
          return outcome
        })
      }

      function handleCreate(input) {
        setFormError('')
        return performAction('create', function () { return createTask(input) }).then(function (outcome) {
          if (!mountedRef.current) return false
          if (!outcome.ok) {
            if (!outcome.skipped) setFormError(outcome.error || tRef.current('error.unknown'))
            return false
          }
          const view = outcome.result && outcome.result.view ? outcome.result.view : null
          const createdTask = view && view.task && typeof view.task.id === 'string' ? view.task : null
          setFilter('active')
          if (createdTask) {
            setSelectedId(createdTask.id)
            setDetail(view)
            setDetailError('')
            setActionError('')
            setNotice(tRef.current('action.created'))
            inspectorReturnRef.current = newTaskButtonRef.current
          }
          sheetReturnRef.current = newTaskButtonRef.current
          closeSheet()
          return true
        })
      }

      function runDetailAction(key, runFactory, message) {
        setActionError('')
        setNotice('')
        return performAction(key, runFactory).then(function (outcome) {
          if (!mountedRef.current) return outcome
          if (!outcome.ok) {
            if (!outcome.skipped) setActionError(outcome.error || tRef.current('error.unknown'))
            return outcome
          }
          const nextFilter = filterAfterAction(key)
          if (nextFilter) setFilter(nextFilter)
          const text = typeof message === 'function' ? message(outcome.result) : (message || tRef.current('action.done'))
          setNotice(text || tRef.current('action.done'))
          return outcome
        })
      }

      const counts = filterCounts(tasks)
      const detailView = detail && detail.task && detail.task.id === selectedId ? detail : null
      const agents = snapshot && Array.isArray(snapshot.agents) ? snapshot.agents : []
      const environments = snapshot && Array.isArray(snapshot.environments) ? snapshot.environments : []
      const taskAgents = snapshot && isObject(snapshot.taskAgents) ? snapshot.taskAgents : {}
      const snapshotReviews = snapshot && snapshot.reviews && Array.isArray(snapshot.reviews[selectedId]) ? snapshot.reviews[selectedId] : null
      const selectedReviews = snapshotReviews !== null
        ? snapshotReviews
        : (detailView && Array.isArray(detailView.reviews) ? detailView.reviews : [])
      const snapshotExecutions = snapshot && snapshot.executions && Array.isArray(snapshot.executions[selectedId]) ? snapshot.executions[selectedId] : null
      const selectedExecutions = snapshotExecutions !== null
        ? snapshotExecutions
        : (detailView && Array.isArray(detailView.executions) ? detailView.executions : [])
      const visibleTasks = tasksForFilter(tasks, filter)
      const visibleStatuses = statusesForFilter(filter)
      const filterEmpty = tasks.length > 0 && visibleTasks.length === 0
      const emptyFilterKey = filter === 'completed' ? 'completed' : 'active'

      return h('div', { className: 'dw-root' },
        h('div', { className: 'dw-page' },
          h('header', { className: 'dw-header' },
            h('div', { className: 'dw-header-main' },
              h('h1', { className: 'dw-title' }, t('title')),
              h('div', { className: 'dw-tabs', role: 'tablist', 'aria-label': t('title') },
                h('button', { type: 'button', role: 'tab', className: 'dw-tab', 'aria-selected': tab === 'board', onClick: function () { setTab('board') } }, t('tab.board')),
                h('button', { type: 'button', role: 'tab', className: 'dw-tab', 'aria-selected': tab === 'settings', onClick: function () { setSheetOpen(false); setTab('settings') } }, t('tab.settings'))
              )
            ),
            h('div', { className: 'dw-header-actions' },
              tab === 'board' ? h('button', {
                type: 'button',
                ref: newTaskButtonRef,
                className: 'dw-button dw-button--primary dw-button--new',
                'aria-haspopup': 'dialog',
                onClick: openSheet,
              }, t('form.heading')) : null
            )
          ),
          tab === 'settings'
            ? h(AgentsSettingsPage, { t: t })
            : h(React.Fragment, null,
          snapshot ? h('div', { className: 'dw-toolbar' },
            h('div', { className: 'dw-filter', role: 'group', 'aria-label': t('filter.label') },
              FILTERS.map(function (key) {
                const label = t('filter.' + key)
                const count = counts[key]
                const aria = t('filter.accessible').replace('{label}', label).replace('{count}', String(count))
                return h('button', {
                  key: key,
                  type: 'button',
                  className: 'dw-filter-button',
                  'aria-pressed': filter === key ? 'true' : 'false',
                  'aria-label': aria,
                  onClick: function () { changeFilter(key) },
                },
                  h('span', { className: 'dw-filter-label' }, label),
                  h('span', { className: 'dw-filter-count' }, String(count))
                )
              })
            )
          ) : null,
          notice && !selectedId ? h('p', { className: 'dw-notice', role: 'status' }, notice) : null,
          stateError && snapshot ? h('div', { className: 'dw-alert dw-alert--banner', role: 'alert' },
            h('span', { className: 'dw-alert-text' }, stateError),
            h('span', { className: 'dw-alert-actions' },
              h('button', { type: 'button', className: 'dw-button dw-button--small', onClick: function () { fetchState() } }, t('retry')),
              h('button', { type: 'button', className: 'dw-button dw-button--quiet dw-button--small', onClick: function () { setStateError('') }, 'aria-label': t('dismiss') }, t('dismiss'))
            )
          ) : null,
          loading && !snapshot ? h('p', { className: 'dw-loading', role: 'status' }, t('loading')) : null,
          !loading && !snapshot && stateError ? h('div', { className: 'dw-error-panel', role: 'alert' },
            h('h2', { className: 'dw-error-title' }, t('error.load')),
            h('p', { className: 'dw-error-text' }, stateError),
            h('div', { className: 'dw-form-actions' },
              h('button', { type: 'button', className: 'dw-button dw-button--primary', onClick: function () { fetchState({ initial: true }) } }, t('retry'))
            )
          ) : null,
          snapshot ? (
            tasks.length === 0 || filterEmpty ? h('div', { className: 'dw-empty' },
              h('h2', { className: 'dw-empty-title' }, tasks.length === 0 ? t('empty.title') : t('empty.' + emptyFilterKey + '.title')),
              h('p', { className: 'dw-empty-body' }, tasks.length === 0 ? t('empty.body') : t('empty.' + emptyFilterKey + '.body')),
              h('div', { className: 'dw-empty-actions' },
                tasks.length === 0
                  ? h('button', { type: 'button', className: 'dw-button dw-button--new', onClick: openSheet }, t('empty.cta'))
                  : h('button', { type: 'button', className: 'dw-button', onClick: function () { setFilter(emptyFilterKey === 'active' ? 'completed' : 'active') } }, t('empty.' + emptyFilterKey + '.cta'))
              )
            ) : h('div', { className: 'dw-body' + (selectedId ? ' dw-body--detail' : '') },
              h('div', { className: 'dw-board' },
                h(TaskBoard, { t: t, tasks: visibleTasks, statuses: visibleStatuses, selectedId: selectedId, onSelect: handleSelect, reviews: snapshot && snapshot.reviews ? snapshot.reviews : {} })
              ),
              selectedId ? h('div', { className: 'dw-scrim', 'aria-hidden': 'true', onClick: handleCloseDetail }) : null,
              selectedId ? h(TaskDetail, {
                key: selectedId,
                t: t,
                taskId: selectedId,
                task: selectedTask,
                view: detailView,
                workspaces: workspaces,
                reviews: selectedReviews,
                agents: agents,
                environments: environments,
                taskAgents: taskAgents,
                executions: selectedExecutions,
                loading: detailLoading,
                error: detailError,
                busy: busy,
                actionError: actionError,
                notice: notice,
                onClose: handleCloseDetail,
                onRetry: function () { setDetailTick(function (count) { return count + 1 }) },
                onAction: runDetailAction,
                onDismissActionError: function () { setActionError('') },
              }) : null
            )
          ) : null,
          sheetOpen ? h(NewTaskSheet, {
            t: t,
            workspaces: workspaces,
            busy: busy,
            error: formError,
            onCreate: handleCreate,
            onCancel: closeSheet,
            onDismissError: function () { setFormError('') },
          }) : null
            )
        )
      )
    }

    function ensureStyles() {
      if (typeof document === 'undefined' || !document || typeof document.createElement !== 'function') return null
      const existing = document.getElementById(STYLE_ID)
      if (existing) return existing
      const element = document.createElement('style')
      element.id = STYLE_ID
      element.textContent = CSS
      if (document.head && typeof document.head.appendChild === 'function') document.head.appendChild(element)
      return element
    }

    function apply(ctx) {
      ctx.effect(function () {
        const element = ensureStyles()
        return function () { if (element && typeof element.remove === 'function') element.remove() }
      }, 'dsh-work: styles')
      ctx.effect(function () { return ctx.locale.register(NS, 'zh', ZH_DICT) }, 'dsh-work: zh')
      ctx.effect(function () { return ctx.locale.register(NS, 'en', EN_DICT) }, 'dsh-work: en')
      const t = ctx.locale.bind(NS)

      ctx.effect(function () {
        return ctx.slots.inject('main', function () {
          return ctx.slots.register({
            name: 'main',
            key: PANEL_ID,
            locale: NS,
          }, WorkBoardPage)
        })
      }, 'dsh-work: main panel')


      ctx.effect(function () {
        return ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 45,
            locale: NS,
            label: function () { return t('panel') },
          }, WorkBoardIcon)
        })
      }, 'dsh-work: sidebar entry')
    }

    exports.apply = apply
    exports.inject = ['slots', 'locale']
    exports.__internals = {
      NS: NS,
      PANEL_ID: PANEL_ID,
      STYLE_ID: STYLE_ID,
      API_STATE: API_STATE,
      API_TASK: API_TASK,
      API_ACTION: API_ACTION,
      GUARD_HEADERS: GUARD_HEADERS,
      POLL_MS: POLL_MS,
      MAX_EVENTS: MAX_EVENTS,
      STATUSES: STATUSES,
      PRIORITIES: PRIORITIES,
      RUN_STATUSES: RUN_STATUSES,
      ACTIONS_BY_STATUS: ACTIONS_BY_STATUS,
      FILTERS: FILTERS,
      FILTER_STATUSES: FILTER_STATUSES,
      FILTER_AFTER_ACTION: FILTER_AFTER_ACTION,
      EN: EN_DICT,
      ZH: ZH_DICT,
      CSS: CSS,
      readJsonResponse: readJsonResponse,
      requestJson: requestJson,
      loadState: loadState,
      loadTask: loadTask,
      buildCreateTaskPayload: buildCreateTaskPayload,
      createTask: createTask,
      buildAssignPayload: buildAssignPayload,
      assignTask: assignTask,
      buildUpdatePayload: buildUpdatePayload,
      updateTask: updateTask,
      buildStartPayload: buildStartPayload,
      startTask: startTask,
      buildRunAgentPayload: buildRunAgentPayload,
      runAgent: runAgent,
      buildSetTaskAgentsPayload: buildSetTaskAgentsPayload,
      setTaskAgents: setTaskAgents,
      buildRejectPayload: buildRejectPayload,
      rejectTask: rejectTask,
      acceptTask: acceptTask,
      unblockTask: unblockTask,
      buildAnswerBlockPayload: buildAnswerBlockPayload,
      answerBlock: answerBlock,
      latestBlockQuestion: latestBlockQuestion,
      cancelTask: cancelTask,
      runReview: runReview,
      buildSaveAgentPayload: buildSaveAgentPayload,
      saveAgent: saveAgent,
      deleteAgent: deleteAgent,
      discoverAgents: discoverAgents,
      saveEnvironment: saveEnvironment,
      deleteEnvironment: deleteEnvironment,
      executionActorForAgent: executionActorForAgent,
      agentCanClaimTask: agentCanClaimTask,
      eligibleAgentsForTask: eligibleAgentsForTask,
      taskAgentSelection: taskAgentSelection,
      selectedReviewAgentIds: selectedReviewAgentIds,
      defaultExecutionAgentId: defaultExecutionAgentId,
      reviewSelectionPatch: reviewSelectionPatch,
      reviewAgentIdsForRun: reviewAgentIdsForRun,
      agentInvocationForPreset: agentInvocationForPreset,
      agentPresetFor: agentPresetFor,
      agentSummary: agentSummary,
      environmentList: environmentList,
      environmentById: environmentById,
      environmentSummary: environmentSummary,
      agentEnvironmentId: agentEnvironmentId,
      agentEnvironment: agentEnvironment,
      agentEnvironmentName: agentEnvironmentName,
      agentSelectionLabel: agentSelectionLabel,
      buildEnvironmentDiscovery: buildEnvironmentDiscovery,
      actionsForStatus: actionsForStatus,
      capabilities: capabilities,
      computeStats: computeStats,
      filterCounts: filterCounts,
      statusesForFilter: statusesForFilter,
      statusInFilter: statusInFilter,
      tasksForFilter: tasksForFilter,
      filterAfterAction: filterAfterAction,
      normalizeAssigneeKind: normalizeAssigneeKind,
      assignedSessionId: assignedSessionId,
      primaryActionForStatus: primaryActionForStatus,
      actionGroupsForTask: actionGroupsForTask,
      escapeAction: escapeAction,
      focusElement: focusElement,
      restoreFocus: restoreFocus,
      formatActor: formatActor,
      formatAssignee: formatAssignee,
      formatWorkspace: formatWorkspace,
      formatArtifact: formatArtifact,
      summarizeEventData: summarizeEventData,
      formatTimestamp: formatTimestamp,
      uiLocale: uiLocale,
      localizeUnavailableReason: localizeUnavailableReason,
      reviewIsUnavailable: reviewIsUnavailable,
      latestReviewsForCurrentResult: latestReviewsForCurrentResult,
      isSafeHttpUrl: isSafeHttpUrl,
      renderMarkdown: renderMarkdown,
      firstContentLine: firstContentLine,
      cardSnippet: cardSnippet,
      detailSectionOrder: detailSectionOrder,
      taskHasBlockQuestion: taskHasBlockQuestion,
      isLongSection: isLongSection,
      MarkdownView: MarkdownView,
      CollapsibleBlock: CollapsibleBlock,
      MarkdownSection: MarkdownSection,
      workspaceOptionValue: workspaceOptionValue,
      toTaskWorkspace: toTaskWorkspace,
      compareTasks: compareTasks,
      copyText: copyText,
      WorkBoardPage: WorkBoardPage,
      TaskDetail: TaskDetail,
      TaskBoard: TaskBoard,
      TaskCard: TaskCard,
      CreateTaskForm: CreateTaskForm,
      NewTaskSheet: NewTaskSheet,
      AgentsSettingsPage: AgentsSettingsPage,
      WorkBoardIcon: WorkBoardIcon,
    }

    return module.exports
  },
})
