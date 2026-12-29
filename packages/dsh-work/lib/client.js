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
      open: ['run-new', 'run-session', 'assign', 'cancel'],
      in_progress: ['cancel'],
      review: ['accept', 'reject'],
      blocked: ['unblock', 'cancel'],
      done: [],
      cancelled: [],
    }

    const EN = {
      panel: 'Work board',
      eyebrow: 'DSH Work',
      title: 'Work board',
      subtitle: 'Coordinate tasks, sessions, leases, and human acceptance on one board.',
      loading: 'Reading the board…',
      empty: {
        title: 'No tasks yet',
        body: 'Create a task above, then run it in a new session or hand it to an existing session.',
      },
      error: {
        load: 'Could not read the board',
        unknown: 'Something went wrong.',
      },
      retry: 'Try again',
      dismiss: 'Dismiss',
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
      event: {
        'task.created': 'Created',
        'task.assigned': 'Assigned',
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
      },
      action: {
        newSession: 'Run in new session',
        sessionInputLabel: 'Existing session id (optional)',
        sessionInputPlaceholder: 'session-…',
        runInSession: 'Run in session',
        assignKindLabel: 'Assignee kind',
        assigneeIdLabel: 'Agent or session id',
        assigneeIdPlaceholder: 'agent or session id',
        assign: 'Assign',
        accept: 'Accept',
        reject: 'Reject',
        rejectReasonLabel: 'Rejection reason (optional)',
        rejectReasonPlaceholder: 'What needs to change?',
        unblock: 'Unblock',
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
        done: 'Action completed.',
      },
    }

    const ZH = {
      panel: '工作板',
      eyebrow: 'DSH Work',
      title: '工作板',
      subtitle: '在一块看板上协调任务、会话、租约与人工验收。',
      loading: '正在读取看板…',
      empty: {
        title: '还没有任务',
        body: '在上方创建一个任务，然后在新的会话中运行，或交给已有会话处理。',
      },
      error: {
        load: '无法读取看板',
        unknown: '出了点问题。',
      },
      retry: '重试',
      dismiss: '关闭',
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
      event: {
        'task.created': '已创建',
        'task.assigned': '已分配',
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
      },
      action: {
        newSession: '在新会话中运行',
        sessionInputLabel: '已有会话 ID（可选）',
        sessionInputPlaceholder: 'session-…',
        runInSession: '在会话中运行',
        assignKindLabel: '负责人类型',
        assigneeIdLabel: '智能体或会话 ID',
        assigneeIdPlaceholder: '智能体或会话 ID',
        assign: '分配',
        accept: '验收通过',
        reject: '驳回',
        rejectReasonLabel: '驳回原因（可选）',
        rejectReasonPlaceholder: '需要修改什么？',
        unblock: '解除阻塞',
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
      .dw-root { box-sizing: border-box; height: 100%; min-height: 0; overflow: auto; padding: 24px clamp(16px, 3.5vw, 40px) 64px; color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-base, transparent); }
      .dw-root *, .dw-root *::before, .dw-root *::after { box-sizing: border-box; }
      .dw-page { max-width: 1500px; margin: 0 auto; }
      .dw-header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px 28px; margin-bottom: 20px; }
      .dw-header-main { min-width: 0; }
      .dw-eyebrow { margin: 0 0 6px; color: var(--dsw-alias-brand-primary, #4b63d8); font-size: 11.5px; font-weight: 650; letter-spacing: .12em; text-transform: uppercase; }
      .dw-title { margin: 0; font-size: clamp(22px, 2.4vw, 28px); font-weight: 650; line-height: 1.2; letter-spacing: -.01em; }
      .dw-subtitle { margin: 8px 0 0; color: var(--dsw-alias-label-secondary, #68707c); font-size: 13.5px; line-height: 1.6; }
      .dw-stats { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .dw-stat { display: inline-flex; align-items: center; gap: 5px; padding: 5px 9px; color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.22)); border-radius: 999px; font-size: 11.5px; line-height: 1.4; white-space: nowrap; }
      .dw-stat--total { background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4b63d8) 9%, transparent); border-color: transparent; color: var(--dsw-alias-label-primary, #20242a); }
      .dw-stat-value { font-weight: 650; font-variant-numeric: tabular-nums; }
      .dw-lane-dot { display: inline-block; width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--dsw-alias-label-tertiary, #8a919c); }
      .dw-lane-dot--open { background: var(--dsw-alias-brand-primary, #4b63d8); }
      .dw-lane-dot--in_progress { background: var(--dsw-alias-state-warning-primary, #b7791f); }
      .dw-lane-dot--review { background: #7a58c9; }
      .dw-lane-dot--blocked { background: var(--dsw-alias-state-error-primary, #c83c3c); }
      .dw-lane-dot--done { background: var(--dsw-alias-state-success-primary, #29805d); }
      .dw-lane-dot--cancelled { background: var(--dsw-alias-label-tertiary, #8a919c); }
      .dw-alert { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin: 0 0 14px; padding: 10px 12px; color: var(--dsw-alias-state-error-primary, #c83c3c); background: var(--dsw-alias-state-error-secondary, rgba(200,60,60,.08)); border: 1px solid var(--dsw-alias-state-error-tertiary, rgba(200,60,60,.25)); border-radius: 10px; font-size: 13px; line-height: 1.55; }
      .dw-alert--banner { position: sticky; top: 0; z-index: 3; box-shadow: 0 4px 16px rgba(0,0,0,.08); }
      .dw-alert-text { min-width: 0; overflow-wrap: anywhere; }
      .dw-alert-actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 6px; }
      .dw-button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 7px 13px; color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l2, rgba(127,135,148,.3)); border-radius: 9px; font: inherit; font-size: 13px; line-height: 1.5; cursor: pointer; text-decoration: none; white-space: nowrap; }
      .dw-button:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,135,148,.1)); }
      .dw-button:disabled { opacity: .55; cursor: default; }
      .dw-button:disabled:hover { background: var(--dsw-alias-bg-layer-1, #fff); }
      .dw-button--primary { color: var(--dsw-alias-label-primary-inverted, #fff); background: var(--dsw-alias-button-primary-fill, #405bcf); border-color: transparent; }
      .dw-button--primary:hover { background: var(--dsw-alias-button-primary-hover, #3149b8); }
      .dw-button--primary:disabled:hover { background: var(--dsw-alias-button-primary-fill, #405bcf); }
      .dw-button--danger { color: var(--dsw-alias-state-error-primary, #c83c3c); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #c83c3c) 35%, transparent); background: transparent; }
      .dw-button--danger:hover { background: var(--dsw-alias-state-error-secondary, rgba(200,60,60,.08)); }
      .dw-button--danger:disabled:hover { background: transparent; }
      .dw-button--quiet { padding-inline: 7px; border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary, #68707c); }
      .dw-button--quiet:hover { color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-interactive-bg-hover, rgba(127,135,148,.1)); }
      .dw-button--small { padding: 4px 9px; font-size: 12px; border-radius: 7px; }
      .dw-icon-button { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 28px; height: 28px; padding: 0; color: var(--dsw-alias-label-tertiary, #8a919c); background: transparent; border: 0; border-radius: 8px; font: inherit; font-size: 18px; line-height: 1; cursor: pointer; }
      .dw-icon-button:hover { color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-interactive-bg-hover, rgba(127,135,148,.1)); }
      .dw-button:focus-visible, .dw-icon-button:focus-visible, .dw-input:focus-visible, .dw-select:focus-visible, .dw-textarea:focus-visible, .dw-card:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4b63d8); outline-offset: 2px; }
      .dw-form { margin-bottom: 18px; padding: 16px 18px 18px; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l2, rgba(127,135,148,.3)); border-radius: 14px; }
      .dw-form-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
      .dw-form-title { margin: 0; font-size: 14px; font-weight: 620; line-height: 1.4; }
      .dw-form-grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(120px, 1fr) minmax(150px, 1fr); gap: 10px 12px; margin-bottom: 10px; }
      .dw-form > .dw-field { margin-bottom: 10px; }
      .dw-field { display: flex; flex-direction: column; min-width: 0; gap: 5px; }
      .dw-label { color: var(--dsw-alias-label-secondary, #68707c); font-size: 12px; line-height: 1.4; }
      .dw-input, .dw-select, .dw-textarea { width: 100%; padding: 8px 10px; color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-base, transparent); border: 1px solid var(--dsw-alias-border-l2, rgba(127,135,148,.32)); border-radius: 8px; font: inherit; font-size: 13.5px; line-height: 1.5; }
      .dw-textarea { min-height: 68px; resize: vertical; }
      .dw-select { appearance: auto; }
      .dw-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; overflow-wrap: anywhere; }
      .dw-form-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-start; gap: 8px; }
      .dw-loading { padding: 36px 0; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 13.5px; text-align: center; }
      .dw-error-panel { padding: 24px; text-align: center; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-state-error-tertiary, rgba(200,60,60,.25)); border-radius: 14px; }
      .dw-error-title { margin: 0; font-size: 16px; font-weight: 620; }
      .dw-error-text { margin: 8px auto 16px; max-width: 560px; color: var(--dsw-alias-label-secondary, #68707c); font-size: 13px; line-height: 1.6; overflow-wrap: anywhere; }
      .dw-error-panel .dw-form-actions { justify-content: center; }
      .dw-empty { margin-bottom: 14px; padding: 22px 24px; text-align: center; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px dashed var(--dsw-alias-border-l2, rgba(127,135,148,.32)); border-radius: 14px; }
      .dw-empty-title { margin: 0; font-size: 15px; font-weight: 620; }
      .dw-empty-body { max-width: 560px; margin: 7px auto 0; color: var(--dsw-alias-label-secondary, #68707c); font-size: 13px; line-height: 1.6; }
      .dw-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
      .dw-body--detail { grid-template-columns: minmax(0, 1fr) minmax(320px, 420px); }
      .dw-lanes { display: grid; grid-template-columns: repeat(auto-fill, minmax(224px, 1fr)); gap: 12px; align-items: start; }
      .dw-lane { min-width: 0; padding: 10px; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.2)); border-radius: 13px; }
      .dw-lane-head { display: flex; align-items: center; gap: 7px; padding: 2px 2px 9px; }
      .dw-lane-title { margin: 0; font-size: 12.5px; font-weight: 620; line-height: 1.4; }
      .dw-lane-count { margin-left: auto; min-width: 20px; padding: 1px 6px; color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); border-radius: 999px; font-size: 11px; line-height: 1.5; text-align: center; font-variant-numeric: tabular-nums; }
      .dw-lane-cards { display: flex; flex-direction: column; gap: 8px; }
      .dw-lane-empty { margin: 0; padding: 12px 8px; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 12px; line-height: 1.5; text-align: center; }
      .dw-card { display: flex; flex-direction: column; align-items: stretch; gap: 6px; width: 100%; padding: 10px 11px; color: var(--dsw-alias-label-primary, #20242a); background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.22)); border-radius: 10px; font: inherit; text-align: left; cursor: pointer; }
      .dw-card:hover { border-color: var(--dsw-alias-border-l2, rgba(127,135,148,.36)); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.04)); }
      .dw-card--selected { border-color: var(--dsw-alias-brand-primary, #4b63d8); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary, #4b63d8) 18%, transparent); }
      .dw-card-title { font-size: 13px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
      .dw-card-row { display: flex; align-items: center; gap: 6px; }
      .dw-card-meta { display: flex; flex-direction: column; gap: 2px; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 11px; line-height: 1.45; }
      .dw-card-meta-item { overflow-wrap: anywhere; }
      .dw-priority { display: inline-flex; align-items: center; align-self: flex-start; padding: 1px 7px; border: 1px solid transparent; border-radius: 999px; font-size: 10.5px; font-weight: 600; line-height: 1.6; white-space: nowrap; }
      .dw-priority--low { color: var(--dsw-alias-label-tertiary, #8a919c); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.12)); }
      .dw-priority--normal { color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.12)); border-color: var(--dsw-alias-border-l1, rgba(127,135,148,.18)); }
      .dw-priority--high { color: var(--dsw-alias-state-warning-primary, #a15c00); background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #a15c00) 12%, transparent); }
      .dw-priority--urgent { color: var(--dsw-alias-state-error-primary, #c83c3c); background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #c83c3c) 12%, transparent); }
      .dw-detail { position: sticky; top: 12px; max-height: calc(100vh - 48px); overflow: auto; min-width: 0; padding: 16px 18px 20px; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l2, rgba(127,135,148,.3)); border-radius: 14px; }
      .dw-detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
      .dw-detail-head-main { min-width: 0; }
      .dw-detail-title { margin: 0; font-size: 17px; font-weight: 620; line-height: 1.4; overflow-wrap: anywhere; }
      .dw-detail-badges { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 9px; }
      .dw-status { display: inline-flex; align-items: center; padding: 2px 9px; color: var(--dsw-alias-label-secondary, #68707c); background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.1)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.2)); border-radius: 999px; font-size: 11.5px; font-weight: 600; line-height: 1.5; white-space: nowrap; }
      .dw-section { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); }
      .dw-section-title { margin: 0 0 8px; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 11px; font-weight: 650; letter-spacing: .07em; text-transform: uppercase; line-height: 1.4; }
      .dw-muted { margin: 0; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 12.5px; line-height: 1.55; }
      .dw-hint { margin: 0 0 6px; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 11px; line-height: 1.5; }
      .dw-facts { display: flex; flex-direction: column; gap: 5px; margin-top: 12px; }
      .dw-fact { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; font-size: 12px; line-height: 1.5; }
      .dw-fact-label { flex: none; min-width: 78px; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 11.5px; }
      .dw-fact-value { min-width: 0; overflow-wrap: anywhere; color: var(--dsw-alias-label-primary, #20242a); }
      .dw-description { margin: 0; color: var(--dsw-alias-label-primary, #20242a); font-size: 13px; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-error-note { margin: 8px 0 0; padding: 8px 10px; color: var(--dsw-alias-state-error-primary, #c83c3c); background: var(--dsw-alias-state-error-secondary, rgba(200,60,60,.08)); border-radius: 8px; font-size: 12.5px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-session-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .dw-session-id { flex: 1 1 140px; min-width: 0; padding: 5px 8px; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.08)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); border-radius: 7px; overflow-wrap: anywhere; }
      .dw-action-group { margin-top: 0; padding-top: 0; border-top: 0; }
      .dw-action-group + .dw-action-group { margin-top: 10px; padding-top: 10px; border-top: 1px dashed var(--dsw-alias-border-l1, rgba(127,135,148,.18)); }
      .dw-action-group .dw-field + .dw-field { margin-top: 8px; }
      .dw-action-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 9px; }
      .dw-action-group > .dw-action-row:first-child { margin-top: 0; }
      .dw-inline-error { margin: 0 0 8px; color: var(--dsw-alias-state-error-primary, #c83c3c); font-size: 12px; line-height: 1.5; }
      .dw-notice { margin: 0 0 8px; color: var(--dsw-alias-state-success-primary, #29805d); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
      .dw-run-list, .dw-event-list, .dw-list { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; list-style: none; }
      .dw-run { padding: 8px 9px; background: var(--dsw-alias-bg-layer-2, rgba(127,135,148,.06)); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.16)); border-radius: 9px; }
      .dw-run--active { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #4b63d8) 45%, transparent); }
      .dw-run-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; }
      .dw-run-id { color: var(--dsw-alias-label-primary, #20242a); overflow-wrap: anywhere; }
      .dw-run-status { display: inline-flex; align-items: center; padding: 1px 7px; border-radius: 999px; background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.18)); color: var(--dsw-alias-label-secondary, #68707c); font-size: 10.5px; font-weight: 600; line-height: 1.55; white-space: nowrap; }
      .dw-run-status--running { color: var(--dsw-alias-state-warning-primary, #a15c00); }
      .dw-run-status--completed { color: var(--dsw-alias-state-success-primary, #29805d); }
      .dw-run-status--failed { color: var(--dsw-alias-state-error-primary, #c83c3c); }
      .dw-run-status--blocked, .dw-run-status--expired { color: var(--dsw-alias-state-warning-primary, #a15c00); }
      .dw-run-meta { margin-top: 4px; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; }
      .dw-run-note { margin-top: 4px; color: var(--dsw-alias-label-secondary, #68707c); font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-result-summary { margin: 0; color: var(--dsw-alias-label-primary, #20242a); font-size: 13px; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-result-block { margin-top: 10px; }
      .dw-result-label { margin: 0 0 4px; color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 11.5px; font-weight: 600; line-height: 1.4; }
      .dw-result-item { color: var(--dsw-alias-label-secondary, #68707c); font-size: 12.5px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dw-event { padding: 6px 0; border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,135,148,.12)); }
      .dw-event:first-child { border-top: 0; padding-top: 0; }
      .dw-event-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 8px; }
      .dw-event-type { color: var(--dsw-alias-label-secondary, #68707c); font-size: 11.5px; font-weight: 600; line-height: 1.45; }
      .dw-event-time { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 10.5px; line-height: 1.45; }
      .dw-event-meta { color: var(--dsw-alias-label-tertiary, #8a919c); font-size: 10.5px; line-height: 1.45; overflow-wrap: anywhere; }
      .dw-event-data { margin-top: 2px; color: var(--dsw-alias-label-secondary, #68707c); font-size: 11.5px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
      @media (max-width: 1100px) {
        .dw-body--detail { grid-template-columns: minmax(0, 1fr); }
        .dw-detail { position: static; max-height: none; }
      }
      @media (max-width: 720px) {
        .dw-form-grid { grid-template-columns: minmax(0, 1fr); }
        .dw-header { align-items: flex-start; }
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
      return data.view || null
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

      return h('form', { className: 'dw-form', onSubmit: handleSubmit, noValidate: true },
        h('div', { className: 'dw-form-head' },
          h('h2', { className: 'dw-form-title' }, t('form.heading'))
        ),
        errorText ? h('div', { className: 'dw-alert', role: 'alert' },
          h('span', { className: 'dw-alert-text' }, errorText),
          h('button', { type: 'button', className: 'dw-button dw-button--quiet dw-button--small', onClick: dismissError }, t('dismiss'))
        ) : null,
        h('div', { className: 'dw-form-grid' },
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-task-title' }, t('form.titleLabel')),
            h('input', { id: 'dsh-work-task-title', className: 'dw-input', type: 'text', value: title, placeholder: t('form.titlePlaceholder'), required: true, maxLength: 200, disabled: submitting, onChange: function (event) { setTitle(event.target.value) } })
          ),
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
        ),
        h('div', { className: 'dw-field' },
          h('label', { className: 'dw-label', htmlFor: 'dsh-work-task-description' }, t('form.descriptionLabel')),
          h('textarea', { id: 'dsh-work-task-description', className: 'dw-textarea', rows: 3, value: description, placeholder: t('form.descriptionPlaceholder'), disabled: submitting, onChange: function (event) { setDescription(event.target.value) } })
        ),
        h('div', { className: 'dw-form-actions' },
          h('button', { type: 'submit', className: 'dw-button dw-button--primary', disabled: submitting, 'aria-busy': submitting ? 'true' : undefined }, submitting ? t('form.creating') : t('form.create'))
        )
      )
    }

    function TaskCard(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const task = props.task
      const priority = PRIORITIES.indexOf(task.priority) !== -1 ? task.priority : 'normal'
      return h('button', {
        type: 'button',
        className: 'dw-card' + (props.selected ? ' dw-card--selected' : ''),
        onClick: function () { if (typeof props.onSelect === 'function') props.onSelect(task.id) },
        'aria-pressed': props.selected ? 'true' : 'false',
      },
        h('span', { className: 'dw-card-title' }, String(task.title || task.id || '')),
        h('span', { className: 'dw-card-row' },
          h('span', { className: 'dw-priority dw-priority--' + priority }, t('priority.' + priority))
        ),
        h('span', { className: 'dw-card-meta' },
          h('span', { className: 'dw-card-meta-item' }, t('card.assignee') + ': ' + formatAssignee(task.assignee, t)),
          h('span', { className: 'dw-card-meta-item' }, t('card.attempts') + ': ' + String(typeof task.attempts === 'number' ? task.attempts : 0)),
          task.sessionId ? h('span', { className: 'dw-card-meta-item dw-mono' }, t('card.session') + ': ' + String(task.sessionId)) : null
        )
      )
    }

    function TaskBoard(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const tasks = Array.isArray(props.tasks) ? props.tasks : []
      return h('div', { className: 'dw-lanes' },
        STATUSES.map(function (status) {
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
      const [sessionInput, setSessionInput] = React.useState('')
      const [assignKind, setAssignKind] = React.useState('agent')
      const [assigneeInput, setAssigneeInput] = React.useState('')
      const [rejectReason, setRejectReason] = React.useState('')
      const [inputError, setInputError] = React.useState('')
      const busy = props.busy || ''
      const busyAny = busy !== ''

      function runDetail(key, runFactory, message) {
        setInputError('')
        if (typeof props.onAction === 'function') props.onAction(key, runFactory, message)
      }

      function handleCopySession() {
        if (!task || !task.sessionId) return
        copyText(String(task.sessionId)).then(function () { setCopyState('copied') }).catch(function () { setCopyState('failed') })
      }

      const header = h('div', { className: 'dw-detail-head' },
        h('div', { className: 'dw-detail-head-main' },
          h('div', { className: 'dw-eyebrow' }, t('detail.title')),
          h('h2', { className: 'dw-detail-title' }, task ? String(task.title || task.id) : t('detail.title'))
        ),
        h('button', { type: 'button', className: 'dw-icon-button', onClick: props.onClose, 'aria-label': t('detail.close'), title: t('detail.close') }, '×')
      )

      if (!task) {
        return h('aside', { className: 'dw-detail', 'aria-label': t('detail.title') },
          header,
          props.error ? h('div', { className: 'dw-alert', role: 'alert' },
            h('span', { className: 'dw-alert-text' }, props.error),
            h('button', { type: 'button', className: 'dw-button dw-button--small', onClick: props.onRetry }, t('retry'))
          ) : null,
          props.loading ? h('p', { className: 'dw-muted' }, t('detail.loading')) : null,
          !props.loading && !props.error ? h('p', { className: 'dw-muted' }, t('detail.error')) : null
        )
      }

      const priority = PRIORITIES.indexOf(task.priority) !== -1 ? task.priority : 'normal'
      const caps = capabilities(task.status)
      const hasActions = !!(caps.runNew || caps.runSession || caps.assign || caps.cancel || caps.accept || caps.reject || caps.unblock)
      const activeRun = task.activeRunId ? runs.find(function (run) { return run && run.id === task.activeRunId }) : null
      const lastRun = runs.length ? runs[runs.length - 1] : null
      const focusRun = activeRun || lastRun

      function runNew() {
        runDetail('run-new', function () { return startTask(task.id) }, function (result) {
          const sid = result && result.sessionId ? String(result.sessionId) : (task.sessionId ? String(task.sessionId) : '')
          return sid ? t('action.started').replace('{sessionId}', sid) : t('action.done')
        })
      }

      function runExisting() {
        const sid = sessionInput.trim()
        if (!sid) { setInputError(t('action.needSession')); return }
        runDetail('run-session', function () { return startTask(task.id, { sessionId: sid }) }, function (result) {
          const out = result && result.sessionId ? String(result.sessionId) : sid
          return t('action.started').replace('{sessionId}', out)
        })
      }

      function runAssign() {
        const id = assigneeInput.trim()
        if (assignKind !== 'unassigned' && !id) { setInputError(t('action.needAssignee')); return }
        const assignee = assignKind === 'unassigned' ? { kind: 'unassigned' } : { kind: assignKind, id: id }
        runDetail('assign', function () { return assignTask(task.id, assignee) }, t('action.assigned'))
      }

      function runAccept() {
        runDetail('accept', function () { return acceptTask(task.id) }, t('action.accepted'))
      }

      function runReject() {
        runDetail('reject', function () { return rejectTask(task.id, rejectReason) }, t('action.rejected'))
      }

      function runUnblock() {
        runDetail('unblock', function () { return unblockTask(task.id) }, t('action.unblocked'))
      }

      function runCancel() {
        runDetail('cancel', function () { return cancelTask(task.id) }, t('action.cancelled'))
      }

      function renderRunGroup() {
        return h('div', { className: 'dw-action-group' },
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-session-input' }, t('action.sessionInputLabel')),
            h('input', { id: 'dsh-work-session-input', className: 'dw-input dw-mono', type: 'text', value: sessionInput, placeholder: t('action.sessionInputPlaceholder'), disabled: busyAny, onChange: function (event) { setSessionInput(event.target.value) } })
          ),
          h('div', { className: 'dw-action-row' },
            h('button', { type: 'button', className: 'dw-button dw-button--primary', disabled: busyAny, 'aria-busy': busy === 'run-new' ? 'true' : undefined, onClick: runNew }, busy === 'run-new' ? t('action.working') : t('action.newSession')),
            h('button', { type: 'button', className: 'dw-button', disabled: busyAny, 'aria-busy': busy === 'run-session' ? 'true' : undefined, onClick: runExisting }, busy === 'run-session' ? t('action.working') : t('action.runInSession'))
          )
        )
      }

      function renderAssignGroup() {
        return h('div', { className: 'dw-action-group' },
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
            h('input', { id: 'dsh-work-assignee-input', className: 'dw-input dw-mono', type: 'text', value: assigneeInput, placeholder: t('action.assigneeIdPlaceholder'), disabled: busyAny || assignKind === 'unassigned', onChange: function (event) { setAssigneeInput(event.target.value) } })
          ),
          h('div', { className: 'dw-action-row' },
            h('button', { type: 'button', className: 'dw-button', disabled: busyAny, 'aria-busy': busy === 'assign' ? 'true' : undefined, onClick: runAssign }, busy === 'assign' ? t('action.working') : t('action.assign'))
          )
        )
      }

      function renderReviewGroup() {
        return h('div', { className: 'dw-action-group' },
          h('div', { className: 'dw-field' },
            h('label', { className: 'dw-label', htmlFor: 'dsh-work-reject-reason' }, t('action.rejectReasonLabel')),
            h('textarea', { id: 'dsh-work-reject-reason', className: 'dw-textarea', rows: 2, value: rejectReason, placeholder: t('action.rejectReasonPlaceholder'), disabled: busyAny, onChange: function (event) { setRejectReason(event.target.value) } })
          ),
          h('div', { className: 'dw-action-row' },
            h('button', { type: 'button', className: 'dw-button dw-button--primary', disabled: busyAny, 'aria-busy': busy === 'accept' ? 'true' : undefined, onClick: runAccept }, busy === 'accept' ? t('action.working') : t('action.accept')),
            h('button', { type: 'button', className: 'dw-button dw-button--danger', disabled: busyAny, 'aria-busy': busy === 'reject' ? 'true' : undefined, onClick: runReject }, busy === 'reject' ? t('action.working') : t('action.reject'))
          )
        )
      }

      function renderUnblockButton() {
        return h('button', { type: 'button', className: 'dw-button dw-button--primary', disabled: busyAny, 'aria-busy': busy === 'unblock' ? 'true' : undefined, onClick: runUnblock }, busy === 'unblock' ? t('action.working') : t('action.unblock'))
      }

      function renderCancelButton() {
        return h('button', { type: 'button', className: 'dw-button dw-button--danger', disabled: busyAny, 'aria-busy': busy === 'cancel' ? 'true' : undefined, onClick: runCancel }, busy === 'cancel' ? t('action.working') : t('action.cancel'))
      }

      const children = [header]
      if (props.error) {
        children.push(h('div', { className: 'dw-alert', role: 'alert' },
          h('span', { className: 'dw-alert-text' }, props.error),
          h('button', { type: 'button', className: 'dw-button dw-button--small', onClick: props.onRetry }, t('retry'))
        ))
      }
      if (props.loading && !view) children.push(h('p', { className: 'dw-muted' }, t('detail.loading')))
      children.push(h('div', { className: 'dw-detail-badges' },
        h('span', { className: 'dw-status' }, t('status.' + task.status)),
        h('span', { className: 'dw-priority dw-priority--' + priority }, t('priority.' + priority))
      ))
      const metaFacts = [
        renderFact(t('detail.id'), h('span', { className: 'dw-mono' }, String(task.id))),
        renderFact(t('detail.revision'), String(typeof task.revision === 'number' ? task.revision : '')),
        renderFact(t('detail.workspace'), formatWorkspace(task.workspace, t)),
        renderFact(t('detail.created'), formatTimestamp(task.createdAt) || t('detail.none')),
        renderFact(t('detail.updated'), formatTimestamp(task.updatedAt) || t('detail.none')),
      ].filter(Boolean)
      if (task.lastError) metaFacts.push(renderFact(t('detail.lastError'), String(task.lastError)))
      children.push(h('div', { className: 'dw-facts' }, ...metaFacts))
      children.push(h('section', { className: 'dw-section' },
        h('h3', { className: 'dw-section-title' }, t('detail.description')),
        task.description ? h('p', { className: 'dw-description' }, String(task.description)) : h('p', { className: 'dw-muted' }, t('detail.noDescription'))
      ))
      children.push(h('section', { className: 'dw-section' },
        h('h3', { className: 'dw-section-title' }, t('detail.session')),
        task.sessionId
          ? h('div', { className: 'dw-session-row' },
              h('code', { className: 'dw-session-id dw-mono' }, String(task.sessionId)),
              h('button', { type: 'button', className: 'dw-button dw-button--small', onClick: handleCopySession }, copyState === 'copied' ? t('detail.copied') : copyState === 'failed' ? t('detail.copyFailed') : t('detail.copy'))
            )
          : h('p', { className: 'dw-muted' }, t('detail.noSession'))
      ))

      const actionChildren = []
      if (props.actionError) {
        actionChildren.push(h('div', { className: 'dw-alert', role: 'alert' },
          h('span', { className: 'dw-alert-text' }, props.actionError),
          h('button', { type: 'button', className: 'dw-button dw-button--quiet dw-button--small', onClick: props.onDismissActionError }, t('dismiss'))
        ))
      }
      if (inputError) actionChildren.push(h('p', { className: 'dw-inline-error', role: 'alert' }, inputError))
      if (props.notice) actionChildren.push(h('p', { className: 'dw-notice', role: 'status' }, props.notice))
      if (!hasActions) {
        actionChildren.push(h('p', { className: 'dw-muted' }, t('detail.noActions')))
      } else {
        const groups = []
        if (caps.runNew || caps.runSession) groups.push(renderRunGroup())
        if (caps.assign) groups.push(renderAssignGroup())
        if (caps.accept || caps.reject) groups.push(renderReviewGroup())
        if (caps.unblock && caps.cancel) {
          groups.push(h('div', { className: 'dw-action-group' },
            h('div', { className: 'dw-action-row' }, renderUnblockButton(), renderCancelButton())
          ))
        } else {
          if (caps.unblock) groups.push(h('div', { className: 'dw-action-group' }, h('div', { className: 'dw-action-row' }, renderUnblockButton())))
          if (caps.cancel) groups.push(h('div', { className: 'dw-action-group' }, h('div', { className: 'dw-action-row' }, renderCancelButton())))
        }
        actionChildren.push(h('div', { className: 'dw-actions-body', 'aria-busy': busyAny ? 'true' : undefined }, ...groups))
      }
      children.push(h('section', { className: 'dw-section dw-actions' },
        h('h3', { className: 'dw-section-title' }, t('actions.heading')),
        ...actionChildren
      ))

      const result = isObject(task.result) ? task.result : null
      const resultChildren = []
      if (!result) {
        resultChildren.push(h('p', { className: 'dw-muted' }, t('detail.noResult')))
      } else {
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
      }
      children.push(h('section', { className: 'dw-section' },
        h('h3', { className: 'dw-section-title' }, t('detail.result')),
        ...resultChildren
      ))

      const focusFacts = focusRun ? [
        renderFact(t('detail.runId'), h('span', { className: 'dw-mono' }, String(focusRun.id))),
        renderFact(t('detail.session'), focusRun.sessionId ? h('span', { className: 'dw-mono' }, String(focusRun.sessionId)) : ''),
        renderFact(t('detail.runActor'), formatActor(focusRun.actor, t)),
        renderFact(t('detail.started'), formatTimestamp(focusRun.startedAt)),
        focusRun.leaseExpiresAt ? renderFact(t('detail.leaseExpires'), formatTimestamp(focusRun.leaseExpiresAt)) : null,
        focusRun.endedAt ? renderFact(t('detail.ended'), formatTimestamp(focusRun.endedAt)) : null,
      ].filter(Boolean) : []
      const runChildren = []
      if (props.loading && !view) {
        runChildren.push(h('p', { className: 'dw-muted' }, t('detail.loading')))
      } else if (!focusRun) {
        runChildren.push(h('p', { className: 'dw-muted' }, t('detail.noRun')))
      } else {
        runChildren.push(h('div', { className: 'dw-detail-badges' },
          h('span', { className: 'dw-status' }, activeRun ? t('detail.activeRun') : t('detail.lastRun')),
          h('span', { className: 'dw-run-status dw-run-status--' + (RUN_STATUSES.indexOf(focusRun.status) !== -1 ? focusRun.status : '') }, RUN_STATUSES.indexOf(focusRun.status) !== -1 ? t('run.status.' + focusRun.status) : String(focusRun.status || ''))
        ))
        if (focusFacts.length) runChildren.push(h('div', { className: 'dw-facts' }, ...focusFacts))
        if (focusRun.error) runChildren.push(h('p', { className: 'dw-error-note' }, String(focusRun.error)))
        if (focusRun.reason) runChildren.push(h('p', { className: 'dw-error-note' }, String(focusRun.reason)))
        if (focusRun.summary) runChildren.push(h('p', { className: 'dw-result-summary' }, String(focusRun.summary)))
      }
      children.push(h('section', { className: 'dw-section' },
        h('h3', { className: 'dw-section-title' }, t('detail.run')),
        ...runChildren
      ))

      if (runs.length > 0) {
        children.push(h('section', { className: 'dw-section' },
          h('h3', { className: 'dw-section-title' }, t('detail.runs')),
          h('ol', { className: 'dw-run-list' }, runs.slice().reverse().map(function (run, index) {
            const runId = run && run.id ? String(run.id) : ''
            const metaParts = []
            if (run && run.sessionId) metaParts.push(t('card.session') + ': ' + String(run.sessionId))
            if (run && typeof run.startedAt === 'number') metaParts.push(formatTimestamp(run.startedAt))
            if (run && typeof run.endedAt === 'number') metaParts.push(t('detail.ended') + ': ' + formatTimestamp(run.endedAt))
            const note = run && (run.error || run.reason || run.summary)
            const runStatus = run && run.status ? String(run.status) : ''
            return h('li', { key: runId || 'run-' + index, className: 'dw-run' + (task.activeRunId && run && run.id === task.activeRunId ? ' dw-run--active' : '') },
              h('div', { className: 'dw-run-head' },
                h('span', { className: 'dw-run-id dw-mono' }, runId),
                h('span', { className: 'dw-run-status dw-run-status--' + runStatus }, RUN_STATUSES.indexOf(runStatus) !== -1 ? t('run.status.' + runStatus) : runStatus)
              ),
              metaParts.length ? h('div', { className: 'dw-run-meta' }, metaParts.join(' · ')) : null,
              note ? h('div', { className: 'dw-run-note' }, String(note)) : null
            )
          }))
        ))
      }

      const eventChildren = []
      if (events.length === 0) {
        eventChildren.push(h('p', { className: 'dw-muted' }, t('detail.noEvents')))
      } else {
        if (events.length > MAX_EVENTS) {
          eventChildren.push(h('p', { className: 'dw-hint' }, t('detail.eventsMore').replace('{shown}', String(MAX_EVENTS)).replace('{total}', String(events.length))))
        }
        const shownEvents = events.slice(Math.max(0, events.length - MAX_EVENTS)).reverse()
        eventChildren.push(h('ul', { className: 'dw-event-list' }, shownEvents.map(function (event, index) {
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
      children.push(h('section', { className: 'dw-section' },
        h('h3', { className: 'dw-section-title' }, t('detail.events')),
        ...eventChildren
      ))

      return h('aside', { className: 'dw-detail', 'aria-label': t('detail.title') }, ...children)
    }

    function WorkBoardPage(props) {
      const t = typeof props.t === 'function' ? props.t : defaultT
      const tRef = React.useRef(t)
      tRef.current = t
      const mountedRef = React.useRef(true)
      const busyRef = React.useRef(false)
      const stateSeqRef = React.useRef(0)
      const [snapshot, setSnapshot] = React.useState(null)
      const [loading, setLoading] = React.useState(true)
      const [stateError, setStateError] = React.useState('')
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
          return true
        })
      }

      function runDetailAction(key, runFactory, message) {
        setActionError('')
        setNotice('')
        return performAction(key, runFactory).then(function (outcome) {
          if (!mountedRef.current) return
          if (!outcome.ok) {
            if (!outcome.skipped) setActionError(outcome.error || tRef.current('error.unknown'))
            return
          }
          const text = typeof message === 'function' ? message(outcome.result) : (message || tRef.current('action.done'))
          setNotice(text || tRef.current('action.done'))
        })
      }

      function handleSelect(taskId) {
        if (!taskId || taskId === selectedId) return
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
      }

      const stats = computeStats(tasks)
      const boardName = snapshot && snapshot.board && typeof snapshot.board.name === 'string' ? snapshot.board.name : ''
      const detailView = detail && detail.task && detail.task.id === selectedId ? detail : null

      return h('div', { className: 'dw-root' },
        h('div', { className: 'dw-page' },
          h('header', { className: 'dw-header' },
            h('div', { className: 'dw-header-main' },
              h('div', { className: 'dw-eyebrow' }, boardName || t('eyebrow')),
              h('h1', { className: 'dw-title' }, t('title')),
              h('p', { className: 'dw-subtitle' }, t('subtitle'))
            ),
            h('div', { className: 'dw-stats', 'aria-label': t('stats.total') },
              h('span', { className: 'dw-stat dw-stat--total' },
                h('strong', { className: 'dw-stat-value' }, String(stats.total)), ' ', t('stats.total')
              ),
              STATUSES.map(function (status) {
                return h('span', { key: status, className: 'dw-stat' },
                  h('span', { className: 'dw-lane-dot dw-lane-dot--' + status, 'aria-hidden': 'true' }),
                  h('strong', { className: 'dw-stat-value' }, String(stats[status])), ' ', t('status.' + status)
                )
              })
            )
          ),
          stateError && snapshot ? h('div', { className: 'dw-alert dw-alert--banner', role: 'alert' },
            h('span', { className: 'dw-alert-text' }, stateError),
            h('span', { className: 'dw-alert-actions' },
              h('button', { type: 'button', className: 'dw-button dw-button--small', onClick: function () { fetchState() } }, t('retry')),
              h('button', { type: 'button', className: 'dw-button dw-button--quiet dw-button--small', onClick: function () { setStateError('') }, 'aria-label': t('dismiss') }, t('dismiss'))
            )
          ) : null,
          snapshot ? h(CreateTaskForm, {
            t: t,
            workspaces: workspaces,
            busy: busy,
            error: formError,
            onCreate: handleCreate,
            onDismissError: function () { setFormError('') },
          }) : null,
          loading && !snapshot ? h('p', { className: 'dw-loading', role: 'status' }, t('loading')) : null,
          !loading && !snapshot && stateError ? h('div', { className: 'dw-error-panel', role: 'alert' },
            h('h2', { className: 'dw-error-title' }, t('error.load')),
            h('p', { className: 'dw-error-text' }, stateError),
            h('div', { className: 'dw-form-actions' },
              h('button', { type: 'button', className: 'dw-button dw-button--primary', onClick: function () { fetchState({ initial: true }) } }, t('retry'))
            )
          ) : null,
          snapshot ? h('div', null,
            tasks.length === 0 ? h('div', { className: 'dw-empty' },
              h('h2', { className: 'dw-empty-title' }, t('empty.title')),
              h('p', { className: 'dw-empty-body' }, t('empty.body'))
            ) : null,
            h('div', { className: 'dw-body' + (selectedId ? ' dw-body--detail' : '') },
              h(TaskBoard, { t: t, tasks: tasks, selectedId: selectedId, onSelect: handleSelect }),
              selectedId ? h(TaskDetail, {
                key: selectedId,
                t: t,
                taskId: selectedId,
                task: selectedTask,
                view: detailView,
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
          ) : null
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
      buildStartPayload: buildStartPayload,
      startTask: startTask,
      buildRejectPayload: buildRejectPayload,
      rejectTask: rejectTask,
      acceptTask: acceptTask,
      unblockTask: unblockTask,
      cancelTask: cancelTask,
      actionsForStatus: actionsForStatus,
      capabilities: capabilities,
      computeStats: computeStats,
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
      WorkBoardIcon: WorkBoardIcon,
    }

    return module.exports
  },
})
