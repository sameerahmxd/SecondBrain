import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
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
import { formatDateTimePref, toLocalDatetimeInputValue } from '../lib/dates';
import { describeRecurrence } from '../lib/recurrence';
import {
  getBrowserNotificationStatus,
  requestBrowserNotificationPermission,
} from '../lib/notifications';
import { cn } from '../lib/utils';
import type { RecurrenceFrequency, Reminder, ReminderStatus } from '../types/models';

type ReminderTab = 'upcoming' | 'missed' | 'completed' | 'history';

export default function RemindersPage() {
  const {
    reminders,
    notifications,
    tasks,
    preferences,
    createRecord,
    upsertRecord,
    softDeleteRecord,
    updatePreferences,
  } = useWorkspaceStore();

  const [tab, setTab] = useState<ReminderTab>('upcoming');
  const [modalOpen, setModalOpen] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [remindAt, setRemindAt] = useState(() =>
    toLocalDatetimeInputValue(new Date(Date.now() + 60 * 60 * 1000).toISOString())
  );
  const [recurrence, setRecurrence] = useState<'none' | RecurrenceFrequency>('none');
  const [taskId, setTaskId] = useState('');

  const notifStatus = getBrowserNotificationStatus();
  const activeReminders = useMemo(() => reminders.filter((r) => !r.deleted_at), [reminders]);

  const missedCount = useMemo(
    () => activeReminders.filter((r) => r.status === 'missed').length,
    [activeReminders]
  );

  const filteredReminders = useMemo(() => {
    return activeReminders
      .filter((r) => {
        if (tab === 'upcoming') return r.status === 'pending' || r.status === 'snoozed';
        if (tab === 'missed') return r.status === 'missed' || r.status === 'sent';
        if (tab === 'completed') return r.status === 'completed';
        return true;
      })
      .sort((a, b) => new Date(a.remind_at).getTime() - new Date(b.remind_at).getTime());
  }, [activeReminders, tab]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !remindAt) return;
    const iso = new Date(remindAt).toISOString();
    await createRecord<Reminder>('reminders', {
      title: title.trim(),
      notes: notes.trim(),
      remind_at: iso,
      timezone: preferences.timezone,
      recurrence_rule: recurrence === 'none' ? null : { frequency: recurrence, interval: 1 },
      task_id: taskId || null,
      status: 'pending',
      snoozed_until: null,
      last_sent_at: null,
      delivery_attempts: 0,
    });
    setTitle('');
    setNotes('');
    setRecurrence('none');
    setTaskId('');
    setModalOpen(false);
  };

  const snoozeReminder = async (r: Reminder, minutes: number) => {
    const snoozedUntil = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    await upsertRecord('reminders', {
      ...r,
      status: 'snoozed' as ReminderStatus,
      snoozed_until: snoozedUntil,
    });
  };

  const handleToggleBrowserNotifications = async () => {
    if (preferences.browser_notifications_enabled) {
      updatePreferences({ browser_notifications_enabled: false });
      setNotifFeedback('Browser notifications paused. In-app notifications remain active.');
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    if (perm === 'granted') {
      updatePreferences({ browser_notifications_enabled: true });
      setNotifFeedback('Browser notifications enabled while the app is open.');
    } else if (perm === 'denied') {
      updatePreferences({ browser_notifications_enabled: false });
      setNotifFeedback('Browser notification permission is blocked in your browser settings.');
    } else {
      updatePreferences({ browser_notifications_enabled: false });
      setNotifFeedback('Browser notifications are not supported or permission was dismissed.');
    }
  };

  return (
    <div className="space-y-5 sb-fade-in">
      <PageHeader
        title="Reminders"
        description={`Timezone: ${preferences.timezone}. Schedules are stored locally in IndexedDB with missed-reminder detection on reopen.`}
        actions={
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> New Reminder
          </Button>
        }
      />

      {/* Honest Local-First Limitation Banner */}
      <Card className="flex flex-wrap items-start justify-between gap-3 p-3.5">
        <div className="flex items-start gap-2.5 text-[12.5px]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <div>
            <p className="font-medium text-[var(--text)]">
              Local reminders active (no server push)
            </p>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              {notifFeedback || notifStatus.backgroundDisclaimer}
            </p>
          </div>
        </div>
        {notifStatus.supported && (
          <Button variant="outline" size="sm" onClick={() => void handleToggleBrowserNotifications()}>
            {preferences.browser_notifications_enabled && notifStatus.permission === 'granted'
              ? 'Disable Browser Alerts'
              : 'Enable Browser Alerts'}
          </Button>
        )}
      </Card>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1">
        {(['upcoming', 'missed', 'completed', 'history'] as ReminderTab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors',
              tab === t
                ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
            )}
          >
            {t}
            {t === 'missed' && missedCount > 0 && (
              <span className="rounded bg-[var(--danger)] px-1 text-[10px] text-white">
                {missedCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'history' ? (
        <Card className="divide-y divide-[var(--border)]">
          {notifications.filter((n) => !n.deleted_at).length === 0 ? (
            <p className="p-8 text-center text-xs text-[var(--text-muted)]">No notification history yet.</p>
          ) : (
            notifications
              .filter((n) => !n.deleted_at)
              .map((n) => (
                <div key={n.id} className="flex items-start justify-between gap-3 p-3.5 text-[13px]">
                  <div>
                    <p className="font-medium text-[var(--text)]">{n.title}</p>
                    {n.body && <p className="text-xs text-[var(--text-muted)]">{n.body}</p>}
                  </div>
                  <div className="text-right text-[11px] text-[var(--text-muted)]">
                    <Badge>{n.channel}</Badge>
                    <p className="mt-1">
                      {formatDateTimePref(
                        n.created_at,
                        preferences.date_format,
                        preferences.time_format,
                        preferences.timezone
                      )}
                    </p>
                  </div>
                </div>
              ))
          )}
        </Card>
      ) : filteredReminders.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={`No ${tab} reminders`}
          description="Schedule one-time or recurring reminders, or link them directly to tasks."
          action={
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Schedule Reminder
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filteredReminders.map((r) => {
            const linkedTask = r.task_id ? tasks.find((t) => t.id === r.task_id) : null;
            return (
              <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13.5px] font-medium text-[var(--text)]">{r.title}</p>
                    <Badge
                      variant={
                        r.status === 'completed'
                          ? 'success'
                          : r.status === 'missed'
                            ? 'danger'
                            : r.status === 'snoozed'
                              ? 'warning'
                              : 'neutral'
                      }
                    >
                      {r.status}
                    </Badge>
                    {r.recurrence_rule && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                        <Repeat className="h-3 w-3" /> {describeRecurrence(r.recurrence_rule)}
                      </span>
                    )}
                  </div>
                  {r.notes && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{r.notes}</p>}
                  <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">
                    <Clock className="mr-1 inline h-3 w-3" />
                    {formatDateTimePref(
                      r.status === 'snoozed' && r.snoozed_until ? r.snoozed_until : r.remind_at,
                      preferences.date_format,
                      preferences.time_format,
                      preferences.timezone
                    )}
                    {linkedTask ? ` · Task: ${linkedTask.title}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {r.status !== 'completed' && (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => void snoozeReminder(r, 15)}>
                        +15m
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void snoozeReminder(r, 60)}>
                        +1h
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void snoozeReminder(r, 1440)}>
                        +1d
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void upsertRecord('reminders', { ...r, status: 'completed' })}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Done
                      </Button>
                    </>
                  )}
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() => void softDeleteRecord('reminders', r.id)}
                    aria-label="Delete reminder"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Reminder" size="md">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Title</label>
            <Input
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Submit OS lab report"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Notes (optional)</label>
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Extra context…"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Date & Time</label>
              <Input
                type="datetime-local"
                required
                value={remindAt}
                onChange={(e) => setRemindAt(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Repeat</label>
              <Select
                className="w-full"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as 'none' | RecurrenceFrequency)}
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Link to Task (optional)</label>
            <Select className="w-full" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">Standalone reminder</option>
              {tasks
                .filter((t) => !t.deleted_at && t.status !== 'done')
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!title.trim()}>
              Save Reminder
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
