import React, { useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  CheckCircle2,
  CheckSquare,
  Circle,
  GripVertical,
  LayoutGrid,
  List,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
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
import { formatDatePref, formatTimeString, todayInTimezone } from '../lib/dates';
import { describeRecurrence } from '../lib/recurrence';
import { cn } from '../lib/utils';
import type { RecurrenceFrequency, Subtask, Task, TaskPriority, TaskStatus } from '../types/models';

type TaskFilterView = 'today' | 'upcoming' | 'overdue' | 'completed' | 'all';
type SortOption = 'manual' | 'due_date' | 'priority' | 'updated';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};

function SortableTaskRow({
  task,
  subtaskCount,
  completedSubtaskCount,
  today,
  dateFormat,
  timeFormat,
  timezone,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: Task;
  subtaskCount: number;
  completedSubtaskCount: number;
  today: string;
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'DD MMM YYYY';
  timeFormat: '12h' | '24h';
  timezone: string;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isOverdue = task.status !== 'done' && Boolean(task.due_date && task.due_date < today);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group flex items-center gap-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 transition-colors hover:border-[var(--border-strong)]',
        isDragging && 'opacity-60 shadow-md'
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="cursor-grab text-[var(--text-muted)] opacity-50 hover:opacity-100 active:cursor-grabbing"
        aria-label="Drag to reorder"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={onToggle}
        className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text)]"
        aria-label={task.status === 'done' ? 'Mark incomplete' : 'Mark complete'}
      >
        {task.status === 'done' ? (
          <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
        ) : (
          <Circle className="h-4 w-4" />
        )}
      </button>

      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <p
          className={cn(
            'truncate text-[13.5px] font-medium text-[var(--text)]',
            task.status === 'done' && 'line-through text-[var(--text-muted)]'
          )}
        >
          {task.title}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
          {task.due_date && (
            <span className={cn(isOverdue && 'font-medium text-[var(--danger)]')}>
              {formatDatePref(task.due_date, dateFormat, timezone)}
              {task.due_time ? ` · ${formatTimeString(task.due_time, timeFormat)}` : ''}
            </span>
          )}
          <span>{task.category}</span>
          {subtaskCount > 0 && (
            <span>
              {completedSubtaskCount}/{subtaskCount} subtasks
            </span>
          )}
          {task.recurrence_rule && (
            <span className="inline-flex items-center gap-0.5">
              <Repeat className="h-3 w-3" /> {describeRecurrence(task.recurrence_rule)}
            </span>
          )}
          {task.tags.map((tag) => (
            <span key={tag}>#{tag}</span>
          ))}
        </div>
      </button>

      {task.priority !== 'none' && (
        <Badge
          variant={
            task.priority === 'urgent' || task.priority === 'high'
              ? 'danger'
              : task.priority === 'medium'
                ? 'warning'
                : 'neutral'
          }
        >
          {task.priority}
        </Badge>
      )}

      <Button
        variant="ghost"
        size="iconSm"
        onClick={onDelete}
        className="opacity-0 group-hover:opacity-100 focus:opacity-100"
        aria-label="Delete task"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

export default function TasksPage() {
  const {
    tasks,
    subtasks,
    goals,
    preferences,
    createRecord,
    upsertRecord,
    softDeleteRecord,
    completeTaskWithRecurrence,
  } = useWorkspaceStore();

  const [view, setView] = useState<TaskFilterView>('all');
  const [displayMode, setDisplayMode] = useState<'list' | 'kanban'>('list');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('manual');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickDue, setQuickDue] = useState<string>(todayInTimezone(preferences.timezone));
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const today = todayInTimezone(preferences.timezone);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const activeTasks = useMemo(() => tasks.filter((t) => !t.deleted_at), [tasks]);

  const filteredTasks = useMemo(() => {
    return activeTasks
      .filter((t) => {
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (view === 'completed') return t.status === 'done';
        if (view === 'today') return t.status !== 'done' && t.due_date === today;
        if (view === 'upcoming') return t.status !== 'done' && Boolean(t.due_date && t.due_date > today);
        if (view === 'overdue') return t.status !== 'done' && Boolean(t.due_date && t.due_date < today);
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        if (sortBy === 'due_date') return (a.due_date || '9999').localeCompare(b.due_date || '9999');
        if (sortBy === 'updated') return b.updated_at.localeCompare(a.updated_at);
        return (a.sort_order || 0) - (b.sort_order || 0);
      });
  }, [activeTasks, view, priorityFilter, sortBy, today]);

  const editingTask = useMemo(
    () => activeTasks.find((t) => t.id === editingTaskId) || null,
    [activeTasks, editingTaskId]
  );

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await createRecord<Task>('tasks', {
      title: quickTitle.trim(),
      description: '',
      status: 'todo',
      priority: 'none',
      category: 'General',
      tags: [],
      due_date: quickDue || null,
      due_time: null,
      recurrence_rule: null,
      sort_order: Date.now(),
      goal_id: null,
      completed_at: null,
    });
    setQuickTitle('');
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = filteredTasks.findIndex((t) => t.id === active.id);
    const newIndex = filteredTasks.findIndex((t) => t.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(filteredTasks, oldIndex, newIndex);
    for (let i = 0; i < reordered.length; i += 1) {
      if (reordered[i].sort_order !== i) {
        await upsertRecord('tasks', { ...reordered[i], sort_order: i });
      }
    }
  };

  const handleAddSubtask = async () => {
    if (!editingTask || !newSubtaskTitle.trim()) return;
    await createRecord<Subtask>('subtasks', {
      task_id: editingTask.id,
      title: newSubtaskTitle.trim(),
      is_completed: false,
      sort_order: Date.now(),
    });
    setNewSubtaskTitle('');
  };

  const openEditModal = (task: Task) => {
    setEditingTaskId(task.id);
    setModalOpen(true);
  };

  const kanbanColumns: Array<{ status: TaskStatus; label: string }> = [
    { status: 'todo', label: 'To Do' },
    { status: 'in_progress', label: 'In Progress' },
    { status: 'done', label: 'Completed' },
  ];

  return (
    <div className="space-y-5 sb-fade-in">
      <PageHeader
        title="Tasks"
        description="Manage daily actions, subtasks, priorities, and custom recurring schedules."
        actions={
          <div className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5">
            <button
              type="button"
              onClick={() => setDisplayMode('list')}
              className={cn(
                'flex items-center gap-1 rounded px-2 py-1 text-xs font-medium',
                displayMode === 'list' ? 'bg-[var(--surface-subtle)] text-[var(--text)]' : 'text-[var(--text-muted)]'
              )}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('kanban')}
              className={cn(
                'flex items-center gap-1 rounded px-2 py-1 text-xs font-medium',
                displayMode === 'kanban' ? 'bg-[var(--surface-subtle)] text-[var(--text)]' : 'text-[var(--text-muted)]'
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Board
            </button>
          </div>
        }
      />

      {/* Quick add bar */}
      <form onSubmit={handleQuickAdd} className="flex flex-wrap gap-2">
        <Input
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Add a task… (Press Enter)"
          className="h-9 min-w-[200px] flex-1"
        />
        <Input
          type="date"
          value={quickDue}
          onChange={(e) => setQuickDue(e.target.value)}
          className="h-9 w-[150px]"
          aria-label="Due date"
        />
        <Button type="submit" variant="primary" size="lg" disabled={!quickTitle.trim()}>
          <Plus className="h-4 w-4" /> Add Task
        </Button>
      </form>

      {/* Filters & views */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {(['today', 'upcoming', 'overdue', 'all', 'completed'] as TaskFilterView[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors',
                view === v
                  ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
              )}
            >
              {v}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="h-7 text-xs">
            <option value="all">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortOption)} className="h-7 text-xs">
            <option value="manual">Manual order</option>
            <option value="due_date">Due date</option>
            <option value="priority">Priority</option>
            <option value="updated">Recently updated</option>
          </Select>
        </div>
      </div>

      {/* Content */}
      {displayMode === 'list' ? (
        filteredTasks.length === 0 ? (
          <EmptyState
            icon={CheckSquare}
            title="No tasks here"
            description="Create a task above or switch filters to view completed and upcoming items."
          />
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={filteredTasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {filteredTasks.map((task) => {
                  const taskSubs = subtasks.filter((s) => !s.deleted_at && s.task_id === task.id);
                  return (
                    <SortableTaskRow
                      key={task.id}
                      task={task}
                      subtaskCount={taskSubs.length}
                      completedSubtaskCount={taskSubs.filter((s) => s.is_completed).length}
                      today={today}
                      dateFormat={preferences.date_format}
                      timeFormat={preferences.time_format}
                      timezone={preferences.timezone}
                      onToggle={() => void completeTaskWithRecurrence(task.id)}
                      onEdit={() => openEditModal(task)}
                      onDelete={() => void softDeleteRecord('tasks', task.id)}
                    />
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
        )
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {kanbanColumns.map((col) => {
            const colTasks = activeTasks.filter((t) => t.status === col.status);
            return (
              <Card key={col.status} className="flex flex-col p-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[var(--text)]">{col.label}</span>
                  <Badge>{colTasks.length}</Badge>
                </div>
                <div className="space-y-2">
                  {colTasks.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--text-muted)]">No tasks</p>
                  ) : (
                    colTasks.map((task) => (
                      <div
                        key={task.id}
                        className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => openEditModal(task)}
                          className="w-full text-left text-[13px] font-medium text-[var(--text)] hover:underline"
                        >
                          {task.title}
                        </button>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {task.due_date ? formatDatePref(task.due_date, preferences.date_format, preferences.timezone) : 'No date'}
                          </span>
                          <Select
                            value={task.status}
                            onChange={(e) => {
                              const nextStatus = e.target.value as TaskStatus;
                              if (nextStatus === 'done') {
                                void completeTaskWithRecurrence(task.id);
                              } else {
                                void upsertRecord('tasks', { ...task, status: nextStatus, completed_at: null });
                              }
                            }}
                            className="h-6 px-1.5 text-[11px]"
                          >
                            <option value="todo">To Do</option>
                            <option value="in_progress">In Progress</option>
                            <option value="done">Done</option>
                          </Select>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Edit Task Modal */}
      <Modal
        open={modalOpen && Boolean(editingTask)}
        onClose={() => setModalOpen(false)}
        title="Edit Task"
        size="lg"
      >
        {editingTask && (
          <div className="space-y-4">
            <Input
              value={editingTask.title}
              onChange={(e) => void upsertRecord('tasks', { ...editingTask, title: e.target.value })}
              className="text-sm font-medium"
            />
            <Textarea
              rows={3}
              value={editingTask.description}
              onChange={(e) => void upsertRecord('tasks', { ...editingTask, description: e.target.value })}
              placeholder="Notes or details…"
            />

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Status</label>
                <Select
                  className="w-full"
                  value={editingTask.status}
                  onChange={(e) =>
                    void upsertRecord('tasks', {
                      ...editingTask,
                      status: e.target.value as TaskStatus,
                      completed_at: e.target.value === 'done' ? new Date().toISOString() : null,
                    })
                  }
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="done">Completed</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Priority</label>
                <Select
                  className="w-full"
                  value={editingTask.priority}
                  onChange={(e) =>
                    void upsertRecord('tasks', {
                      ...editingTask,
                      priority: e.target.value as TaskPriority,
                    })
                  }
                >
                  <option value="none">None</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Category</label>
                <Input
                  value={editingTask.category}
                  onChange={(e) => void upsertRecord('tasks', { ...editingTask, category: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Due date</label>
                <Input
                  type="date"
                  value={editingTask.due_date || ''}
                  onChange={(e) =>
                    void upsertRecord('tasks', { ...editingTask, due_date: e.target.value || null })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Due time</label>
                <Input
                  type="time"
                  value={editingTask.due_time || ''}
                  onChange={(e) =>
                    void upsertRecord('tasks', { ...editingTask, due_time: e.target.value || null })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Link to Goal</label>
                <Select
                  className="w-full"
                  value={editingTask.goal_id || ''}
                  onChange={(e) =>
                    void upsertRecord('tasks', { ...editingTask, goal_id: e.target.value || null })
                  }
                >
                  <option value="">No goal</option>
                  {goals
                    .filter((g) => !g.deleted_at)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                </Select>
              </div>
            </div>

            {/* Recurrence config */}
            <div className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)]/40 p-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-[var(--text)]">Repeat schedule</span>
                <Select
                  className="h-7 text-xs"
                  value={editingTask.recurrence_rule?.frequency || 'none'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'none') {
                      void upsertRecord('tasks', { ...editingTask, recurrence_rule: null });
                    } else {
                      void upsertRecord('tasks', {
                        ...editingTask,
                        recurrence_rule: {
                          frequency: val as RecurrenceFrequency,
                          interval: editingTask.recurrence_rule?.interval || 1,
                        },
                      });
                    }
                  }}
                >
                  <option value="none">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </Select>

                {editingTask.recurrence_rule && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-[var(--text-muted)]">Every</span>
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      value={editingTask.recurrence_rule.interval}
                      onChange={(e) =>
                        void upsertRecord('tasks', {
                          ...editingTask,
                          recurrence_rule: {
                            ...editingTask.recurrence_rule!,
                            interval: Math.max(1, Number(e.target.value) || 1),
                          },
                        })
                      }
                      className="h-7 w-16"
                    />
                    <span className="text-[var(--text-muted)]">{editingTask.recurrence_rule.frequency}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Subtasks */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Subtasks
              </h3>
              <div className="space-y-1.5">
                {subtasks
                  .filter((s) => !s.deleted_at && s.task_id === editingTask.id)
                  .sort((a, b) => a.sort_order - b.sort_order)
                  .map((sub) => (
                    <div key={sub.id} className="flex items-center gap-2 rounded border border-[var(--border)] px-2.5 py-1.5">
                      <input
                        type="checkbox"
                        checked={sub.is_completed}
                        onChange={() =>
                          void upsertRecord('subtasks', { ...sub, is_completed: !sub.is_completed })
                        }
                      />
                      <span
                        className={cn(
                          'flex-1 text-[13px]',
                          sub.is_completed && 'line-through text-[var(--text-muted)]'
                        )}
                      >
                        {sub.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => void softDeleteRecord('subtasks', sub.id)}
                        className="text-xs text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        ×
                      </button>
                    </div>
                  ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAddSubtask();
                }}
                className="flex gap-2"
              >
                <Input
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  placeholder="Add subtask…"
                />
                <Button type="submit" variant="secondary" disabled={!newSubtaskTitle.trim()}>
                  Add
                </Button>
              </form>
            </div>

            {editingTask.completed_at && (
              <p className="text-[11px] text-[var(--text-muted)]">
                Completed at {formatDatePref(editingTask.completed_at, preferences.date_format, preferences.timezone)}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
