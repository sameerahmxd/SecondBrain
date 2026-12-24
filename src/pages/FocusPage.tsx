import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { Badge, Button, Card, Input, PageHeader, Select } from '../components/ui/primitives';
import { formatDatePref, formatDurationMinutes, formatTimePref, todayInTimezone } from '../lib/dates';
import { playCompletionChime } from '../lib/audio';
import { cn, nowIso } from '../lib/utils';
import type { FocusMode, FocusSession } from '../types/models';

export default function FocusPage() {
  const { focus_sessions, tasks, preferences, createRecord, updatePreferences } = useWorkspaceStore();

  const [mode, setMode] = useState<FocusMode>('focus');
  const [customMinutes, setCustomMinutes] = useState(preferences.focus_work_min);
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [distractionFree, setDistractionFree] = useState(false);

  const [isRunning, setIsRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(preferences.focus_work_min * 60);
  const endTimestampRef = useRef<number | null>(null);
  const sessionStartRef = useRef<string | null>(null);

  const getModeDuration = useCallback(
    (m: FocusMode) => {
      if (m === 'focus') return customMinutes;
      if (m === 'short_break') return preferences.focus_short_break_min;
      return preferences.focus_long_break_min;
    },
    [customMinutes, preferences.focus_short_break_min, preferences.focus_long_break_min]
  );

  const switchMode = (nextMode: FocusMode) => {
    setIsRunning(false);
    endTimestampRef.current = null;
    sessionStartRef.current = null;
    setMode(nextMode);
    const dur =
      nextMode === 'focus'
        ? customMinutes
        : nextMode === 'short_break'
          ? preferences.focus_short_break_min
          : preferences.focus_long_break_min;
    setSecondsLeft(dur * 60);
  };

  const finishSession = useCallback(async () => {
    setIsRunning(false);
    endTimestampRef.current = null;
    const durationMin = getModeDuration(mode);
    const startedAt = sessionStartRef.current || new Date(Date.now() - durationMin * 60_000).toISOString();
    sessionStartRef.current = null;

    if (preferences.sound_enabled) {
      playCompletionChime();
    }

    await createRecord<FocusSession>('focus_sessions', {
      mode,
      duration_min: durationMin,
      task_id: linkedTaskId || null,
      started_at: startedAt,
      ended_at: nowIso(),
      completed: true,
    });

    setSecondsLeft(durationMin * 60);
  }, [createRecord, getModeDuration, linkedTaskId, mode, preferences.sound_enabled]);

  // Accurate timestamp-based countdown (immune to background tab throttling)
  useEffect(() => {
    if (!isRunning) return;
    const tick = () => {
      if (!endTimestampRef.current) return;
      const remaining = Math.max(0, Math.round((endTimestampRef.current - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        void finishSession();
      }
    };
    const interval = setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [isRunning, finishSession]);

  const handleStartPause = () => {
    if (isRunning) {
      setIsRunning(false);
      if (endTimestampRef.current) {
        setSecondsLeft(Math.max(0, Math.round((endTimestampRef.current - Date.now()) / 1000)));
      }
      endTimestampRef.current = null;
    } else {
      if (!sessionStartRef.current) {
        sessionStartRef.current = nowIso();
      }
      endTimestampRef.current = Date.now() + secondsLeft * 1000;
      setIsRunning(true);
    }
  };

  const handleReset = () => {
    setIsRunning(false);
    endTimestampRef.current = null;
    sessionStartRef.current = null;
    setSecondsLeft(getModeDuration(mode) * 60);
  };

  const minutesDisplay = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secondsDisplay = String(secondsLeft % 60).padStart(2, '0');

  const today = todayInTimezone(preferences.timezone);
  const completedSessions = useMemo(
    () =>
      focus_sessions
        .filter((s) => !s.deleted_at && s.completed)
        .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()),
    [focus_sessions]
  );

  const todayFocusMin = completedSessions
    .filter((s) => s.mode === 'focus' && formatDatePref(s.started_at, 'YYYY-MM-DD', preferences.timezone) === today)
    .reduce((acc, s) => acc + s.duration_min, 0);

  const weekFocusMin = completedSessions
    .filter(
      (s) =>
        s.mode === 'focus' && Date.now() - new Date(s.started_at).getTime() < 7 * 24 * 60 * 60 * 1000
    )
    .reduce((acc, s) => acc + s.duration_min, 0);

  const totalSec = Math.max(1, getModeDuration(mode) * 60);
  const progressPct = Math.min(100, Math.max(0, ((totalSec - secondsLeft) / totalSec) * 100));

  return (
    <div className={cn('space-y-5 sb-fade-in', distractionFree && 'py-6')}>
      {!distractionFree && (
        <PageHeader
          title="Focus"
          description="Deep work timer with accurate background timing, task linking, and session history."
          actions={
            <Button variant="outline" size="sm" onClick={() => setDistractionFree(true)}>
              <Maximize2 className="h-3.5 w-3.5" /> Focus View
            </Button>
          }
        />
      )}

      <div className={cn('grid gap-4', distractionFree ? 'mx-auto max-w-xl grid-cols-1' : 'lg:grid-cols-3')}>
        <Card className={cn('flex flex-col items-center p-8 text-center', !distractionFree && 'lg:col-span-2')}>
          <div className="mb-6 flex flex-wrap justify-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
            {(
              [
                { id: 'focus', label: 'Focus' },
                { id: 'short_break', label: 'Short Break' },
                { id: 'long_break', label: 'Long Break' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => switchMode(item.id)}
                className={cn(
                  'rounded px-3 py-1 text-xs font-medium transition-colors',
                  mode === item.id
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div
            className="font-mono text-[68px] font-semibold tracking-tight text-[var(--text)] tabular-nums sm:text-[84px]"
            aria-live="off"
          >
            {minutesDisplay}:{secondsDisplay}
          </div>

          <div className="my-5 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center gap-2.5">
            <Button variant="primary" size="lg" onClick={handleStartPause} className="min-w-[120px]">
              {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {isRunning ? 'Pause' : 'Start'}
            </Button>
            <Button variant="outline" size="icon" onClick={handleReset} aria-label="Reset timer">
              <RotateCcw className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void updatePreferences({ sound_enabled: !preferences.sound_enabled })}
              aria-label={preferences.sound_enabled ? 'Mute completion chime' : 'Unmute completion chime'}
            >
              {preferences.sound_enabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </Button>
            {distractionFree && (
              <Button variant="ghost" size="icon" onClick={() => setDistractionFree(false)} aria-label="Exit focus view">
                <Minimize2 className="h-4 w-4" />
              </Button>
            )}
          </div>

          <div className="mt-7 grid w-full max-w-md gap-3 text-left sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Link to Task</label>
              <Select
                className="w-full"
                value={linkedTaskId}
                onChange={(e) => setLinkedTaskId(e.target.value)}
              >
                <option value="">No task linked</option>
                {tasks
                  .filter((t) => !t.deleted_at && t.status !== 'done')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Custom focus (min)</label>
              <Input
                type="number"
                min={1}
                max={180}
                disabled={isRunning}
                value={customMinutes}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(180, Number(e.target.value) || 25));
                  setCustomMinutes(val);
                  if (mode === 'focus' && !isRunning) setSecondsLeft(val * 60);
                }}
              />
            </div>
          </div>
        </Card>

        {!distractionFree && (
          <div className="space-y-4">
            <Card className="p-4">
              <h3 className="mb-3 text-[13.5px] font-semibold">Focus Stats</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">Today</p>
                  <p className="mt-0.5 text-[18px] font-semibold">{formatDurationMinutes(todayFocusMin)}</p>
                </div>
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3">
                  <p className="text-[11px] text-[var(--text-muted)]">Last 7 days</p>
                  <p className="mt-0.5 text-[18px] font-semibold">{formatDurationMinutes(weekFocusMin)}</p>
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <h3 className="mb-3 text-[13.5px] font-semibold">Recent Sessions</h3>
              {completedSessions.length === 0 ? (
                <p className="py-5 text-center text-xs text-[var(--text-muted)]">
                  Complete a session to build your history.
                </p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {completedSessions.slice(0, 15).map((s) => {
                    const task = s.task_id ? tasks.find((t) => t.id === s.task_id) : null;
                    return (
                      <div
                        key={s.id}
                        className="flex items-center justify-between border-b border-[var(--border)] pb-2 text-[12px] last:border-b-0"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Badge>{s.mode.replace('_', ' ')}</Badge>
                            <span className="font-medium text-[var(--text)]">{s.duration_min}m</span>
                          </div>
                          {task && <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{task.title}</p>}
                        </div>
                        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                          {formatTimePref(s.started_at, preferences.time_format, preferences.timezone)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
