import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format, subDays } from 'date-fns';
import {
  Bell,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Circle,
  FileText,
  Inbox,
  Plus,
  Send,
  Target,
  Timer,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import {
  formatDatePref,
  formatDurationMinutes,
  formatTimePref,
  formatTimeString,
  getGreeting,
  todayInTimezone,
} from '../lib/dates';
import { Badge, Button, Card, Input } from '../components/ui/primitives';
import type { InboxItem, Note, Task } from '../types/models';

export default function HomePage() {
  const navigate = useNavigate();
  const {
    preferences,
    tasks,
    notes,
    reminders,
    events,
    goals,
    milestones,
    focus_sessions,
    createRecord,
    completeTaskWithRecurrence,
  } = useWorkspaceStore();

  const [quickText, setQuickText] = useState('');
  const [quickSaved, setQuickSaved] = useState(false);

  const tz = preferences.timezone;
  const today = todayInTimezone(tz);
  const greeting = getGreeting(tz);
  const displayName = preferences.display_name ? `, ${preferences.display_name}` : '';

  const activeTasks = useMemo(() => tasks.filter((t) => !t.deleted_at), [tasks]);
  const todayTasks = useMemo(
    () =>
      activeTasks
        .filter((t) => t.status !== 'done' && (t.due_date === today || (t.due_date && t.due_date < today)))
        .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || '')),
    [activeTasks, today]
  );

  const completedTodayCount = useMemo(
    () =>
      activeTasks.filter(
        (t) => t.status === 'done' && t.completed_at && formatDatePref(t.completed_at, 'YYYY-MM-DD', tz) === today
      ).length,
    [activeTasks, today, tz]
  );

  const overdueCount = useMemo(
    () => activeTasks.filter((t) => t.status !== 'done' && t.due_date && t.due_date < today).length,
    [activeTasks, today]
  );

  const focusMinutesToday = useMemo(
    () =>
      focus_sessions
        .filter(
          (s) =>
            !s.deleted_at &&
            s.completed &&
            s.mode === 'focus' &&
            formatDatePref(s.started_at, 'YYYY-MM-DD', tz) === today
        )
        .reduce((acc, s) => acc + s.duration_min, 0),
    [focus_sessions, today, tz]
  );

  const upcomingReminders = useMemo(
    () =>
      reminders
        .filter((r) => !r.deleted_at && (r.status === 'pending' || r.status === 'snoozed'))
        .sort((a, b) => new Date(a.remind_at).getTime() - new Date(b.remind_at).getTime())
        .slice(0, 5),
    [reminders]
  );

  const upcomingEvents = useMemo(() => {
    const nowMs = Date.now();
    return events
      .filter((e) => !e.deleted_at && new Date(e.end_at).getTime() >= nowMs)
      .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
      .slice(0, 5);
  }, [events]);

  const recentNotes = useMemo(
    () =>
      notes
        .filter((n) => !n.deleted_at && !n.is_archived)
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
        .slice(0, 5),
    [notes]
  );

  const activeGoals = useMemo(
    () => goals.filter((g) => !g.deleted_at && g.status === 'active').slice(0, 4),
    [goals]
  );

  const weeklySummary = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => format(subDays(new Date(), 6 - i), 'yyyy-MM-dd'));
    const tasksCompleted = activeTasks.filter(
      (t) =>
        t.status === 'done' &&
        t.completed_at &&
        days.includes(formatDatePref(t.completed_at, 'YYYY-MM-DD', tz))
    ).length;
    const focusMin = focus_sessions
      .filter(
        (s) =>
          !s.deleted_at &&
          s.completed &&
          s.mode === 'focus' &&
          days.includes(formatDatePref(s.started_at, 'YYYY-MM-DD', tz))
      )
      .reduce((acc, s) => acc + s.duration_min, 0);
    const notesUpdated = notes.filter(
      (n) => !n.deleted_at && days.includes(formatDatePref(n.updated_at, 'YYYY-MM-DD', tz))
    ).length;
    return { tasksCompleted, focusMin, notesUpdated };
  }, [activeTasks, focus_sessions, notes, tz]);

  const getGoalProgress = (goalId: string) => {
    const goalMilestones = milestones.filter((m) => !m.deleted_at && m.goal_id === goalId);
    if (goalMilestones.length === 0) return 0;
    const done = goalMilestones.filter((m) => m.is_completed).length;
    return Math.round((done / goalMilestones.length) * 100);
  };

  const handleQuickCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = quickText.trim();
    if (!content) return;
    await createRecord<InboxItem>('inbox_items', {
      content,
      processed_at: null,
      converted_to: null,
    });
    setQuickText('');
    setQuickSaved(true);
    setTimeout(() => setQuickSaved(false), 2000);
  };

  const handleQuickNewNote = async () => {
    const note = await createRecord<Note>('notes', {
      folder_id: null,
      title: 'Untitled note',
      content_json: null,
      content_text: '',
      content_markdown: '',
      word_count: 0,
      is_pinned: false,
      is_favorite: false,
      is_archived: false,
      tags: [],
      linked_task_ids: [],
      linked_goal_ids: [],
      linked_topic_ids: [],
    });
    navigate(`/notes?id=${note.id}`);
  };

  const handleQuickNewTask = async () => {
    await createRecord<Task>('tasks', {
      title: 'New task',
      description: '',
      status: 'todo',
      priority: 'medium',
      category: 'General',
      tags: [],
      due_date: today,
      due_time: null,
      recurrence_rule: null,
      sort_order: Date.now(),
      goal_id: null,
      completed_at: null,
    });
    navigate('/tasks');
  };

  const showSection = (id: string) => preferences.dashboard_sections.includes(id);

  return (
    <div className="space-y-6 sb-fade-in">
      {/* Header & Quick Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--text)]">
            {greeting}
            {displayName}
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
            {formatDatePref(new Date(), 'DD MMM YYYY', tz)} · {tz}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleQuickNewNote}>
            <FileText className="h-3.5 w-3.5" /> New Note
          </Button>
          <Button variant="secondary" size="sm" onClick={handleQuickNewTask}>
            <CheckSquare className="h-3.5 w-3.5" /> New Task
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/reminders')}>
            <Bell className="h-3.5 w-3.5" /> Reminder
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/calendar')}>
            <Calendar className="h-3.5 w-3.5" /> Event
          </Button>
        </div>
      </div>

      {/* Quick Capture */}
      {showSection('quick_capture') && (
        <form onSubmit={handleQuickCapture} className="flex gap-2">
          <div className="relative flex-1">
            <Inbox className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder="Capture a thought, task, link, or reminder to your Inbox…"
              className="h-9 pl-9"
              aria-label="Quick capture to Inbox"
            />
          </div>
          <Button type="submit" variant="primary" size="lg" disabled={!quickText.trim()}>
            <Send className="h-3.5 w-3.5" />
            {quickSaved ? 'Saved' : 'Capture'}
          </Button>
        </form>
      )}

      {/* Real-data KPI Row */}
      {showSection('stats') && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-3.5">
            <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
              <span>Due today</span>
              <CheckSquare className="h-3.5 w-3.5" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-[22px] font-semibold tracking-tight text-[var(--text)]">
                {todayTasks.length}
              </span>
              {overdueCount > 0 && (
                <span className="text-[11px] font-medium text-[var(--danger)]">{overdueCount} overdue</span>
              )}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
              <span>Completed today</span>
              <CheckCircle2 className="h-3.5 w-3.5" />
            </div>
            <div className="mt-1.5 text-[22px] font-semibold tracking-tight text-[var(--text)]">
              {completedTodayCount}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
              <span>Focus today</span>
              <Timer className="h-3.5 w-3.5" />
            </div>
            <div className="mt-1.5 text-[22px] font-semibold tracking-tight text-[var(--text)]">
              {formatDurationMinutes(focusMinutesToday)}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
              <span>Active goals</span>
              <Target className="h-3.5 w-3.5" />
            </div>
            <div className="mt-1.5 text-[22px] font-semibold tracking-tight text-[var(--text)]">
              {goals.filter((g) => !g.deleted_at && g.status === 'active').length}
            </div>
          </Card>
        </div>
      )}

      {/* Main 2-column grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Left column (2 cols wide on lg) */}
        <div className="space-y-4 lg:col-span-2">
          {showSection('today_tasks') && (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[var(--text)]">Today's Tasks</h2>
                <button
                  type="button"
                  onClick={() => navigate('/tasks')}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  View all →
                </button>
              </div>
              {todayTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[var(--border)] py-7 text-center">
                  <CheckCircle2 className="mb-2 h-4 w-4 text-[var(--text-muted)]" />
                  <p className="text-[13px] text-[var(--text-secondary)]">No tasks due today.</p>
                  <Button variant="ghost" size="sm" className="mt-2" onClick={handleQuickNewTask}>
                    <Plus className="h-3.5 w-3.5" /> Add a task
                  </Button>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {todayTasks.slice(0, 7).map((task) => {
                    const isOverdue = Boolean(task.due_date && task.due_date < today);
                    return (
                      <div key={task.id} className="flex items-center gap-2.5 py-2">
                        <button
                          type="button"
                          onClick={() => void completeTaskWithRecurrence(task.id)}
                          aria-label={`Complete ${task.title}`}
                          className="text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
                        >
                          <Circle className="h-4 w-4" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-[var(--text)]">{task.title}</p>
                          <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                            {isOverdue && <span className="text-[var(--danger)]">Overdue · {task.due_date}</span>}
                            {!isOverdue && task.due_time && (
                              <span>{formatTimeString(task.due_time, preferences.time_format)}</span>
                            )}
                            <span>{task.category}</span>
                          </div>
                        </div>
                        {task.priority !== 'none' && (
                          <Badge
                            variant={
                              task.priority === 'urgent' || task.priority === 'high' ? 'danger' : 'neutral'
                            }
                          >
                            {task.priority}
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {showSection('recent_notes') && (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[var(--text)]">Recently Edited Notes</h2>
                <button
                  type="button"
                  onClick={() => navigate('/notes')}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  All notes →
                </button>
              </div>
              {recentNotes.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[var(--border)] py-7 text-center">
                  <FileText className="mb-2 h-4 w-4 text-[var(--text-muted)]" />
                  <p className="text-[13px] text-[var(--text-secondary)]">Your knowledge base is empty.</p>
                  <Button variant="ghost" size="sm" className="mt-2" onClick={handleQuickNewNote}>
                    <Plus className="h-3.5 w-3.5" /> Create your first note
                  </Button>
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {recentNotes.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => navigate(`/notes?id=${note.id}`)}
                      className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 text-left transition-colors hover:border-[var(--border-strong)]"
                    >
                      <p className="truncate text-[13px] font-medium text-[var(--text)]">
                        {note.title || 'Untitled'}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[12px] text-[var(--text-muted)]">
                        {note.content_text || 'Empty note'}
                      </p>
                      <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                        {formatDatePref(note.updated_at, preferences.date_format, tz)} · {note.word_count} words
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          )}

          {showSection('weekly_summary') && (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[var(--text)]">Weekly Summary (Last 7 Days)</h2>
                <button
                  type="button"
                  onClick={() => navigate('/analytics')}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  Analytics →
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3">
                  <p className="text-[18px] font-semibold text-[var(--text)]">{weeklySummary.tasksCompleted}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">Tasks completed</p>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3">
                  <p className="text-[18px] font-semibold text-[var(--text)]">
                    {formatDurationMinutes(weeklySummary.focusMin)}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">Focus logged</p>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3">
                  <p className="text-[18px] font-semibold text-[var(--text)]">{weeklySummary.notesUpdated}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">Notes updated</p>
                </div>
              </div>
            </Card>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-4">
          {showSection('upcoming_reminders') && (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[var(--text)]">Upcoming Reminders</h2>
                <button
                  type="button"
                  onClick={() => navigate('/reminders')}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  Manage →
                </button>
              </div>
              {upcomingReminders.length === 0 ? (
                <p className="py-4 text-center text-[12.5px] text-[var(--text-muted)]">No scheduled reminders.</p>
              ) : (
                <div className="space-y-2.5">
                  {upcomingReminders.map((r) => (
                    <div key={r.id} className="flex items-start gap-2 text-[12.5px]">
                      <Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[var(--text)]">{r.title}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatDatePref(r.remind_at, preferences.date_format, tz)} ·{' '}
                          {formatTimePref(r.remind_at, preferences.time_format, tz)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {showSection('upcoming_events') && (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[var(--text)]">Upcoming Events</h2>
                <button
                  type="button"
                  onClick={() => navigate('/calendar')}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  Calendar →
                </button>
              </div>
              {upcomingEvents.length === 0 ? (
                <p className="py-4 text-center text-[12.5px] text-[var(--text-muted)]">No upcoming events.</p>
              ) : (
                <div className="space-y-2.5">
                  {upcomingEvents.map((ev) => (
                    <div key={ev.id} className="flex items-start gap-2 text-[12.5px]">
                      <span
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: ev.color || 'var(--text)' }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[var(--text)]">{ev.title}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatDatePref(ev.start_at, preferences.date_format, tz)}
                          {!ev.is_all_day && ` · ${formatTimePref(ev.start_at, preferences.time_format, tz)}`}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {showSection('active_goals') && (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[var(--text)]">Active Goals</h2>
                <button
                  type="button"
                  onClick={() => navigate('/goals')}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  Goals →
                </button>
              </div>
              {activeGoals.length === 0 ? (
                <p className="py-4 text-center text-[12.5px] text-[var(--text-muted)]">No active goals yet.</p>
              ) : (
                <div className="space-y-3">
                  {activeGoals.map((goal) => {
                    const progress = getGoalProgress(goal.id);
                    return (
                      <div key={goal.id}>
                        <div className="mb-1 flex items-center justify-between text-[12.5px]">
                          <span className="truncate font-medium text-[var(--text)]">{goal.title}</span>
                          <span className="ml-2 text-[11px] text-[var(--text-muted)]">{progress}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--primary)] transition-all"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
