import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Plus, Target, Trash2 } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from '../components/ui/primitives';
import { formatDatePref } from '../lib/dates';
import { cn, nowIso } from '../lib/utils';
import type { Goal, GoalTimeframe, Milestone } from '../types/models';

export default function GoalsPage() {
  const { goals, milestones, tasks, preferences, createRecord, upsertRecord, softDeleteRecord } =
    useWorkspaceStore();

  const [timeframeFilter, setTimeframeFilter] = useState<'all' | GoalTimeframe | 'completed'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [timeframe, setTimeframe] = useState<GoalTimeframe>('monthly');
  const [category, setCategory] = useState('Personal');
  const [targetDate, setTargetDate] = useState('');

  const filteredGoals = useMemo(() => {
    return goals
      .filter((g) => {
        if (g.deleted_at) return false;
        if (timeframeFilter === 'completed') return g.status === 'completed';
        if (timeframeFilter === 'all') return g.status !== 'archived';
        return g.status === 'active' && g.timeframe === timeframeFilter;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [goals, timeframeFilter]);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createRecord<Goal>('goals', {
      title: title.trim(),
      description: description.trim(),
      timeframe,
      category: category.trim() || 'Personal',
      target_date: targetDate || null,
      status: 'active',
      completed_at: null,
    });
    setTitle('');
    setDescription('');
    setTargetDate('');
    setModalOpen(false);
  };

  const handleAddMilestone = async (goalId: string) => {
    const text = (milestoneInputs[goalId] || '').trim();
    if (!text) return;
    await createRecord<Milestone>('milestones', {
      goal_id: goalId,
      title: text,
      is_completed: false,
      target_date: null,
      sort_order: Date.now(),
    });
    setMilestoneInputs((prev) => ({ ...prev, [goalId]: '' }));
  };

  const toggleGoalComplete = async (goal: Goal) => {
    const nextDone = goal.status !== 'completed';
    await upsertRecord('goals', {
      ...goal,
      status: nextDone ? 'completed' : 'active',
      completed_at: nextDone ? nowIso() : null,
    });
  };

  return (
    <div className="space-y-5 sb-fade-in">
      <PageHeader
        title="Goals"
        description="Track daily, weekly, monthly, and yearly objectives with milestone-derived progress."
        actions={
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> New Goal
          </Button>
        }
      />

      <div className="flex flex-wrap gap-1">
        {(['all', 'daily', 'weekly', 'monthly', 'yearly', 'completed'] as const).map((tf) => (
          <button
            key={tf}
            type="button"
            onClick={() => setTimeframeFilter(tf)}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors',
              timeframeFilter === tf
                ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
            )}
          >
            {tf}
          </button>
        ))}
      </div>

      {filteredGoals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals in this timeframe"
          description="Set a meaningful goal and break it down into concrete milestones."
          action={
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Create Goal
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredGoals.map((goal) => {
            const goalMilestones = milestones
              .filter((m) => !m.deleted_at && m.goal_id === goal.id)
              .sort((a, b) => a.sort_order - b.sort_order);
            const completedCount = goalMilestones.filter((m) => m.is_completed).length;
            const progress =
              goalMilestones.length > 0
                ? Math.round((completedCount / goalMilestones.length) * 100)
                : goal.status === 'completed'
                  ? 100
                  : 0;
            const linkedTasks = tasks.filter((t) => !t.deleted_at && t.goal_id === goal.id);

            return (
              <Card key={goal.id} className="flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge>{goal.timeframe}</Badge>
                      <Badge>{goal.category}</Badge>
                      {goal.status === 'completed' && <Badge variant="success">Completed</Badge>}
                    </div>
                    <h3 className="mt-2 text-[15px] font-semibold text-[var(--text)]">{goal.title}</h3>
                    {goal.description && (
                      <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">{goal.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="iconSm"
                      onClick={() => void toggleGoalComplete(goal)}
                      title={goal.status === 'completed' ? 'Reopen goal' : 'Mark completed'}
                    >
                      <CheckCircle2
                        className={cn(
                          'h-4 w-4',
                          goal.status === 'completed' ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'
                        )}
                      />
                    </Button>
                    <Button
                      variant="ghost"
                      size="iconSm"
                      onClick={() => void softDeleteRecord('goals', goal.id)}
                      aria-label="Delete goal"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <span className="text-[var(--text-muted)]">
                      {goalMilestones.length > 0
                        ? `${completedCount} of ${goalMilestones.length} milestones`
                        : 'Add milestones to calculate progress'}
                    </span>
                    <span className="font-semibold text-[var(--text)]">{progress}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--primary)] transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                {/* Milestones */}
                <div className="mt-3 space-y-1.5">
                  {goalMilestones.map((m) => (
                    <div key={m.id} className="flex items-center gap-2 text-[12.5px]">
                      <button
                        type="button"
                        onClick={() =>
                          void upsertRecord('milestones', { ...m, is_completed: !m.is_completed })
                        }
                        className="text-[var(--text-muted)] hover:text-[var(--text)]"
                      >
                        {m.is_completed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
                        ) : (
                          <Circle className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <span
                        className={cn(
                          'flex-1 truncate',
                          m.is_completed && 'line-through text-[var(--text-muted)]'
                        )}
                      >
                        {m.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => void softDeleteRecord('milestones', m.id)}
                        className="text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAddMilestone(goal.id);
                  }}
                  className="mt-3 flex gap-1.5"
                >
                  <Input
                    value={milestoneInputs[goal.id] || ''}
                    onChange={(e) =>
                      setMilestoneInputs((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    placeholder="+ Add milestone…"
                    className="h-7 text-xs"
                  />
                  <Button type="submit" variant="secondary" size="sm">
                    Add
                  </Button>
                </form>

                <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                  <span>
                    {goal.target_date
                      ? `Target: ${formatDatePref(goal.target_date, preferences.date_format, preferences.timezone)}`
                      : 'No target date'}
                  </span>
                  <span>{linkedTasks.length} linked tasks</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Goal" size="md">
        <form onSubmit={handleCreateGoal} className="space-y-3.5">
          <Input
            autoFocus
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Master Data Structures & Algorithms"
          />
          <Textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Why does this goal matter?"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Timeframe</label>
              <Select
                className="w-full"
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as GoalTimeframe)}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Category</label>
              <Input value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Target date</label>
              <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!title.trim()}>
              Create Goal
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
