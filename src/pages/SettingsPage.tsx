import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Download,
  HardDrive,
  Shield,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  PageHeader,
  Select,
} from '../components/ui/primitives';
import { formatDateTimePref, getTimezoneList } from '../lib/dates';
import {
  applyValidatedBackup,
  buildFullBackupJson,
  validateBackupJson,
  type BackupValidationResult,
  type RestoreMode,
} from '../lib/backup';
import {
  formatBytes,
  getStorageStatus,
  requestPersistentStorage,
  type StorageStatus,
} from '../lib/storage';
import {
  getBrowserNotificationStatus,
  requestBrowserNotificationPermission,
} from '../lib/notifications';
import { downloadFile, escapeCsv, nowIso } from '../lib/utils';
import type { AccentVariant, DateFormatOption, ThemeMode, TimeFormatOption } from '../types/models';

const DASHBOARD_WIDGETS = [
  { id: 'quick_capture', label: 'Quick-capture input' },
  { id: 'stats', label: 'Daily KPI row' },
  { id: 'today_tasks', label: "Today's tasks" },
  { id: 'upcoming_reminders', label: 'Upcoming reminders' },
  { id: 'upcoming_events', label: 'Upcoming events' },
  { id: 'recent_notes', label: 'Recently edited notes' },
  { id: 'active_goals', label: 'Active goals' },
  { id: 'weekly_summary', label: 'Weekly productivity summary' },
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function SettingsPage() {
  const {
    preferences,
    dbSchemaVersion,
    tasks,
    updatePreferences,
    reloadAllFromDb,
    clearLocalData,
  } = useWorkspaceStore();

  const [nameDraft, setNameDraft] = useState(preferences.display_name);
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // Backup & Restore state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupFeedback, setBackupFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [validationResult, setValidationResult] = useState<BackupValidationResult | null>(null);
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [restorePrefs, setRestorePrefs] = useState(true);
  const [confirmReplaceChecked, setConfirmReplaceChecked] = useState(false);
  const [restoring, setRestoring] = useState(false);

  // Clear Data state
  const [confirmClear, setConfirmClear] = useState(false);
  const [alsoResetPrefs, setAlsoResetPrefs] = useState(false);

  const timezones = useMemo(() => getTimezoneList(), []);
  const notifStatus = getBrowserNotificationStatus();

  useEffect(() => {
    void getStorageStatus().then(setStorageStatus);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const handleRequestPersist = async () => {
    await requestPersistentStorage();
    const updated = await getStorageStatus();
    setStorageStatus(updated);
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const handleExportJson = async () => {
    try {
      const json = await buildFullBackupJson();
      downloadFile(
        `secondbrain-backup-${new Date().toISOString().slice(0, 10)}.json`,
        json,
        'application/json'
      );
      updatePreferences({ last_backup_at: nowIso(), backup_banner_dismissed_at: null });
      setBackupFeedback({ kind: 'ok', text: 'Full JSON backup exported successfully.' });
    } catch {
      setBackupFeedback({ kind: 'err', text: 'Failed to export backup.' });
    }
  };

  const handleExportTasksCsv = () => {
    const header = ['Title', 'Status', 'Priority', 'Category', 'Due Date', 'Due Time', 'Completed At'];
    const rows = tasks
      .filter((t) => !t.deleted_at)
      .map((t) =>
        [t.title, t.status, t.priority, t.category, t.due_date || '', t.due_time || '', t.completed_at || '']
          .map(escapeCsv)
          .join(',')
      );
    downloadFile(
      `secondbrain-tasks-${new Date().toISOString().slice(0, 10)}.csv`,
      [header.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupFeedback(null);
    const text = await file.text();
    const result = validateBackupJson(text);
    setValidationResult(result);
    setRestoreMode('merge');
    setRestorePrefs(result.hasPreferences);
    setConfirmReplaceChecked(false);
    setRestoreModalOpen(true);
  };

  const handleConfirmRestore = async () => {
    if (!validationResult?.valid || !validationResult.envelope) return;
    if (restoreMode === 'replace' && !confirmReplaceChecked) return;

    setRestoring(true);
    try {
      const summary = await applyValidatedBackup(
        validationResult.envelope,
        restoreMode,
        restorePrefs
      );
      await reloadAllFromDb();
      setRestoreModalOpen(false);
      setBackupFeedback({
        kind: 'ok',
        text: `Restore complete (${summary.mode}): ${summary.inserted} added, ${summary.updated} updated, ${summary.skipped} skipped.`,
      });
      setStorageStatus(await getStorageStatus());
    } catch (err) {
      setBackupFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Restore failed — existing data was untouched.',
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleToggleBrowserNotif = async () => {
    if (preferences.browser_notifications_enabled) {
      updatePreferences({ browser_notifications_enabled: false });
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    updatePreferences({ browser_notifications_enabled: perm === 'granted' });
  };

  const toggleDashboardWidget = (id: string) => {
    const current = preferences.dashboard_sections;
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    updatePreferences({ dashboard_sections: next });
  };

  return (
    <div className="max-w-3xl space-y-5 sb-fade-in">
      <PageHeader
        title="Settings"
        description="Local preferences, Dexie.js IndexedDB storage, validated JSON backups, and PWA options."
      />

      {/* Profile (Local Display Name) */}
      <Card className="p-4 space-y-3">
        <h2 className="text-[14px] font-semibold">Workspace Name</h2>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[200px]">
            <label className="mb-1 block text-xs text-[var(--text-muted)]">
              Display name (used in Home greeting, stored in LocalStorage)
            </label>
            <Input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Optional name"
            />
          </div>
          <Button
            variant="primary"
            onClick={() => updatePreferences({ display_name: nameDraft.trim() })}
          >
            Save Name
          </Button>
        </div>
      </Card>

      {/* Appearance */}
      <Card className="p-4 space-y-3">
        <h2 className="text-[14px] font-semibold">Appearance</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Theme</label>
            <Select
              className="w-full"
              value={preferences.theme}
              onChange={(e) => updatePreferences({ theme: e.target.value as ThemeMode })}
            >
              <option value="system">System default</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Accent tone</label>
            <Select
              className="w-full"
              value={preferences.accent}
              onChange={(e) => updatePreferences({ accent: e.target.value as AccentVariant })}
            >
              <option value="zinc">Zinc (Monochrome)</option>
              <option value="slate">Slate</option>
              <option value="neutral">Neutral</option>
              <option value="stone">Stone</option>
              <option value="blue">Muted Blue</option>
            </Select>
          </div>
        </div>
      </Card>

      {/* Localization */}
      <Card className="p-4 space-y-3">
        <h2 className="text-[14px] font-semibold">Date, Time & Timezone</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Timezone</label>
            <Select
              className="w-full"
              value={preferences.timezone}
              onChange={(e) => updatePreferences({ timezone: e.target.value })}
            >
              {timezones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Date format</label>
            <Select
              className="w-full"
              value={preferences.date_format}
              onChange={(e) => updatePreferences({ date_format: e.target.value as DateFormatOption })}
            >
              <option value="DD MMM YYYY">24 Dec 2026</option>
              <option value="YYYY-MM-DD">2026-12-24</option>
              <option value="DD/MM/YYYY">24/12/2026</option>
              <option value="MM/DD/YYYY">12/24/2026</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Time format</label>
            <Select
              className="w-full"
              value={preferences.time_format}
              onChange={(e) => updatePreferences({ time_format: e.target.value as TimeFormatOption })}
            >
              <option value="12h">12-hour (2:30 PM)</option>
              <option value="24h">24-hour (14:30)</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">First day of week</label>
            <Select
              className="w-full"
              value={preferences.first_day_of_week}
              onChange={(e) =>
                updatePreferences({ first_day_of_week: Number(e.target.value) as 0 | 1 })
              }
            >
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
            </Select>
          </div>
        </div>
      </Card>

      {/* Focus defaults */}
      <Card className="p-4 space-y-3">
        <h2 className="text-[14px] font-semibold">Focus Timer Defaults</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Focus (min)</label>
            <Input
              type="number"
              min={1}
              max={180}
              value={preferences.focus_work_min}
              onChange={(e) =>
                updatePreferences({ focus_work_min: Math.max(1, Number(e.target.value) || 25) })
              }
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Short break (min)</label>
            <Input
              type="number"
              min={1}
              max={60}
              value={preferences.focus_short_break_min}
              onChange={(e) =>
                updatePreferences({ focus_short_break_min: Math.max(1, Number(e.target.value) || 5) })
              }
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Long break (min)</label>
            <Input
              type="number"
              min={1}
              max={90}
              value={preferences.focus_long_break_min}
              onChange={(e) =>
                updatePreferences({ focus_long_break_min: Math.max(1, Number(e.target.value) || 15) })
              }
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={preferences.sound_enabled}
            onChange={(e) => updatePreferences({ sound_enabled: e.target.checked })}
          />
          Play subtle completion chime when a focus timer finishes
        </label>
      </Card>

      {/* Dashboard Customization */}
      <Card className="p-4 space-y-3">
        <h2 className="text-[14px] font-semibold">Dashboard Sections</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {DASHBOARD_WIDGETS.map((w) => (
            <label key={w.id} className="flex cursor-pointer items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={preferences.dashboard_sections.includes(w.id)}
                onChange={() => toggleDashboardWidget(w.id)}
              />
              {w.label}
            </label>
          ))}
        </div>
      </Card>

      {/* Backup & Restore */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold">
            <Download className="h-4 w-4" /> Backup & Restore
          </h2>
          <Badge variant="neutral">
            {preferences.last_backup_at
              ? `Last backup: ${formatDateTimePref(
                  preferences.last_backup_at,
                  preferences.date_format,
                  preferences.time_format,
                  preferences.timezone
                )}`
              : 'Never backed up'}
          </Badge>
        </div>

        <p className="text-[12.5px] text-[var(--text-muted)]">
          All notes, tasks, reminders, calendar events, goals, learning roadmaps, journal entries,
          resources, and focus sessions stay on this device. Export JSON backups regularly to prevent
          browser-data loss or move between devices.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={() => void handleExportJson()}>
            <Download className="h-3.5 w-3.5" /> Export Backup (JSON)
          </Button>
          <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" /> Restore from JSON
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportTasksCsv}>
            <Download className="h-3.5 w-3.5" /> Export Tasks (CSV)
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileSelected(e)}
            className="hidden"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="text-[var(--text-muted)]">Backup reminder cadence:</span>
          <Select
            className="h-7 text-xs"
            value={preferences.backup_reminder_days}
            onChange={(e) => updatePreferences({ backup_reminder_days: Number(e.target.value) })}
          >
            <option value={0}>Off</option>
            <option value={3}>Every 3 days</option>
            <option value={7}>Every 7 days</option>
            <option value={14}>Every 14 days</option>
            <option value={30}>Every 30 days</option>
          </Select>
        </div>

        {backupFeedback && (
          <p
            className={
              backupFeedback.kind === 'ok'
                ? 'flex items-center gap-1.5 text-xs text-[var(--success)]'
                : 'flex items-center gap-1.5 text-xs text-[var(--danger)]'
            }
          >
            {backupFeedback.kind === 'ok' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            {backupFeedback.text}
          </p>
        )}
      </Card>

      {/* Local Storage & PWA */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold">
            <HardDrive className="h-4 w-4" /> On-Device Storage & PWA
          </h2>
          <Badge variant={storageStatus?.isPersisted ? 'success' : 'neutral'}>
            {storageStatus?.isPersisted ? 'Persistent Storage' : 'Standard Browser Storage'}
          </Badge>
        </div>

        <div className="grid gap-2 text-[12.5px] text-[var(--text-secondary)] sm:grid-cols-2">
          <p>
            Database: <strong>IndexedDB (Dexie.js v{dbSchemaVersion})</strong>
          </p>
          <p>
            Estimated usage:{' '}
            <strong>
              {formatBytes(storageStatus?.usageBytes ?? null)}
              {storageStatus?.quotaBytes ? ` / ${formatBytes(storageStatus.quotaBytes)}` : ''}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {storageStatus?.persistSupported && !storageStatus.isPersisted && (
            <Button variant="outline" size="sm" onClick={() => void handleRequestPersist()}>
              <Shield className="h-3.5 w-3.5" /> Request Persistent Storage
            </Button>
          )}
          {installPrompt && (
            <Button variant="secondary" size="sm" onClick={() => void handleInstallPwa()}>
              <Smartphone className="h-3.5 w-3.5" /> Install SecondBrain App
            </Button>
          )}
        </div>
        <p className="text-[11.5px] text-[var(--text-muted)]">
          Schema upgrades are non-destructive across app updates. User data is never intentionally
          cleared when deploying a new version.
        </p>
      </Card>

      {/* Notifications */}
      <Card className="p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold">
            <Bell className="h-4 w-4" /> Local Notifications
          </h2>
          {notifStatus.supported && (
            <Button variant="outline" size="sm" onClick={() => void handleToggleBrowserNotif()}>
              {preferences.browser_notifications_enabled && notifStatus.permission === 'granted'
                ? 'Disable Browser Alerts'
                : 'Enable Browser Alerts'}
            </Button>
          )}
        </div>
        <p className="text-[12.5px] text-[var(--text-secondary)]">
          Browser permission: <strong>{notifStatus.permission}</strong>
        </p>
        <p className="text-[12px] text-[var(--text-muted)]">{notifStatus.backgroundDisclaimer}</p>
      </Card>

      {/* Clear Local Data */}
      <Card className="p-4 space-y-3">
        <h2 className="text-[14px] font-semibold text-[var(--danger)]">Reset Local Workspace</h2>
        <p className="text-[12px] text-[var(--text-muted)]">
          Permanently removes all notes, tasks, reminders, events, goals, learning logs, journals,
          resources, and focus history stored in IndexedDB. Export a JSON backup first.
        </p>
        {!confirmClear ? (
          <Button variant="danger" size="sm" onClick={() => setConfirmClear(true)}>
            <Trash2 className="h-3.5 w-3.5" /> Clear Local Data
          </Button>
        ) : (
          <div className="space-y-2.5 rounded-md border border-[var(--danger)]/30 bg-[var(--danger-bg)] p-3">
            <label className="flex items-center gap-2 text-xs text-[var(--danger)]">
              <input
                type="checkbox"
                checked={alsoResetPrefs}
                onChange={(e) => setAlsoResetPrefs(e.target.checked)}
              />
              Also reset LocalStorage preferences to defaults
            </label>
            <div className="flex gap-2">
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  await clearLocalData(alsoResetPrefs);
                  setConfirmClear(false);
                  setAlsoResetPrefs(false);
                  setBackupFeedback({ kind: 'ok', text: 'Local data cleared.' });
                }}
              >
                Confirm Permanent Wipe
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Restore Validation Modal */}
      <Modal
        open={restoreModalOpen}
        onClose={() => setRestoreModalOpen(false)}
        title="Restore Backup"
        size="md"
      >
        {validationResult && !validationResult.valid ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-md border border-[var(--danger)]/40 bg-[var(--danger-bg)] p-3 text-xs text-[var(--danger)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Validation Failed — No Data Changed</p>
                <p className="mt-0.5">{validationResult.error}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setRestoreModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          validationResult?.envelope && (
            <div className="space-y-4 text-[13px]">
              <div className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-3 text-xs">
                <p className="font-medium text-[var(--text)]">
                  Valid backup · {validationResult.totalRecords} total records
                </p>
                <p className="mt-0.5 text-[var(--text-muted)]">
                  Exported {formatDateTimePref(validationResult.envelope.exportedAt, preferences.date_format, preferences.time_format, preferences.timezone)} · format v{validationResult.envelope.formatVersion}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {Object.entries(validationResult.counts)
                    .filter(([, count]) => (count ?? 0) > 0)
                    .map(([table, count]) => (
                      <Badge key={table}>
                        {table.replace('_', ' ')}: {count}
                      </Badge>
                    ))}
                </div>
              </div>

              {validationResult.warnings.length > 0 && (
                <div className="space-y-1 rounded-md border border-[var(--warning)]/40 bg-[var(--warning-bg)] p-2.5 text-xs text-[var(--warning)]">
                  {validationResult.warnings.map((w) => (
                    <p key={w}>{w}</p>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--text)]">Restore Strategy</p>
                <label className="flex cursor-pointer items-start gap-2 rounded-md border border-[var(--border)] p-2.5">
                  <input
                    type="radio"
                    name="restore-mode"
                    checked={restoreMode === 'merge'}
                    onChange={() => {
                      setRestoreMode('merge');
                      setConfirmReplaceChecked(false);
                    }}
                    className="mt-0.5"
                  />
                  <div>
                    <p className="text-xs font-medium text-[var(--text)]">Merge (Recommended)</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Adds missing records and updates existing ones only if the backup copy is newer.
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2 rounded-md border border-[var(--border)] p-2.5">
                  <input
                    type="radio"
                    name="restore-mode"
                    checked={restoreMode === 'replace'}
                    onChange={() => setRestoreMode('replace')}
                    className="mt-0.5"
                  />
                  <div>
                    <p className="text-xs font-medium text-[var(--danger)]">Replace Everything</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Clears all current IndexedDB records before loading the backup inside an atomic transaction.
                    </p>
                  </div>
                </label>
              </div>

              {validationResult.hasPreferences && (
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={restorePrefs}
                    onChange={(e) => setRestorePrefs(e.target.checked)}
                  />
                  Restore workspace preferences (theme, timezone, focus defaults)
                </label>
              )}

              {restoreMode === 'replace' && (
                <label className="flex items-center gap-2 rounded-md border border-[var(--danger)]/40 bg-[var(--danger-bg)] p-2.5 text-xs text-[var(--danger)]">
                  <input
                    type="checkbox"
                    checked={confirmReplaceChecked}
                    onChange={(e) => setConfirmReplaceChecked(e.target.checked)}
                  />
                  I understand this will replace all existing data on this device.
                </label>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button variant="ghost" onClick={() => setRestoreModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant={restoreMode === 'replace' ? 'danger' : 'primary'}
                  disabled={restoring || (restoreMode === 'replace' && !confirmReplaceChecked)}
                  onClick={() => void handleConfirmRestore()}
                >
                  {restoring ? 'Restoring…' : restoreMode === 'replace' ? 'Replace Data' : 'Merge Backup'}
                </Button>
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
