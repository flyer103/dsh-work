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
      active: ['open', 'in_progress', 'review', 'blocked'],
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
      eyebrow: 'DSH Work',
      title: 'Work board',
      subtitle: 'Coordinate tasks, sessions, leases, and human acceptance on one board.',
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
        noActions: 'No actions are available in this state.',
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
        },
        verdict: {
          pass: 'Pass',
          fail: 'Fail',
          unknown: 'No verdict',
        },
        trigger: {
          auto: 'Automatic',
          manual: 'Manual',
        },
      },
      reviewers: {
        open: 'Reviewers',
        title: 'Review agents',
        hint: 'Reviewers run when a task enters review or when you click Run agent review. Changes apply to new reviews immediately.',
        empty: 'No review agents configured.',
        add: 'Add reviewer',
        edit: 'Edit',
        delete: 'Delete',
        confirmDelete: 'Confirm delete',
        keep: 'Keep',
        idLabel: 'Reviewer id',
        idHint: 'Unique id; cannot be changed after saving.',
        nameLabel: 'Display name',
        kindLabel: 'Kind',
        commandLabel: 'Command',
        commandHint: 'Executable on the Host (local) or on the remote machine (remote).',
        argsLabel: 'Arguments (one per line)',
        cwdLabel: 'Working directory (optional)',
        hostLabel: 'SSH host',
        userLabel: 'SSH user (optional)',
        portLabel: 'SSH port (optional)',
        timeoutLabel: 'Timeout in seconds',
        save: 'Save reviewer',
        saving: 'Saving…',
        cancel: 'Cancel',
        idRequired: 'Enter a reviewer id.',
        commandRequired: 'Enter a command.',
        saved: 'Reviewer saved.',
        deleted: 'Reviewer deleted.',
        close: 'Close reviewers',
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
        accept: 'Accept',
        rejectOpen: 'Reject…',
        reject: 'Reject',
        rejectTask: 'Reject task',
        rejectReasonLabel: 'Rejection reason (optional)',
        rejectReasonPlaceholder: 'What needs to change?',
        unblock: 'Unblock',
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
      eyebrow: 'DSH Work',
      title: '工作板',
      subtitle: '在一块看板上协调任务、会话、租约与人工验收。',
      loading: '正在读取看板…',
      retry: '重试',
      dismiss: '关闭',
      filter: {
        label: '任务筛选',
        active: '进行中',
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
      },
      assignee: {
        unassigned: '未分配',
        kind: {
          agent: '智能体',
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
        noActions: '当前状态没有可执行的操作。',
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
        title: '智能体评审',
        empty: '还没有智能体评审。',
        hint: '评审仅供参考，不会阻断人工验收。',
        run: '发起智能体评审',
        started: '智能体评审已启动。',
        output: '输出',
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
        },
        verdict: {
          pass: '通过',
          fail: '不通过',
          unknown: '无结论',
        },
        trigger: {
          auto: '自动',
          manual: '手动',
        },
      },
      reviewers: {
        open: '评审 Agent',
        title: '评审 Agent 配置',
        hint: '任务进入 review 或点击“发起智能体评审”时运行评审 Agent；修改后对新的评审立即生效。',
        empty: '还没有配置评审 Agent。',
        add: '新增评审 Agent',
        edit: '编辑',
        delete: '删除',
        confirmDelete: '确认删除',
        keep: '保留',
        idLabel: '评审 Agent ID',
        idHint: '唯一 ID，保存后不可修改。',
        nameLabel: '显示名称',
        kindLabel: '类型',
        commandLabel: '命令',
        commandHint: '本地在 Host 上执行，远程在远程机器上执行。',
        argsLabel: '参数（每行一个）',
        cwdLabel: '工作目录（可选）',
        hostLabel: 'SSH Host',
        userLabel: 'SSH 用户（可选）',
        portLabel: 'SSH 端口（可选）',
        timeoutLabel: '超时时间（秒）',
        save: '保存评审 Agent',
        saving: '保存中…',
        cancel: '取消',
        idRequired: '请填写评审 Agent ID。',
        commandRequired: '请填写命令。',
        saved: '评审 Agent 已保存。',
        deleted: '评审 Agent 已删除。',
        close: '关闭评审 Agent 配置',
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
        assignOpen: '分配…',
        assignHint: '分配不会启动任务；请使用“运行”，或让已分配的会话自行领取。',
        assignKindLabel: '负责人类型',
        assigneeIdLabel: '智能体或会话 ID',
        assigneeIdPlaceholder: '智能体或会话 ID',
        assigneeIdHint: '请填写智能体或会话的 DSH 会话 ID。',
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
        accept: '验收通过',
        rejectOpen: '驳回…',
        reject: '驳回',
        rejectTask: '驳回任务',
        rejectReasonLabel: '驳回原因（可选）',
        rejectReasonPlaceholder: '需要修改什么？',
        unblock: '解除阻塞',
        cancelOpen: '取消任务…',
        cancelConfirmTitle: '取消这个任务？',
        cancelConfirmBody: '这会停止当前运行并把任务移到“已取消”，且无法撤销。',
        cancelKeep: '保留任务',
        cancel: '取消任务',
        working: '处理中…',
        needSession: '请先填写已有会话 ID。',
        needAssignee: '请先填写智能体或会话 ID。',
        created: '任务已创建。',
        started: '已在会话 {sessionId} 中启动。',
        assigned: '任务已分配。',
        accepted: '任务已验收。',
        rejected: '任务已退回修改。',
        unblocked: '任务已解除阻塞。',
        cancelled: '任务已取消。',
        reviewStarted: '智能体评审已启动。',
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
      .dw-page { display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; max-width: 1500px; margin: 0 auto; padding: clamp(1rem, 2.5vw, 2rem); gap: 1rem; }
      .dw-header { display: flex; flex: none; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 1rem 1.5rem; }
      .dw-header-main { flex: 1 1 16rem; min-width: 0; }
      .dw-eyebrow { margin: 0 0 .375rem; color: var(--dsw-alias-brand-primary, #4b63d8); font-size: .6875rem; font-weight: 650; letter-spacing: .06em; text-transform: uppercase; }
      .dw-title { margin: 0; font-size: 1.75rem; font-weight: 600; line-height: 1.2; letter-spacing: -.01em; overflow-wrap: anywhere; }
      .dw-subtitle { margin: .5rem 0 0; color: var(--dsw-alias-label-secondary, #68707c); font-size: .875rem; line-height: 1.5; }
      .dw-header-actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: .5rem; }
      .dw-toolbar { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: .75rem; min-width: 0; }
      .dw-filter { display: inline-flex; align-items: center; gap: .25rem; max-width: 100%; padding: .25rem; overflow-x: auto; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.08)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.2)); border-radius: .75rem; }
      .dw-filter-button { display: inline-flex; flex: none; align-items: center; justify-content: center; gap: .375rem; min-height: 2rem; padding: .375rem .75rem; color: var(--dsw-alias-label-secondary, #68707c); background: transparent; border: 1px solid transparent; border-radius: .5625rem; font: inherit; font-size: .8125rem; line-height: 1.4; white-space: nowrap; cursor: pointer; transition: background-color .15s ease, color .15s ease, border-color .15s ease; }
      .dw-filter-button:hover { color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-interactive-bg-hover, rgba(127,135,148,.1)); }
      .dw-filter-button[aria-pressed="true"] { color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-layer-1, #fff); border-color: var(--dsw-alias-border-l2, rgba(127,135,148,.3)); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,.06); }
      .dw-filter-label { overflow: hidden; text-overflow: ellipsis; }
      .dw-filter-count { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; font-variant-numeric: tabular-nums; }
      .dw-alert { display: flex; align-items: flex-start; justify-content: space-between; gap: .75rem; margin: 0 0 .75rem; padding: .625rem .75rem; color: var(--dsw-alias-state-error-primary, #c83c3c); background: var(--dsw-alias-state-error-secondary, rgba(200,60,60,.08)); border: 1px solid var(--dsw-alias-state-error-tertiary, rgba(200,60,60,.25)); border-radius: .625rem; font-size: .8125rem; line-height: 1.55; }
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
      .dw-button--danger:hover { background: var(--dsw-alias-state-error-secondary, rgba(200,60,60,.08)); }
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
      .dw-body--detail { grid-template-columns: minmax(0, 1fr) 23.75rem; }
      .dw-board { min-width: 0; min-height: 0; overflow-y: auto; overflow-x: hidden; padding-bottom: .25rem; }
      .dw-lanes { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(15.5rem, 1fr); gap: 1rem; align-items: start; min-width: 0; overflow-x: auto; padding-bottom: .5rem; }
      .dw-lane { min-width: 0; padding: .75rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.2)); border-radius: .8125rem; }
      .dw-lane-head { display: flex; align-items: center; gap: .4375rem; padding: .125rem .125rem .5625rem; }
      .dw-lane-dot { display: inline-block; width: .4375rem; height: .4375rem; flex: none; border-radius: 50%; background: var(--dsw-alias-label-tertiary, #8a919c); }
      .dw-lane-dot--open { background: var(--dsw-alias-brand-primary, #4b63d8); }
      .dw-lane-dot--in_progress { background: var(--dsw-alias-state-warning-primary, #b7791f); }
      .dw-lane-dot--review { background: var(--dsw-alias-brand-primary, #4b63d8); }
      .dw-lane-dot--blocked { background: var(--dsw-alias-state-error-primary, #c83c3c); }
      .dw-lane-dot--done { background: var(--dsw-alias-state-success-primary, #29805d); }
      .dw-lane-dot--cancelled { background: var(--dsw-alias-label-tertiary, #8a919c); }
      .dw-lane-title { margin: 0; font-size: .78125rem; font-weight: 600; line-height: 1.4; }
      .dw-lane-count { margin-left: auto; min-width: 1.25rem; padding: .0625rem .375rem; color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); border-radius: 999px; font-size: .6875rem; line-height: 1.5; text-align: center; font-variant-numeric: tabular-nums; }
      .dw-lane-cards { display: flex; flex-direction: column; gap: .5rem; }
      .dw-lane-empty { margin: 0; padding: .75rem .5rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; line-height: 1.5; text-align: center; }
      .dw-card { position: relative; display: flex; flex-direction: column; align-items: stretch; gap: .5rem; width: 100%; min-height: 2rem; padding: .75rem .875rem; color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.22)); border-radius: .625rem; font: inherit; text-align: left; cursor: pointer; transition: border-color .15s ease, background-color .15s ease, box-shadow .15s ease; }
      .dw-card:hover { border-color: var(--dsw-alias-border-l2, rgba(127,135,148,.36)); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.04)); }
      .dw-card--selected { border-color: var(--dsw-alias-brand-primary, #4b63d8); background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4b63d8) 5%, var(--dsw-alias-bg-layer-1, #fff)); box-shadow: inset .1875rem 0 0 var(--dsw-alias-brand-primary, #4b63d8), 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary, #4b63d8) 24%, transparent); }
      .dw-card-title { font-size: .9375rem; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
      .dw-card-row { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem; }
      .dw-card-meta { display: flex; flex-direction: column; gap: .125rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; line-height: 1.45; }
      .dw-card-meta-item { overflow-wrap: anywhere; }
      .dw-card-flag { color: var(--dsw-alias-brand-primary, #4b63d8); font-size: .6875rem; font-weight: 600; line-height: 1.4; }
      .dw-priority { display: inline-flex; align-items: center; align-self: flex-start; padding: .0625rem .4375rem; border: 1px solid transparent; border-radius: 999px; font-size: .6875rem; font-weight: 600; line-height: 1.6; white-space: nowrap; }
      .dw-priority--low { color: var(--dsw-alias-label-tertiary, #8a919c); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.12)); }
      .dw-priority--normal { color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.12)); border-color: var(--dsw-alias-border-l1, rgba(127,135,148,.18)); }
      .dw-priority--high { color: var(--dsw-alias-state-warning-primary, #a15c00); background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #a15c00) 12%, transparent); }
      .dw-priority--urgent { color: var(--dsw-alias-state-error-primary, #c83c3c); background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #c83c3c) 12%, transparent); }
      .dw-scrim { display: none; }
      .dw-detail { display: flex; flex-direction: column; min-width: 0; min-height: 0; max-height: 100%; overflow: hidden; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l2, rgba(127,135,148,.3)); border-radius: .875rem; }
      .dw-detail-head { flex: none; position: sticky; top: 0; z-index: 2; padding: 1rem 1.375rem .875rem; background: var(--dsw-alias-bg-layer-1, #fff); border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      .dw-detail-head-top { display: flex; align-items: flex-start; justify-content: space-between; gap: .75rem; }
      .dw-detail-head-main { flex: 1 1 auto; min-width: 0; }
      .dw-detail-title { margin: .5rem 0 0; font-size: 1.125rem; font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
      .dw-detail-idline { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem .75rem; margin-top: .5rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; line-height: 1.45; }
      .dw-detail-badges { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem; min-width: 0; }
      .dw-detail-actions { flex: none; position: sticky; top: 0; z-index: 1; padding: 1rem 1.375rem; background: var(--dsw-alias-bg-layer-1, #fff); border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      .dw-detail-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: .875rem 1.375rem 1.375rem; }
      .dw-status { display: inline-flex; align-items: center; padding: .125rem .5625rem; color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.1)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.2)); border-radius: 999px; font-size: .71875rem; font-weight: 600; line-height: 1.5; white-space: nowrap; }
      .dw-section { margin-top: .875rem; padding-top: .75rem; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      .dw-detail-scroll > .dw-section:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
      .dw-section-title { margin: 0 0 .5rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; font-weight: 650; letter-spacing: .06em; text-transform: uppercase; line-height: 1.4; }
      .dw-muted { margin: 0; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .8125rem; line-height: 1.55; }
      .dw-hint { margin: 0 0 .375rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; line-height: 1.5; overflow-wrap: anywhere; }
      .dw-detail-minilabel { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; font-weight: 600; line-height: 1.45; }
      .dw-facts { display: flex; flex-direction: column; gap: .3125rem; margin-top: .75rem; }
      .dw-fact { display: flex; flex-wrap: wrap; align-items: baseline; gap: .25rem .5rem; font-size: .8125rem; line-height: 1.5; }
      .dw-fact-label { flex: none; min-width: 5rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .75rem; }
      .dw-fact-value { min-width: 0; overflow-wrap: anywhere; color: var(--dsw-alias-label-primary, #20242a); }
      .dw-description { margin: 0; color: var(--dsw-alias-label-primary, #20242a); font-size: .875rem; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-error-note { margin: .5rem 0 0; padding: .5rem .625rem; color: var(--dsw-alias-state-error-primary, #c83c3c); background: var(--dsw-alias-state-error-secondary, rgba(200,60,60,.08)); border-radius: .5rem; font-size: .8125rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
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
      .dw-detail-actions > .dw-hint { margin: .5rem 0 0; }
      .dw-action-panel--confirm .dw-action-row { margin-top: .625rem; }
      .dw-confirm-title { margin: 0 0 .25rem; font-size: .875rem; font-weight: 600; line-height: 1.45; }
      .dw-more-list { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-top: .5rem; padding: .5rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); border-radius: .625rem; }
      .dw-inline-error { margin: 0 0 .5rem; color: var(--dsw-alias-state-error-primary, #c83c3c); font-size: .75rem; line-height: 1.5; }
      .dw-notice { margin: .5rem 0 0; color: var(--dsw-alias-state-success-primary, #29805d); font-size: .75rem; line-height: 1.5; overflow-wrap: anywhere; }
      .dw-run-status { display: inline-flex; align-items: center; padding: .0625rem .4375rem; border-radius: 999px; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); color: var(--dsw-alias-label-secondary, #68707c); font-size: .6875rem; font-weight: 600; line-height: 1.55; white-space: nowrap; }
      .dw-run-status--running { color: var(--dsw-alias-state-warning-primary, #a15c00); }
      .dw-run-status--completed { color: var(--dsw-alias-state-success-primary, #29805d); }
      .dw-run-status--failed { color: var(--dsw-alias-state-error-primary, #c83c3c); }
      .dw-run-status--blocked, .dw-run-status--expired { color: var(--dsw-alias-state-warning-primary, #a15c00); }
      .dw-run-list, .dw-event-list, .dw-list { display: flex; flex-direction: column; gap: .375rem; margin: 0; padding: 0; list-style: none; }
      .dw-run { padding: .5rem .5625rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); border-radius: .5625rem; }
      .dw-run--active { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #4b63d8) 45%, transparent); }
      .dw-run-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .375rem; }
      .dw-run-id { color: var(--dsw-alias-label-primary, #20242a); overflow-wrap: anywhere; }
      .dw-run-meta { margin-top: .25rem; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; line-height: 1.5; overflow-wrap: anywhere; }
      .dw-run-note { margin-top: .25rem; color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-result-summary { margin: 0; color: var(--dsw-alias-label-primary, #20242a); font-size: .875rem; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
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
      .dw-activity-summary { display: flex; align-items: center; gap: .5rem; min-height: 2rem; cursor: pointer; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; font-weight: 650; letter-spacing: .06em; text-transform: uppercase; line-height: 1.4; list-style: none; }
      .dw-activity-summary::-webkit-details-marker { display: none; }
      .dw-activity-summary::before { content: '▸'; font-size: .75rem; letter-spacing: 0; }
      .dw-activity[open] .dw-activity-summary::before { content: '▾'; }
      .dw-activity-summary:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4b63d8); outline-offset: 2px; border-radius: .25rem; }
      .dw-activity-count { padding: .0625rem .375rem; border-radius: 999px; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.12)); color: var(--dsw-alias-label-secondary, #68707c); font-size: .6875rem; letter-spacing: 0; font-variant-numeric: tabular-nums; }
      .dw-activity-body { padding-top: .375rem; }
      .dw-review-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; margin-bottom: .5rem; }
      .dw-review-list { display: flex; flex-direction: column; gap: .5rem; margin: 0; padding: 0; list-style: none; }
      .dw-review { display: flex; flex-direction: column; gap: .25rem; padding: .625rem .75rem; border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); border-radius: .625rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); }
      .dw-review-head { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem .5rem; }
      .dw-review-name { font-size: .8125rem; font-weight: 600; overflow-wrap: anywhere; }
      .dw-review-kind { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; }
      .dw-review-verdict { color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; font-weight: 600; }
      .dw-review-meta { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; }
      .dw-review-summary { margin: 0; color: var(--dsw-alias-label-primary, #20242a); font-size: .8125rem; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-review-output { color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; }
      .dw-review-output summary { cursor: pointer; }
      .dw-review-pre { margin: .375rem 0 0; padding: .5rem; max-height: 16rem; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; background: var(--dsw-alias-bg-layer-1, #fff); border-radius: .5rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .6875rem; }
      .dw-sheet--reviewers { width: min(42rem, 92vw); }
      .dw-reviewer-list { display: flex; flex-direction: column; gap: .5rem; margin: 0; padding: 0; list-style: none; }
      .dw-reviewer-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; padding: .625rem .75rem; border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); border-radius: .625rem; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); }
      .dw-reviewer-main { display: flex; flex-direction: column; gap: .25rem; min-width: 0; flex: 1 1 14rem; }
      .dw-reviewer-title { display: flex; flex-wrap: wrap; align-items: baseline; gap: .375rem .5rem; }
      .dw-reviewer-name { font-size: .8125rem; font-weight: 600; overflow-wrap: anywhere; }
      .dw-reviewer-kind { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; }
      .dw-reviewer-id { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: .6875rem; }
      .dw-reviewer-command { color: var(--dsw-alias-label-secondary, #68707c); font-size: .75rem; overflow-wrap: anywhere; }
      .dw-reviewer-actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: .25rem; }
      .dw-sheet-overlay { position: absolute; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center; padding: 1rem; background: color-mix(in srgb, var(--dsw-alias-label-primary, #20242a) 28%, transparent); }
      .dw-sheet { display: flex; flex-direction: column; width: min(35rem, 92vw); max-height: calc(100% - 2rem); overflow: hidden; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l2, rgba(127,135,148,.3)); border-radius: 1rem; box-shadow: 0 1.5rem 4rem rgba(0,0,0,.24); }
      .dw-sheet-form { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
      .dw-sheet-head { flex: none; padding: 1.25rem 1.5rem .75rem; }
      .dw-sheet-title { margin: 0; font-size: 1.125rem; font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
      .dw-sheet-body { display: flex; flex: 1 1 auto; flex-direction: column; gap: .75rem; min-height: 0; padding: 0 1.5rem 1rem; overflow-y: auto; }
      .dw-sheet-foot { position: sticky; bottom: 0; display: flex; flex: none; flex-wrap: wrap; justify-content: flex-end; gap: .5rem; padding: .875rem 1.5rem 1rem; background: var(--dsw-alias-bg-layer-1, #fff); border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      @media (max-width: 1279px) {
        .dw-body--detail { grid-template-columns: minmax(0, 1fr); }
        .dw-detail { position: absolute; top: 0; right: 0; bottom: 0; z-index: 30; width: min(26.25rem, 92vw); max-height: none; border-radius: .875rem 0 0 .875rem; box-shadow: -1rem 0 2.5rem rgba(0,0,0,.18); }
        .dw-scrim { display: block; position: absolute; inset: 0; z-index: 29; background: color-mix(in srgb, var(--dsw-alias-label-primary, #20242a) 24%, transparent); }
      }
      @media (max-width: 899px) {
        .dw-header { flex-direction: column; align-items: flex-start; }
        .dw-header-actions { width: 100%; }
        .dw-lanes { grid-auto-flow: row; grid-auto-columns: auto; grid-template-columns: minmax(0, 1fr); overflow-x: visible; }
        .dw-detail { width: 100%; max-width: none; border-radius: 0; }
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

    async function cancelTask(taskId) {
      return requestJson(API_ACTION, { method: 'POST', body: { action: 'cancel-task', taskId: taskId } })
    }

    async function runReview(taskId) {
      return requestJson(API_ACTION, { method: 'POST', body: { action: 'run-review', taskId: taskId } })
    }

    function buildSaveReviewerPayload(reviewer, originalId) {
      const payload = { action: 'save-reviewer', reviewer: reviewer }
      if (typeof originalId === 'string' && originalId) payload.originalId = originalId
      return payload
    }

    async function saveReviewer(reviewer, originalId) {
      return requestJson(API_ACTION, { method: 'POST', body: buildSaveReviewerPayload(reviewer, originalId) })
    }

    async function deleteReviewer(reviewerId) {
      return requestJson(API_ACTION, { method: 'POST', body: { action: 'delete-reviewer', reviewerId: reviewerId } })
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

    function primaryActionForStatus(status, assignee) {
      const kind = normalizeAssigneeKind(assignee)
      if (status === 'open') {
        if (kind === 'agent' || kind === 'session') return 'run-assigned'
        if (kind === 'human') return null
        return 'run-new'
      }
      if (status === 'review') return 'accept'
      if (status === 'blocked') return 'unblock'
      return null
    }

    function actionGroupsForTask(task) {
      const status = task && typeof task.status === 'string' ? task.status : ''
      const assignee = task && task.assignee
      const kind = normalizeAssigneeKind(assignee)
      const primaryAction = primaryActionForStatus(status, assignee)
      const primary = primaryAction ? [primaryAction] : []
      let secondary = []
      let overflow = []
      if (status === 'open') {
        if (kind !== 'human') secondary = ['run-session']
        overflow = ['edit', 'assign', 'cancel']
      } else if (status === 'review') {
        secondary = ['reject']
        overflow = ['edit']
      } else if (status === 'in_progress' || status === 'blocked') {
        overflow = ['edit', 'cancel']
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

    function formatTimestamp(value) {
      if (typeof value !== 'number' || !isFinite(value)) return ''
      const date = new Date(value)
      try { return date.toLocaleString() } catch (error) { return date.toISOString() }
    }

    function formatArtifact(artifact) {
      if (typeof artifact === 'string') return artifact
      if (!isObject(artifact)) return ''
      const path = typeof artifact.path === 'string' ? artifact.path : ''
      const label = typeof artifact.label === 'string' ? artifact.label : ''
      if (label && path && label !== path) return label + ' — ' + path
      return label || path
    }

    function summarizeEventData(event) {
      const data = event && event.data
      if (!isObject(data)) return ''
      if (typeof data.body === 'string' && data.body) return data.body
      if (typeof data.reason === 'string' && data.reason) return data.reason
      if (typeof data.error === 'string' && data.error) return data.error
      if (typeof data.runId === 'string' && data.runId) {
        const rest = {}
        Object.keys(data).forEach(function (key) { if (key !== 'runId') rest[key] = data[key] })
        if (Object.keys(rest).length === 0) return data.runId
        try { return data.runId + ' ' + JSON.stringify(rest) } catch (error) { return data.runId }
      }
      try { return JSON.stringify(data) } catch (error) { return '' }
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

    function ReviewersSheet(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const reviewers = Array.isArray(props.reviewers) ? props.reviewers : []
      const [editingId, setEditingId] = React.useState(null)
      const [idValue, setIdValue] = React.useState('')
      const [nameValue, setNameValue] = React.useState('')
      const [kindValue, setKindValue] = React.useState('local')
      const [commandValue, setCommandValue] = React.useState('')
      const [argsValue, setArgsValue] = React.useState('')
      const [cwdValue, setCwdValue] = React.useState('')
      const [hostValue, setHostValue] = React.useState('')
      const [userValue, setUserValue] = React.useState('')
      const [portValue, setPortValue] = React.useState('')
      const [timeoutValue, setTimeoutValue] = React.useState('')
      const [localError, setLocalError] = React.useState('')
      const [deletingId, setDeletingId] = React.useState('')
      const busy = props.busy === 'save-reviewer' || props.busy === 'delete-reviewer'
      const editingExisting = editingId !== null && editingId !== ''
      const errorText = localError || props.error || ''
      const titleId = 'dsh-work-reviewers-title'

      function startEdit(reviewer) {
        const source = isObject(reviewer) ? reviewer : {}
        setEditingId(source.id ? String(source.id) : '')
        setIdValue(source.id ? String(source.id) : '')
        setNameValue(source.name ? String(source.name) : '')
        setKindValue(source.kind === 'remote' ? 'remote' : 'local')
        setCommandValue(source.command ? String(source.command) : '')
        setArgsValue(Array.isArray(source.args) ? source.args.join('\n') : '')
        setCwdValue(source.cwd ? String(source.cwd) : '')
        setHostValue(source.host ? String(source.host) : '')
        setUserValue(source.user ? String(source.user) : '')
        setPortValue(source.port !== undefined && source.port !== null ? String(source.port) : '')
        setTimeoutValue(source.timeoutSeconds !== undefined && source.timeoutSeconds !== null ? String(source.timeoutSeconds) : '')
        setLocalError('')
        setDeletingId('')
        if (typeof props.onDismissError === 'function') props.onDismissError()
      }

      function cancelEdit() {
        if (busy) return
        setEditingId(null)
        setLocalError('')
      }

      function handleSubmit(event) {
        event.preventDefault()
        if (busy) return
        const id = idValue.trim()
        const command = commandValue.trim()
        if (!id) { setLocalError(t('reviewers.idRequired')); return }
        if (!command) { setLocalError(t('reviewers.commandRequired')); return }
        const reviewer = { id: id, kind: kindValue === 'remote' ? 'remote' : 'local', command: command }
        if (nameValue.trim()) reviewer.name = nameValue.trim()
        const args = argsValue.split('\n').map(function (line) { return line.trim() }).filter(function (line) { return line.length > 0 })
        if (args.length > 0) reviewer.args = args
        if (cwdValue.trim()) reviewer.cwd = cwdValue.trim()
        if (reviewer.kind === 'remote') {
          if (hostValue.trim()) reviewer.host = hostValue.trim()
          if (userValue.trim()) reviewer.user = userValue.trim()
          if (portValue.trim()) reviewer.port = Number(portValue.trim())
        }
        if (timeoutValue.trim()) reviewer.timeoutSeconds = Number(timeoutValue.trim())
        setLocalError('')
        Promise.resolve(props.onSave(reviewer, editingExisting ? editingId : undefined)).then(function (outcome) {
          if (outcome && outcome.ok) {
            setEditingId(null)
            setDeletingId('')
          } else if (outcome && outcome.error) {
            setLocalError(outcome.error)
          }
        })
      }

      function handleDelete(reviewerId) {
        if (busy) return
        setLocalError('')
        Promise.resolve(props.onDelete(reviewerId)).then(function (outcome) {
          if (outcome && outcome.ok) {
            setDeletingId('')
          } else if (outcome && outcome.error) {
            setLocalError(outcome.error)
          }
        })
      }

      function handleKeyDown(event) {
        if (!event || event.key !== 'Escape' || busy) return
        if (typeof event.preventDefault === 'function') event.preventDefault()
        if (editingId !== null) cancelEdit()
        else if (typeof props.onClose === 'function') props.onClose()
      }

      function closeIfAllowed() {
        if (busy) return
        if (typeof props.onClose === 'function') props.onClose()
      }

      function field(id, label, control, hint) {
        return h('div', { className: 'dw-field' },
          h('label', { className: 'dw-label', htmlFor: id }, label),
          control,
          hint ? h('p', { className: 'dw-hint' }, hint) : null
        )
      }

      function alertNode() {
        if (!errorText) return null
        return h('div', { className: 'dw-alert', role: 'alert' },
          h('span', { className: 'dw-alert-text' }, errorText),
          h('button', { type: 'button', className: 'dw-button dw-button--quiet dw-button--small', onClick: function () { setLocalError(''); if (typeof props.onDismissError === 'function') props.onDismissError() } }, t('dismiss'))
        )
      }

      function reviewerSummary(reviewer) {
        const kind = reviewer && reviewer.kind === 'remote' ? 'remote' : 'local'
        const args = reviewer && Array.isArray(reviewer.args) && reviewer.args.length > 0 ? ' ' + reviewer.args.join(' ') : ''
        if (kind === 'remote') {
          const user = reviewer && reviewer.user ? reviewer.user + '@' : ''
          const port = reviewer && reviewer.port ? ':' + String(reviewer.port) : ''
          return 'ssh ' + user + (reviewer && reviewer.host ? String(reviewer.host) : '') + port + ' ' + (reviewer && reviewer.command ? String(reviewer.command) : '') + args
        }
        return (reviewer && reviewer.command ? String(reviewer.command) : '') + args
      }

      let content
      if (editingId !== null) {
        content = h('form', { className: 'dw-sheet-form', onSubmit: handleSubmit, noValidate: true },
          h('div', { className: 'dw-sheet-head' },
            h('h2', { id: titleId, className: 'dw-sheet-title' }, editingExisting ? t('reviewers.edit') : t('reviewers.add'))
          ),
          h('div', { className: 'dw-sheet-body' },
            alertNode(),
            field('dsh-work-reviewer-id', t('reviewers.idLabel'),
              h('input', { id: 'dsh-work-reviewer-id', className: 'dw-input dw-mono', type: 'text', value: idValue, disabled: busy || editingExisting, onChange: function (event) { setIdValue(event.target.value) } }),
              t('reviewers.idHint')
            ),
            field('dsh-work-reviewer-name', t('reviewers.nameLabel'),
              h('input', { id: 'dsh-work-reviewer-name', className: 'dw-input', type: 'text', value: nameValue, disabled: busy, onChange: function (event) { setNameValue(event.target.value) } })
            ),
            field('dsh-work-reviewer-kind', t('reviewers.kindLabel'),
              h('select', { id: 'dsh-work-reviewer-kind', className: 'dw-select', value: kindValue, disabled: busy, onChange: function (event) { setKindValue(event.target.value) } },
                h('option', { value: 'local' }, t('review.kind.local')),
                h('option', { value: 'remote' }, t('review.kind.remote'))
              )
            ),
            field('dsh-work-reviewer-command', t('reviewers.commandLabel'),
              h('input', { id: 'dsh-work-reviewer-command', className: 'dw-input dw-mono', type: 'text', value: commandValue, disabled: busy, onChange: function (event) { setCommandValue(event.target.value) } }),
              t('reviewers.commandHint')
            ),
            field('dsh-work-reviewer-args', t('reviewers.argsLabel'),
              h('textarea', { id: 'dsh-work-reviewer-args', className: 'dw-textarea dw-mono', rows: 3, value: argsValue, disabled: busy, onChange: function (event) { setArgsValue(event.target.value) } })
            ),
            field('dsh-work-reviewer-cwd', t('reviewers.cwdLabel'),
              h('input', { id: 'dsh-work-reviewer-cwd', className: 'dw-input dw-mono', type: 'text', value: cwdValue, disabled: busy, onChange: function (event) { setCwdValue(event.target.value) } })
            ),
            kindValue === 'remote' ? field('dsh-work-reviewer-host', t('reviewers.hostLabel'),
              h('input', { id: 'dsh-work-reviewer-host', className: 'dw-input dw-mono', type: 'text', value: hostValue, disabled: busy, onChange: function (event) { setHostValue(event.target.value) } })
            ) : null,
            kindValue === 'remote' ? h('div', { className: 'dw-form-grid' },
              field('dsh-work-reviewer-user', t('reviewers.userLabel'),
                h('input', { id: 'dsh-work-reviewer-user', className: 'dw-input dw-mono', type: 'text', value: userValue, disabled: busy, onChange: function (event) { setUserValue(event.target.value) } })
              ),
              field('dsh-work-reviewer-port', t('reviewers.portLabel'),
                h('input', { id: 'dsh-work-reviewer-port', className: 'dw-input', type: 'text', inputMode: 'numeric', value: portValue, disabled: busy, onChange: function (event) { setPortValue(event.target.value) } })
              )
            ) : null,
            field('dsh-work-reviewer-timeout', t('reviewers.timeoutLabel'),
              h('input', { id: 'dsh-work-reviewer-timeout', className: 'dw-input', type: 'text', inputMode: 'decimal', value: timeoutValue, disabled: busy, onChange: function (event) { setTimeoutValue(event.target.value) } })
            )
          ),
          h('div', { className: 'dw-sheet-foot' },
            h('button', { type: 'button', className: 'dw-button', disabled: busy, onClick: cancelEdit }, t('reviewers.cancel')),
            h('button', { type: 'submit', className: 'dw-button dw-button--primary', disabled: busy, 'aria-busy': props.busy === 'save-reviewer' ? 'true' : undefined }, busy ? t('reviewers.saving') : t('reviewers.save'))
          )
        )
      } else {
        const rows = reviewers.map(function (reviewer, index) {
          const reviewerId = reviewer && reviewer.id ? String(reviewer.id) : 'reviewer-' + index
          const kind = reviewer && reviewer.kind === 'remote' ? 'remote' : 'local'
          const confirming = deletingId === reviewerId
          return h('li', { key: reviewerId, className: 'dw-reviewer-row' },
            h('div', { className: 'dw-reviewer-main' },
              h('div', { className: 'dw-reviewer-title' },
                h('span', { className: 'dw-reviewer-name' }, String(reviewer && (reviewer.name || reviewer.id) ? (reviewer.name || reviewer.id) : '')),
                h('span', { className: 'dw-reviewer-kind' }, t('review.kind.' + kind)),
                h('span', { className: 'dw-reviewer-id dw-mono' }, reviewerId)
              ),
              h('div', { className: 'dw-reviewer-command dw-mono' }, reviewerSummary(reviewer))
            ),
            h('div', { className: 'dw-reviewer-actions' },
              confirming
                ? [
                    h('button', { key: 'confirm', type: 'button', className: 'dw-button dw-button--danger dw-button--small', disabled: busy, onClick: function () { handleDelete(reviewerId) } }, t('reviewers.confirmDelete')),
                    h('button', { key: 'keep', type: 'button', className: 'dw-button dw-button--quiet dw-button--small', disabled: busy, onClick: function () { setDeletingId('') } }, t('reviewers.keep')),
                  ]
                : [
                    h('button', { key: 'edit', type: 'button', className: 'dw-button dw-button--small', disabled: busy, onClick: function () { startEdit(reviewer) } }, t('reviewers.edit')),
                    h('button', { key: 'delete', type: 'button', className: 'dw-button dw-button--quiet dw-button--small', disabled: busy, onClick: function () { setDeletingId(reviewerId) } }, t('reviewers.delete')),
                  ]
            )
          )
        })
        content = h('div', { className: 'dw-sheet-form' },
          h('div', { className: 'dw-sheet-head' },
            h('h2', { id: titleId, className: 'dw-sheet-title' }, t('reviewers.title'))
          ),
          h('div', { className: 'dw-sheet-body' },
            alertNode(),
            h('p', { className: 'dw-hint' }, t('reviewers.hint')),
            reviewers.length === 0
              ? h('p', { className: 'dw-muted' }, t('reviewers.empty'))
              : h('ul', { className: 'dw-reviewer-list' }, ...rows)
          ),
          h('div', { className: 'dw-sheet-foot' },
            h('button', { type: 'button', className: 'dw-button dw-button--quiet', disabled: busy, onClick: closeIfAllowed }, t('reviewers.close')),
            h('button', { type: 'button', className: 'dw-button dw-button--primary', disabled: busy, onClick: function () { startEdit(null) } }, t('reviewers.add'))
          )
        )
      }

      return h('div', {
        className: 'dw-sheet-overlay',
        onClick: function (event) {
          if (event && event.target === event.currentTarget) closeIfAllowed()
        },
      },
        h('div', {
          className: 'dw-sheet dw-sheet--reviewers',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': titleId,
          onKeyDown: handleKeyDown,
          onClick: function (event) { if (event && typeof event.stopPropagation === 'function') event.stopPropagation() },
        }, content)
      )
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
      const ariaLabel = t('card.accessible')
        .replace('{title}', title)
        .replace('{status}', statusLabel)
        .replace('{priority}', t('priority.' + priority))
        + (hasAssignee ? ' · ' + t('card.assignee') + ': ' + assigneeText : '')
      return h('button', {
        type: 'button',
        className: 'dw-card' + (props.selected ? ' dw-card--selected' : ''),
        onClick: function () { if (typeof props.onSelect === 'function') props.onSelect(task.id) },
        'aria-pressed': props.selected ? 'true' : 'false',
        'aria-label': ariaLabel,
      },
        h('span', { className: 'dw-card-title' }, title),
        h('span', { className: 'dw-card-row' },
          h('span', { className: 'dw-priority dw-priority--' + priority }, t('priority.' + priority)),
          props.selected ? h('span', { className: 'dw-card-flag' }, t('card.selected')) : null
        ),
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
                    return h(TaskCard, { key: task.id, t: t, task: task, selected: task.id === props.selectedId, onSelect: props.onSelect })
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
      const [editTitle, setEditTitle] = React.useState('')
      const [editDescription, setEditDescription] = React.useState('')
      const [editPriority, setEditPriority] = React.useState('normal')
      const [editWorkspace, setEditWorkspace] = React.useState('')
      const [editBlockedBy, setEditBlockedBy] = React.useState('')
      const [inputError, setInputError] = React.useState('')
      const busy = props.busy || ''
      const busyAny = busy !== ''
      const taskStatus = task ? task.status : ''
      const activeRun = task && task.activeRunId ? runs.find(function (run) { return run && run.id === task.activeRunId }) : null
      const lastRun = runs.length ? runs[runs.length - 1] : null
      const focusRun = activeRun || lastRun
      const priority = task && PRIORITIES.indexOf(task.priority) !== -1 ? task.priority : 'normal'

      React.useEffect(function () {
        setOpenAction('')
        setMoreOpen(false)
        setInputError('')
      }, [taskId, taskStatus])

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
          h('h2', { className: 'dw-detail-title' }, task ? String(task.title || task.id) : t('detail.title')),
          task ? h('div', { className: 'dw-detail-idline' },
            h('span', { className: 'dw-mono' }, String(task.id)),
            h('span', null, t('detail.revision') + ' ' + String(typeof task.revision === 'number' ? task.revision : ''))
          ) : null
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

      const groups = actionGroupsForTask(task)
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

      function runCancel() {
        runDetail('cancel', function () { return cancelTask(task.id) }, t('action.cancelled'), 'cancel')
      }

      function runAgentReview() {
        runDetail('run-review', function () { return runReview(task.id) }, t('action.reviewStarted'), '')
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

      if (!hasActions) {
        actionChildren.push(h('p', { className: 'dw-muted' }, t('detail.noActions')))
      } else {
        const row = []
        const primary = groups.primary.length ? groups.primary[0] : null
        if (primary === 'run-new') row.push(actionButton('run-new', t('action.newSession'), runNew, 'dw-button--primary'))
        else if (primary === 'run-assigned') row.push(actionButton('run-assigned', t('action.assignedSession'), runAssigned, 'dw-button--primary'))
        else if (primary === 'accept') row.push(actionButton('accept', t('action.accept'), runAccept, 'dw-button--primary'))
        else if (primary === 'unblock') row.push(actionButton('unblock', t('action.unblock'), runUnblock, 'dw-button--primary'))
        if (groups.secondary.indexOf('run-session') !== -1) row.push(toggleAction('run-session', t('action.runExistingOpen'), 'dsh-work-run-session'))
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
            return null
          }).filter(Boolean)
          actionChildren.push(h('div', { id: 'dsh-work-more-list', className: 'dw-more-list', role: 'group', 'aria-label': t('actions.more') }, ...items))
        }
      }

      if (task.status === 'open' && normalizeAssigneeKind(task.assignee) === 'human') {
        actionChildren.push(h('p', { className: 'dw-hint' }, t('action.assignedHumanNote')))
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

      const actionsNode = h('section', { className: 'dw-detail-actions', 'aria-label': t('actions.heading') },
        h('h3', { className: 'dw-sr-only' }, t('actions.heading')),
        ...actionChildren
      )

      const bodyChildren = []
      if (props.error) {
        bodyChildren.push(h('div', { className: 'dw-alert', role: 'alert' },
          h('span', { className: 'dw-alert-text' }, props.error),
          h('button', { type: 'button', className: 'dw-button dw-button--small', onClick: props.onRetry }, t('retry'))
        ))
      }
      if (props.loading && !view) bodyChildren.push(h('p', { className: 'dw-muted' }, t('detail.loading')))

      const metaFacts = [
        renderFact(t('detail.workspace'), formatWorkspace(task.workspace, t)),
        renderFact(t('detail.created'), formatTimestamp(task.createdAt) || t('detail.none')),
        renderFact(t('detail.updated'), formatTimestamp(task.updatedAt) || t('detail.none')),
      ].filter(Boolean)
      bodyChildren.push(h('section', { className: 'dw-section' },
        h('h3', { className: 'dw-section-title' }, t('detail.description')),
        task.description ? h('p', { className: 'dw-description' }, String(task.description)) : h('p', { className: 'dw-muted' }, t('detail.noDescription')),
        renderFacts(metaFacts)
      ))

      if (focusRun || task.lastError) {
        const runChildren = []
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
            renderFact(t('detail.runId'), h('span', { className: 'dw-mono' }, String(focusRun.id || ''))),
            renderFact(t('detail.runActor'), formatActor(focusRun.actor, t)),
            renderFact(t('detail.started'), formatTimestamp(focusRun.startedAt)),
            renderFact(t('detail.leaseExpires'), focusRun.leaseExpiresAt ? formatTimestamp(focusRun.leaseExpiresAt) : ''),
            renderFact(t('detail.ended'), focusRun.endedAt ? formatTimestamp(focusRun.endedAt) : ''),
          ].filter(Boolean)
          if (runFacts.length) runChildren.push(h('div', { className: 'dw-facts' }, ...runFacts))
          if (focusRun.error) runChildren.push(h('p', { className: 'dw-error-note' }, String(focusRun.error)))
          if (focusRun.reason) runChildren.push(h('p', { className: 'dw-error-note' }, String(focusRun.reason)))
          if (focusRun.summary) runChildren.push(h('p', { className: 'dw-result-summary' }, String(focusRun.summary)))
        } else {
          runChildren.push(h('p', { className: 'dw-muted' }, t('detail.noRun')))
        }
        if (task.lastError && (!focusRun || (task.lastError !== focusRun.error && task.lastError !== focusRun.reason))) {
          runChildren.push(h('p', { className: 'dw-error-note' }, String(task.lastError)))
        }
        if (runs.length > 1) {
          runChildren.push(h('div', { className: 'dw-result-block' },
            h('p', { className: 'dw-result-label' }, t('detail.runs')),
            h('ol', { className: 'dw-run-list' }, runs.slice().reverse().map(function (run, index) {
              const runId = run && run.id ? String(run.id) : ''
              const metaParts = []
              if (run && run.sessionId) metaParts.push(t('card.session') + ': ' + String(run.sessionId))
              if (run && typeof run.startedAt === 'number') metaParts.push(formatTimestamp(run.startedAt))
              if (run && typeof run.endedAt === 'number') metaParts.push(t('detail.ended') + ': ' + formatTimestamp(run.endedAt))
              const note = run && (run.error || run.reason || run.summary)
              const status = run && run.status ? String(run.status) : ''
              return h('li', { key: runId || 'run-' + index, className: 'dw-run' + (task.activeRunId && run && run.id === task.activeRunId ? ' dw-run--active' : '') },
                h('div', { className: 'dw-run-head' },
                  h('span', { className: 'dw-run-id dw-mono' }, runId),
                  h('span', { className: 'dw-run-status dw-run-status--' + status }, runStatusLabel(status, t))
                ),
                metaParts.length ? h('div', { className: 'dw-run-meta' }, metaParts.join(' · ')) : null,
                note ? h('div', { className: 'dw-run-note' }, String(note)) : null
              )
            }))
          ))
        }
        bodyChildren.push(h('section', { className: 'dw-section' },
          h('h3', { className: 'dw-section-title' }, t('detail.run')),
          ...runChildren
        ))
      }

      const result = isObject(task.result) ? task.result : null
      if (result) {
        const resultChildren = []
        if (result.summary) resultChildren.push(h('p', { className: 'dw-result-summary' }, String(result.summary)))
        const resultFacts = [
          result.completedAt ? renderFact(t('detail.completed'), formatTimestamp(result.completedAt)) : null,
          result.acceptedAt ? renderFact(t('detail.acceptedAt'), formatTimestamp(result.acceptedAt)) : null,
          result.acceptedBy ? renderFact(t('detail.acceptedBy'), formatActor(result.acceptedBy, t)) : null,
        ].filter(Boolean)
        if (resultFacts.length) resultChildren.push(h('div', { className: 'dw-facts' }, ...resultFacts))
        if (result.rejectionReason) resultChildren.push(h('p', { className: 'dw-error-note' }, String(result.rejectionReason)))
        resultChildren.push(h('div', { className: 'dw-result-block' },
          h('p', { className: 'dw-result-label' }, t('detail.evidence')),
          Array.isArray(result.evidence) && result.evidence.length
            ? h('ul', { className: 'dw-list' }, result.evidence.map(function (item, index) { return h('li', { key: 'evidence-' + index, className: 'dw-result-item' }, String(item)) }))
            : h('p', { className: 'dw-muted' }, t('detail.noEvidence'))
        ))
        resultChildren.push(h('div', { className: 'dw-result-block' },
          h('p', { className: 'dw-result-label' }, t('detail.artifacts')),
          Array.isArray(result.artifacts) && result.artifacts.length
            ? h('ul', { className: 'dw-list' }, result.artifacts.map(function (artifact, index) { return h('li', { key: 'artifact-' + index, className: 'dw-result-item dw-mono' }, formatArtifact(artifact)) }))
            : h('p', { className: 'dw-muted' }, t('detail.noArtifacts'))
        ))
        bodyChildren.push(h('section', { className: 'dw-section' },
          h('h3', { className: 'dw-section-title' }, t('detail.result')),
          ...resultChildren
        ))
      }

      const reviews = Array.isArray(props.reviews) ? props.reviews : []
      const reviewAgents = Array.isArray(props.reviewAgents) ? props.reviewAgents : []
      if (reviewAgents.length > 0 || reviews.length > 0) {
        const anyReviewRunning = reviews.some(function (review) { return review && review.status === 'running' })
        const reviewChildren = []
        if (task.status === 'review' && reviewAgents.length > 0) {
          reviewChildren.push(h('div', { className: 'dw-review-toolbar' },
            h('p', { className: 'dw-hint' }, t('review.hint')),
            h('button', {
              type: 'button',
              className: 'dw-button dw-button--small',
              disabled: busyAny || anyReviewRunning,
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
            const meta = [t('review.trigger.' + trigger), review && review.startedAt ? formatTimestamp(review.startedAt) : ''].filter(Boolean).join(' · ')
            return h('li', { key: review && review.id ? String(review.id) : 'review-' + index, className: 'dw-review' },
              h('div', { className: 'dw-review-head' },
                h('span', { className: 'dw-review-name' }, String(review && (review.reviewerName || review.reviewerId) ? (review.reviewerName || review.reviewerId) : '')),
                h('span', { className: 'dw-review-kind' }, t('review.kind.' + kind)),
                h('span', { className: 'dw-run-status dw-run-status--' + status }, t('review.status.' + status)),
                verdict ? h('span', { className: 'dw-review-verdict' }, t('review.verdict.' + verdict)) : null
              ),
              meta ? h('div', { className: 'dw-review-meta' }, meta) : null,
              review && review.summary ? h('p', { className: 'dw-review-summary' }, String(review.summary)) : null,
              review && review.error ? h('p', { className: 'dw-error-note' }, String(review.error)) : null,
              review && review.output ? h('details', { className: 'dw-review-output' },
                h('summary', null, t('review.output')),
                h('pre', { className: 'dw-review-pre' }, String(review.output))
              ) : null
            )
          })))
        }
        bodyChildren.push(h('section', { className: 'dw-section' },
          h('h3', { className: 'dw-section-title' }, t('review.title')),
          ...reviewChildren
        ))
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
          const dataText = summarizeEventData(event)
          const eventType = event && typeof event.type === 'string' ? event.type : ''
          const seqText = event && event.seq !== undefined ? '#' + String(event.seq) : ''
          const actorText = event && event.actor ? formatActor(event.actor, t) : ''
          return h('li', { key: event && event.id ? String(event.id) : 'event-' + index, className: 'dw-event' },
            h('div', { className: 'dw-event-head' },
              h('span', { className: 'dw-event-type' }, eventType ? t('event.' + eventType) : ''),
              h('span', { className: 'dw-event-time' }, event ? formatTimestamp(event.at) : '')
            ),
            h('div', { className: 'dw-event-meta' }, [seqText, actorText].filter(Boolean).join(' · ')),
            dataText ? h('div', { className: 'dw-event-data' }, dataText) : null
          )
        })))
      }
      bodyChildren.push(h('details', { className: 'dw-section dw-activity' },
        h('summary', { className: 'dw-activity-summary', 'aria-label': t('detail.activitySummary').replace('{count}', String(events.length)) },
          h('span', { className: 'dw-activity-title' }, t('detail.activity')),
          h('span', { className: 'dw-activity-count' }, String(events.length))
        ),
        h('div', { className: 'dw-activity-body' }, ...activityChildren)
      ))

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
      const [sheetOpen, setSheetOpen] = React.useState(false)
      const [reviewersOpen, setReviewersOpen] = React.useState(false)
      const [selectedId, setSelectedId] = React.useState(null)
      const [detail, setDetail] = React.useState(null)
      const [detailLoading, setDetailLoading] = React.useState(false)
      const [detailError, setDetailError] = React.useState('')
      const [detailTick, setDetailTick] = React.useState(0)
      const [busy, setBusy] = React.useState('')
      const [actionError, setActionError] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const [formError, setFormError] = React.useState('')
      const [reviewersError, setReviewersError] = React.useState('')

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
          const target = escapeAction({ sheetOpen: sheetOpen, inspectorOpen: !!selectedId, busy: busy })
          if (!target) return
          if (typeof event.preventDefault === 'function') event.preventDefault()
          if (target === 'sheet') closeSheet()
          else handleCloseDetail()
        }
        document.addEventListener('keydown', onKeyDown)
        return function () { document.removeEventListener('keydown', onKeyDown) }
      }, [sheetOpen, selectedId, busy])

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

      function handleSaveReviewer(reviewer, originalId) {
        setReviewersError('')
        return performAction('save-reviewer', function () { return saveReviewer(reviewer, originalId) }).then(function (outcome) {
          if (!mountedRef.current) return outcome
          if (!outcome.ok) {
            if (!outcome.skipped) setReviewersError(outcome.error || tRef.current('error.unknown'))
            return outcome
          }
          setNotice(tRef.current('reviewers.saved'))
          return outcome
        })
      }

      function handleDeleteReviewer(reviewerId) {
        setReviewersError('')
        return performAction('delete-reviewer', function () { return deleteReviewer(reviewerId) }).then(function (outcome) {
          if (!mountedRef.current) return outcome
          if (!outcome.ok) {
            if (!outcome.skipped) setReviewersError(outcome.error || tRef.current('error.unknown'))
            return outcome
          }
          setNotice(tRef.current('reviewers.deleted'))
          return outcome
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
      const boardName = snapshot && snapshot.board && typeof snapshot.board.name === 'string' ? snapshot.board.name : ''
      const detailView = detail && detail.task && detail.task.id === selectedId ? detail : null
      const reviewAgents = snapshot && Array.isArray(snapshot.reviewAgents) ? snapshot.reviewAgents : []
      const snapshotReviews = snapshot && snapshot.reviews && Array.isArray(snapshot.reviews[selectedId]) ? snapshot.reviews[selectedId] : null
      const selectedReviews = snapshotReviews !== null
        ? snapshotReviews
        : (detailView && Array.isArray(detailView.reviews) ? detailView.reviews : [])
      const visibleTasks = tasksForFilter(tasks, filter)
      const visibleStatuses = statusesForFilter(filter)
      const filterEmpty = tasks.length > 0 && visibleTasks.length === 0
      const emptyFilterKey = filter === 'completed' ? 'completed' : 'active'

      return h('div', { className: 'dw-root' },
        h('div', { className: 'dw-page' },
          h('header', { className: 'dw-header' },
            h('div', { className: 'dw-header-main' },
              h('div', { className: 'dw-eyebrow' }, boardName || t('eyebrow')),
              h('h1', { className: 'dw-title' }, t('title')),
              h('p', { className: 'dw-subtitle' }, t('subtitle'))
            ),
            h('div', { className: 'dw-header-actions' },
              h('button', {
                type: 'button',
                className: 'dw-button',
                'aria-haspopup': 'dialog',
                onClick: function () { setReviewersError(''); setReviewersOpen(true) },
              }, t('reviewers.open')),
              h('button', {
                type: 'button',
                ref: newTaskButtonRef,
                className: 'dw-button dw-button--primary dw-button--new',
                'aria-haspopup': 'dialog',
                onClick: openSheet,
              }, t('form.heading'))
            )
          ),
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
                h(TaskBoard, { t: t, tasks: visibleTasks, statuses: visibleStatuses, selectedId: selectedId, onSelect: handleSelect })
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
                reviewAgents: reviewAgents,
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
          }) : null,
          reviewersOpen ? h(ReviewersSheet, {
            t: t,
            reviewers: reviewAgents,
            busy: busy,
            error: reviewersError,
            onSave: handleSaveReviewer,
            onDelete: handleDeleteReviewer,
            onClose: function () {
              if (busy) return
              setReviewersOpen(false)
              setReviewersError('')
            },
            onDismissError: function () { setReviewersError('') },
          }) : null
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
      buildRejectPayload: buildRejectPayload,
      rejectTask: rejectTask,
      acceptTask: acceptTask,
      unblockTask: unblockTask,
      cancelTask: cancelTask,
      runReview: runReview,
      buildSaveReviewerPayload: buildSaveReviewerPayload,
      saveReviewer: saveReviewer,
      deleteReviewer: deleteReviewer,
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
      ReviewersSheet: ReviewersSheet,
      WorkBoardIcon: WorkBoardIcon,
    }

    return module.exports
  },
})
