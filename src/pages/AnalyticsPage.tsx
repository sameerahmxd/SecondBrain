import { useMemo } from 'react';
import { format, subDays } from 'date-fns';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { Card, PageHeader } from '../components/ui/primitives';
import { formatDatePref, formatDurationMinutes, todayInTimezone } from '../lib/dates';
import { cn } from '../lib/utils';

export default function AnalyticsPage() {
  const {
    tasks,
    focus_sessions,
    study_sessions,
    goals,
    learning_paths,
    learning_topics,
    notes,
    journal_entries,
    preferences,
  } = useWorkspaceStore();

  const tz = preferences.timezone;
  const today = todayInTimezone(tz);

  const metrics = useMemo(() => {
    const activeTasks = tasks.filter((t) => !t.deleted_at);
    const completedTasks = activeTasks.filter((t) => t.status === 'done');
    const overdueTasks = activeTasks.filter(
      (t) => t.status !== 'done' && t.due_date && t.due_date < today
    );
    const completedGoals = goals.filter((g) => !g.deleted_at && g.status === 'completed');
    const totalFocusMin = focus_sessions
      .filter((s) => !s.deleted_at && s.completed && s.mode === 'focus')
      .reduce((acc, s) => acc + s.duration_min, 0);
    const totalStudyMin = study_sessions
      .filter((s) => !s.deleted_at)
      .reduce((acc, s) => acc + s.duration_min, 0);

    // 14-day daily chart
    const dailyData = Array.from({ length: 14 }, (_, i) => {
      const dateObj = subDays(new Date(), 13 - i);
      const key = format(dateObj, 'yyyy-MM-dd');
      const tasksDone = completedTasks.filter(
        (t) => t.completed_at && formatDatePref(t.completed_at, 'YYYY-MM-DD', tz) === key
      ).length;
      const focusMin = focus_sessions
        .filter(
          (s) =>
            !s.deleted_at &&
            s.completed &&
            s.mode === 'focus' &&
            formatDatePref(s.started_at, 'YYYY-MM-DD', tz) === key
        )
        .reduce((acc, s) => acc + s.duration_min, 0);
      const studyMin = study_sessions
        .filter((s) => !s.deleted_at && s.session_date === key)
        .reduce((acc, s) => acc + s.duration_min, 0);
      return {
        label: format(dateObj, 'd MMM'),
        tasks: tasksDone,
        minutes: focusMin + studyMin,
      };
    });

    // 30-day cumulative trend
    let runningTasks = 0;
    const trendData = Array.from({ length: 30 }, (_, i) => {
      const dateObj = subDays(new Date(), 29 - i);
      const key = format(dateObj, 'yyyy-MM-dd');
      const dayDone = completedTasks.filter(
        (t) => t.completed_at && formatDatePref(t.completed_at, 'YYYY-MM-DD', tz) === key
      ).length;
      runningTasks += dayDone;
      return {
        label: format(dateObj, 'd/M'),
        cumulative: runningTasks,
      };
    });

    // 84-day (12-week) activity heatmap
    const activityCounts = new Map<string, number>();
    const bump = (dateKey: string) => {
      if (!dateKey) return;
      activityCounts.set(dateKey, (activityCounts.get(dateKey) || 0) + 1);
    };
    completedTasks.forEach((t) => {
      if (t.completed_at) bump(formatDatePref(t.completed_at, 'YYYY-MM-DD', tz));
    });
    focus_sessions.forEach((s) => {
      if (!s.deleted_at && s.completed) bump(formatDatePref(s.started_at, 'YYYY-MM-DD', tz));
    });
    study_sessions.forEach((s) => {
      if (!s.deleted_at) bump(s.session_date);
    });
    notes.forEach((n) => {
      if (!n.deleted_at) bump(formatDatePref(n.updated_at, 'YYYY-MM-DD', tz));
    });
    journal_entries.forEach((j) => {
      if (!j.deleted_at) bump(j.entry_date);
    });

    const heatmapDays = Array.from({ length: 84 }, (_, i) => {
      const d = subDays(new Date(), 83 - i);
      const key = format(d, 'yyyy-MM-dd');
      return { date: key, count: activityCounts.get(key) || 0 };
    });

    // Current consecutive active-day streak
    let streak = 0;
    for (let i = 0; i < 365; i += 1) {
      const key = format(subDays(new Date(), i), 'yyyy-MM-dd');
      if ((activityCounts.get(key) || 0) > 0) streak += 1;
      else if (i > 0) break;
    }

    // Subject/path progress
    const pathProgress = learning_paths
      .filter((p) => !p.deleted_at)
      .map((p) => {
        const topics = learning_topics.filter((t) => !t.deleted_at && t.path_id === p.id);
        const pct =
          topics.length > 0
            ? Math.round((topics.filter((t) => t.is_completed).length / topics.length) * 100)
            : 0;
        return { id: p.id, title: p.title, subject: p.subject, pct, total: topics.length };
      });

    return {
      completedTasksCount: completedTasks.length,
      overdueCount: overdueTasks.length,
      completedGoalsCount: completedGoals.length,
      totalFocusAndStudyMin: totalFocusMin + totalStudyMin,
      streak,
      dailyData,
      trendData,
      heatmapDays,
      pathProgress,
    };
  }, [tasks, focus_sessions, study_sessions, goals, learning_paths, learning_topics, notes, journal_entries, today, tz]);

  const heatmapColor = (count: number) => {
    if (count === 0) return 'bg-[var(--surface-subtle)]';
    if (count === 1) return 'bg-zinc-400/50 dark:bg-zinc-600/60';
    if (count <= 3) return 'bg-zinc-500/80 dark:bg-zinc-400/70';
    return 'bg-zinc-900 dark:bg-zinc-100';
  };

  return (
    <div className="space-y-5 sb-fade-in">
      <PageHeader
        title="Analytics"
        description="Real metrics calculated directly from your tasks, focus sessions, study logs, notes, and goals."
      />

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="p-3.5">
          <p className="text-[11.5px] text-[var(--text-muted)]">Tasks completed</p>
          <p className="mt-1 text-[22px] font-semibold">{metrics.completedTasksCount}</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11.5px] text-[var(--text-muted)]">Focus & study time</p>
          <p className="mt-1 text-[22px] font-semibold">
            {formatDurationMinutes(metrics.totalFocusAndStudyMin)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11.5px] text-[var(--text-muted)]">Active streak</p>
          <p className="mt-1 text-[22px] font-semibold">{metrics.streak}d</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11.5px] text-[var(--text-muted)]">Completed goals</p>
          <p className="mt-1 text-[22px] font-semibold">{metrics.completedGoalsCount}</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11.5px] text-[var(--text-muted)]">Overdue tasks</p>
          <p className={cn('mt-1 text-[22px] font-semibold', metrics.overdueCount > 0 && 'text-[var(--danger)]')}>
            {metrics.overdueCount}
          </p>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3 text-[13.5px] font-semibold">Daily Task Completions (14 Days)</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.dailyData}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="tasks" name="Tasks completed" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 text-[13.5px] font-semibold">Focus & Study Minutes (14 Days)</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.dailyData}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="minutes" name="Minutes" fill="var(--text-secondary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* 30-day cumulative trend */}
      <Card className="p-4">
        <h2 className="mb-3 text-[13.5px] font-semibold">30-Day Task Completion Trend</h2>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={metrics.trendData}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                minTickGap={28}
                interval="preserveStartEnd"
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  borderRadius: 6,
                  fontSize: 12,
                }}
              />
              <Area
                type="monotone"
                dataKey="cumulative"
                name="Cumulative tasks"
                stroke="var(--primary)"
                fill="var(--surface-subtle)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Activity Heatmap & Learning Progress */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3 text-[13.5px] font-semibold">12-Week Activity Heatmap</h2>
          <div className="grid grid-cols-12 gap-1.5">
            {metrics.heatmapDays.map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${day.count} activities`}
                className={cn('aspect-square rounded-[3px] border border-[var(--border)]/40', heatmapColor(day.count))}
              />
            ))}
          </div>
          <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
            Counts completed tasks, focus & study sessions, edited notes, and journal entries.
          </p>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 text-[13.5px] font-semibold">Learning Progress</h2>
          {metrics.pathProgress.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              Create a learning roadmap to track subject-wise progress.
            </p>
          ) : (
            <div className="space-y-3">
              {metrics.pathProgress.map((item) => (
                <div key={item.id}>
                  <div className="mb-1 flex items-center justify-between text-[12.5px]">
                    <span className="truncate font-medium text-[var(--text)]">
                      {item.title} <span className="text-[var(--text-muted)]">({item.subject})</span>
                    </span>
                    <span className="ml-2 text-xs text-[var(--text-muted)]">{item.pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${item.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
