import React, { useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from '../components/ui/primitives';
import { expandRecurrencesInRange } from '../lib/recurrence';
import { formatTimePref, toLocalDatetimeInputValue } from '../lib/dates';
import { cn } from '../lib/utils';
import type { CalendarEvent, RecurrenceFrequency } from '../types/models';

type CalendarView = 'month' | 'week' | 'day';

const EVENT_COLORS = [
  { label: 'Obsidian', value: '#18181b' },
  { label: 'Slate', value: '#475569' },
  { label: 'Blue', value: '#2563eb' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Crimson', value: '#dc2626' },
];

export default function CalendarPage() {
  const { events, tasks, reminders, preferences, createRecord, upsertRecord, softDeleteRecord } =
    useWorkspaceStore();

  const [view, setView] = useState<CalendarView>('month');
  const [cursorDate, setCursorDate] = useState(new Date());
  const [showTasks, setShowTasks] = useState(true);
  const [showReminders, setShowReminders] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [isAllDay, setIsAllDay] = useState(false);
  const [category, setCategory] = useState('Personal');
  const [color, setColor] = useState('#18181b');
  const [location, setLocation] = useState('');
  const [recurrence, setRecurrence] = useState<'none' | RecurrenceFrequency>('none');

  const weekStartsOn = preferences.first_day_of_week;

  const visibleDays = useMemo(() => {
    if (view === 'day') return [cursorDate];
    if (view === 'week') {
      const start = startOfWeek(cursorDate, { weekStartsOn });
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    const monthStart = startOfMonth(cursorDate);
    const monthEnd = endOfMonth(cursorDate);
    const gridStart = startOfWeek(monthStart, { weekStartsOn });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn });
    const days: Date[] = [];
    let d = gridStart;
    while (d <= gridEnd) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [view, cursorDate, weekStartsOn]);

  const rangeStart = visibleDays[0];
  const rangeEnd = addDays(visibleDays[visibleDays.length - 1], 1);

  const expandedEvents = useMemo(() => {
    const out: Array<{ event: CalendarEvent; start: Date; end: Date }> = [];
    for (const ev of events) {
      if (ev.deleted_at) continue;
      const instances = expandRecurrencesInRange(
        ev.start_at,
        ev.end_at,
        ev.recurrence_rule,
        rangeStart,
        rangeEnd
      );
      for (const inst of instances) {
        out.push({ event: ev, start: inst.start, end: inst.end });
      }
    }
    return out;
  }, [events, rangeStart, rangeEnd]);

  const openNewEvent = (date?: Date) => {
    const base = date ? new Date(date) : new Date();
    base.setHours(10, 0, 0, 0);
    const end = new Date(base.getTime() + 60 * 60 * 1000);
    setEditingId(null);
    setTitle('');
    setDescription('');
    setStartAt(toLocalDatetimeInputValue(base.toISOString()));
    setEndAt(toLocalDatetimeInputValue(end.toISOString()));
    setIsAllDay(false);
    setCategory('Personal');
    setColor('#18181b');
    setLocation('');
    setRecurrence('none');
    setModalOpen(true);
  };

  const openEditEvent = (ev: CalendarEvent) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setDescription(ev.description);
    setStartAt(toLocalDatetimeInputValue(ev.start_at));
    setEndAt(toLocalDatetimeInputValue(ev.end_at));
    setIsAllDay(ev.is_all_day);
    setCategory(ev.category);
    setColor(ev.color);
    setLocation(ev.location);
    setRecurrence(ev.recurrence_rule?.frequency || 'none');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startAt || !endAt) return;
    const startIso = new Date(startAt).toISOString();
    const endIso = new Date(endAt).toISOString();
    const rule = recurrence === 'none' ? null : { frequency: recurrence, interval: 1 };

    if (editingId) {
      const existing = events.find((ev) => ev.id === editingId);
      if (existing) {
        await upsertRecord('events', {
          ...existing,
          title: title.trim(),
          description: description.trim(),
          start_at: startIso,
          end_at: endIso,
          is_all_day: isAllDay,
          category,
          color,
          location,
          recurrence_rule: rule,
        });
      }
    } else {
      await createRecord<CalendarEvent>('events', {
        title: title.trim(),
        description: description.trim(),
        start_at: startIso,
        end_at: endIso,
        is_all_day: isAllDay,
        category,
        color,
        location,
        recurrence_rule: rule,
      });
    }
    setModalOpen(false);
  };

  const navigatePeriod = (dir: -1 | 1) => {
    if (view === 'month') setCursorDate((d) => (dir === 1 ? addMonths(d, 1) : subMonths(d, 1)));
    else if (view === 'week') setCursorDate((d) => (dir === 1 ? addWeeks(d, 1) : subWeeks(d, 1)));
    else setCursorDate((d) => addDays(d, dir));
  };

  const headingLabel =
    view === 'month'
      ? format(cursorDate, 'MMMM yyyy')
      : view === 'week'
        ? `${format(visibleDays[0], 'MMM d')} – ${format(visibleDays[6], 'MMM d, yyyy')}`
        : format(cursorDate, 'EEEE, MMMM d, yyyy');

  return (
    <div className="space-y-4 sb-fade-in">
      <PageHeader
        title="Calendar"
        description="Unified schedule for events, recurring blocks, task deadlines, and reminders."
        actions={
          <Button variant="primary" onClick={() => openNewEvent(cursorDate)}>
            <Plus className="h-4 w-4" /> New Event
          </Button>
        }
      />

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setCursorDate(new Date())}>
            Today
          </Button>
          <Button variant="ghost" size="iconSm" onClick={() => navigatePeriod(-1)} aria-label="Previous">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="iconSm" onClick={() => navigatePeriod(1)} aria-label="Next">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span className="ml-1 text-[14px] font-semibold text-[var(--text)]">{headingLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <input type="checkbox" checked={showTasks} onChange={(e) => setShowTasks(e.target.checked)} />
            Tasks
          </label>
          <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={showReminders}
              onChange={(e) => setShowReminders(e.target.checked)}
            />
            Reminders
          </label>
          <div className="flex rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5">
            {(['day', 'week', 'month'] as CalendarView[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={cn(
                  'rounded px-2.5 py-1 text-xs font-medium capitalize',
                  view === v
                    ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                )}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      {view === 'month' ? (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface-subtle)]/50 text-center text-[11px] font-medium text-[var(--text-muted)]">
            {visibleDays.slice(0, 7).map((d) => (
              <div key={d.toISOString()} className="py-2">
                {format(d, 'EEE')}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border)]">
            {visibleDays.map((day) => {
              const dateKey = format(day, 'yyyy-MM-dd');
              const isToday = isSameDay(day, new Date());
              const inMonth = isSameMonth(day, cursorDate);
              const dayEvents = expandedEvents.filter((item) => isSameDay(item.start, day));
              const dayTasks = showTasks
                ? tasks.filter((t) => !t.deleted_at && t.status !== 'done' && t.due_date === dateKey)
                : [];
              const dayReminders = showReminders
                ? reminders.filter(
                    (r) =>
                      !r.deleted_at &&
                      r.status !== 'completed' &&
                      isSameDay(new Date(r.remind_at), day)
                  )
                : [];

              return (
                <div
                  key={dateKey}
                  className={cn(
                    'min-h-[96px] p-1.5 transition-colors hover:bg-[var(--surface-subtle)]/40',
                    !inMonth && 'opacity-45'
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={cn(
                        'inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-medium',
                        isToday && 'bg-[var(--primary)] text-[var(--primary-fg)]'
                      )}
                    >
                      {format(day, 'd')}
                    </span>
                    <button
                      type="button"
                      onClick={() => openNewEvent(day)}
                      className="text-[11px] text-[var(--text-muted)] opacity-0 hover:text-[var(--text)] focus:opacity-100 md:group-hover:opacity-100"
                      title="Add event"
                    >
                      +
                    </button>
                  </div>
                  <div className="space-y-0.5">
                    {dayEvents.slice(0, 3).map((item, i) => (
                      <button
                        key={`${item.event.id}-${i}`}
                        type="button"
                        onClick={() => openEditEvent(item.event)}
                        className="block w-full truncate rounded px-1 py-0.5 text-left text-[10.5px] font-medium text-white"
                        style={{ backgroundColor: item.event.color || '#18181b' }}
                      >
                        {item.event.title}
                      </button>
                    ))}
                    {dayTasks.slice(0, 2).map((t) => (
                      <div
                        key={t.id}
                        className="truncate rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1 py-0.5 text-[10.5px] text-[var(--text-secondary)]"
                      >
                        ☐ {t.title}
                      </div>
                    ))}
                    {dayReminders.slice(0, 1).map((r) => (
                      <div
                        key={r.id}
                        className="truncate rounded bg-[var(--warning-bg)] px-1 py-0.5 text-[10.5px] text-[var(--warning)]"
                      >
                        ⏰ {r.title}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        <div className={cn('grid gap-3', view === 'week' ? 'md:grid-cols-7' : 'grid-cols-1')}>
          {visibleDays.map((day) => {
            const dateKey = format(day, 'yyyy-MM-dd');
            const isToday = isSameDay(day, new Date());
            const dayEvents = expandedEvents
              .filter((item) => isSameDay(item.start, day))
              .sort((a, b) => a.start.getTime() - b.start.getTime());
            const dayTasks = showTasks
              ? tasks.filter((t) => !t.deleted_at && t.status !== 'done' && t.due_date === dateKey)
              : [];
            const dayReminders = showReminders
              ? reminders.filter(
                  (r) => !r.deleted_at && r.status !== 'completed' && isSameDay(new Date(r.remind_at), day)
                )
              : [];

            return (
              <Card key={dateKey} className="p-3">
                <div className="mb-2 flex items-center justify-between border-b border-[var(--border)] pb-2">
                  <div>
                    <p className="text-[11px] uppercase text-[var(--text-muted)]">{format(day, 'EEE')}</p>
                    <p className={cn('text-[15px] font-semibold', isToday && 'underline')}>{format(day, 'd MMM')}</p>
                  </div>
                  <Button variant="ghost" size="iconSm" onClick={() => openNewEvent(day)}>
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="space-y-2">
                  {dayEvents.map((item, i) => (
                    <button
                      key={`${item.event.id}-${i}`}
                      type="button"
                      onClick={() => openEditEvent(item.event)}
                      className="block w-full rounded-md border border-[var(--border)] p-2 text-left hover:border-[var(--border-strong)]"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: item.event.color || '#18181b' }}
                        />
                        <span className="truncate text-[12.5px] font-medium text-[var(--text)]">
                          {item.event.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {item.event.is_all_day
                          ? 'All day'
                          : `${formatTimePref(item.start, preferences.time_format, preferences.timezone)} – ${formatTimePref(item.end, preferences.time_format, preferences.timezone)}`}
                      </p>
                    </button>
                  ))}

                  {dayTasks.map((t) => (
                    <div key={t.id} className="rounded border border-[var(--border)] bg-[var(--surface-subtle)]/50 px-2 py-1.5 text-xs">
                      <Badge className="mb-1">Task</Badge>
                      <p className="font-medium text-[var(--text)]">{t.title}</p>
                    </div>
                  ))}

                  {dayReminders.map((r) => (
                    <div key={r.id} className="rounded bg-[var(--warning-bg)] px-2 py-1.5 text-xs text-[var(--warning)]">
                      ⏰ {r.title}
                    </div>
                  ))}

                  {dayEvents.length === 0 && dayTasks.length === 0 && dayReminders.length === 0 && (
                    <p className="py-4 text-center text-[11.5px] text-[var(--text-muted)]">No items</p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Event' : 'New Event'}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <Input
            autoFocus
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Event title"
          />
          <Textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description or notes…"
          />
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input type="checkbox" checked={isAllDay} onChange={(e) => setIsAllDay(e.target.checked)} />
            All-day event
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Start</label>
              <Input type="datetime-local" required value={startAt} onChange={(e) => setStartAt(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">End</label>
              <Input type="datetime-local" required value={endAt} onChange={(e) => setEndAt(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Category</label>
              <Input value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Repeat</label>
              <Select
                className="w-full"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as 'none' | RecurrenceFrequency)}
              >
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[var(--text-muted)]">Color:</span>
            {EVENT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColor(c.value)}
                title={c.label}
                className={cn(
                  'h-5 w-5 rounded-full border-2',
                  color === c.value ? 'border-[var(--text)] scale-110' : 'border-transparent'
                )}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location or meeting link (optional)"
          />
          <div className="flex items-center justify-between pt-2">
            {editingId ? (
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  await softDeleteRecord('events', editingId);
                  setModalOpen(false);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={!title.trim()}>
                Save Event
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
