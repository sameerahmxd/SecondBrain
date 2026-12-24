import { create } from 'zustand';
import {
  ALL_ENTITY_TABLES,
  CURRENT_DB_SCHEMA_VERSION,
  dbClearAllUserData,
  dbGetAll,
  dbPut,
  dbSetMeta,
  migrateFromLegacyIdbIfNeeded,
} from '../db';
import {
  clearPreferencesFromLocalStorage,
  defaultPreferences,
  loadPreferencesFromLocalStorage,
  savePreferencesToLocalStorage,
} from '../lib/preferences';
import { showLocalBrowserNotification } from '../lib/notifications';
import { requestPersistentStorage } from '../lib/storage';
import { createBaseFields, nowIso } from '../lib/utils';
import { getNextOccurrenceDate, getNextOccurrenceIso } from '../lib/recurrence';
import type {
  AppNotification,
  BaseEntity,
  CalendarEvent,
  FocusSession,
  Folder,
  Goal,
  InboxItem,
  JournalEntry,
  LearningPath,
  LearningTopic,
  Milestone,
  Note,
  Reminder,
  Resource,
  StoreTableName,
  StudySession,
  Subtask,
  TagItem,
  Task,
  UserPreferences,
} from '../types/models';

export interface WorkspaceStore {
  initialized: boolean;
  isOnline: boolean;
  dbSchemaVersion: number;
  missedRemindersOnReopen: number;
  preferences: UserPreferences;
  commandOpen: boolean;

  notes: Note[];
  folders: Folder[];
  tags: TagItem[];
  tasks: Task[];
  subtasks: Subtask[];
  reminders: Reminder[];
  events: CalendarEvent[];
  goals: Goal[];
  milestones: Milestone[];
  learning_paths: LearningPath[];
  learning_topics: LearningTopic[];
  study_sessions: StudySession[];
  focus_sessions: FocusSession[];
  journal_entries: JournalEntry[];
  resources: Resource[];
  inbox_items: InboxItem[];
  notifications: AppNotification[];

  initialize: () => Promise<void>;
  reloadAllFromDb: () => Promise<void>;
  setCommandOpen: (open: boolean) => void;
  setOnline: (online: boolean) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  clearMissedReopenBanner: () => void;

  upsertRecord: <T extends BaseEntity>(table: StoreTableName, record: T) => Promise<void>;
  createRecord: <T extends BaseEntity>(
    table: StoreTableName,
    fields: Omit<T, keyof BaseEntity>
  ) => Promise<T>;
  softDeleteRecord: (table: StoreTableName, id: string) => Promise<void>;
  restoreRecord: (table: StoreTableName, id: string) => Promise<void>;
  completeTaskWithRecurrence: (taskId: string) => Promise<void>;
  checkDueRemindersInApp: (isReopen?: boolean) => Promise<number>;
  clearLocalData: (resetPreferences?: boolean) => Promise<void>;
}

export function applyThemeToDom(prefs: UserPreferences) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark =
    prefs.theme === 'dark' ||
    (prefs.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', isDark);
  root.dataset.accent = prefs.accent || 'zinc';
}

async function hydrateAllTables(): Promise<Record<string, unknown[]>> {
  const entries = await Promise.all(
    ALL_ENTITY_TABLES.map(async (table) => [table, await dbGetAll(table)] as const)
  );
  const out: Record<string, unknown[]> = {};
  for (const [table, rows] of entries) {
    out[table] = rows;
  }
  return out;
}

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => ({
  initialized: false,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  dbSchemaVersion: CURRENT_DB_SCHEMA_VERSION,
  missedRemindersOnReopen: 0,
  preferences: defaultPreferences,
  commandOpen: false,

  notes: [],
  folders: [],
  tags: [],
  tasks: [],
  subtasks: [],
  reminders: [],
  events: [],
  goals: [],
  milestones: [],
  learning_paths: [],
  learning_topics: [],
  study_sessions: [],
  focus_sessions: [],
  journal_entries: [],
  resources: [],
  inbox_items: [],
  notifications: [],

  initialize: async () => {
    if (get().initialized) return;

    const prefs = loadPreferencesFromLocalStorage();
    applyThemeToDom(prefs);

    // Non-destructive one-time copy if legacy idb DB exists
    await migrateFromLegacyIdbIfNeeded();

    const hydrated = await hydrateAllTables();

    set({
      ...(hydrated as Partial<WorkspaceStore>),
      preferences: prefs,
      initialized: true,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    });

    // Request persistent storage gracefully (non-blocking)
    void requestPersistentStorage();

    // Detect due & missed reminders on reopen
    const missedCount = await get().checkDueRemindersInApp(true);
    if (missedCount > 0) {
      set({ missedRemindersOnReopen: missedCount });
    }

    await dbSetMeta('last_opened_at', nowIso());
  },

  reloadAllFromDb: async () => {
    const prefs = loadPreferencesFromLocalStorage();
    applyThemeToDom(prefs);
    const hydrated = await hydrateAllTables();
    set({
      ...(hydrated as Partial<WorkspaceStore>),
      preferences: prefs,
    });
  },

  setCommandOpen: (open) => set({ commandOpen: open }),
  setOnline: (online) => set({ isOnline: online }),
  clearMissedReopenBanner: () => set({ missedRemindersOnReopen: 0 }),

  updatePreferences: (patch) => {
    const next: UserPreferences = {
      ...get().preferences,
      ...patch,
      updated_at: nowIso(),
    };
    set({ preferences: next });
    applyThemeToDom(next);
    savePreferencesToLocalStorage(next);
  },

  upsertRecord: async (table, record) => {
    const next: BaseEntity = {
      ...record,
      updated_at: nowIso(),
      version: (record.version || 0) + 1,
    };

    const list = get()[table] as unknown as BaseEntity[];
    const exists = list.some((item) => item.id === next.id);
    const updatedList = exists
      ? list.map((item) => (item.id === next.id ? next : item))
      : [next, ...list];

    set({ [table]: updatedList } as Partial<WorkspaceStore>);
    await dbPut(table, next);
  },

  createRecord: async (table, fields) => {
    const base = createBaseFields();
    const record = { ...fields, ...base } as BaseEntity;
    const list = get()[table] as unknown as BaseEntity[];
    set({ [table]: [record, ...list] } as Partial<WorkspaceStore>);
    await dbPut(table, record);
    return record as unknown as never;
  },

  softDeleteRecord: async (table, id) => {
    const list = get()[table] as unknown as BaseEntity[];
    const target = list.find((item) => item.id === id);
    if (!target) return;
    await get().upsertRecord(table, {
      ...target,
      deleted_at: nowIso(),
    });
  },

  restoreRecord: async (table, id) => {
    const list = get()[table] as unknown as BaseEntity[];
    const target = list.find((item) => item.id === id);
    if (!target) return;
    await get().upsertRecord(table, {
      ...target,
      deleted_at: null,
    });
  },

  completeTaskWithRecurrence: async (taskId) => {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;
    const completing = task.status !== 'done';
    await get().upsertRecord('tasks', {
      ...task,
      status: completing ? 'done' : 'todo',
      completed_at: completing ? nowIso() : null,
    });

    if (completing && task.recurrence_rule && task.due_date) {
      const nextDate = getNextOccurrenceDate(task.due_date, task.recurrence_rule);
      if (nextDate) {
        await get().createRecord<Task>('tasks', {
          title: task.title,
          description: task.description,
          status: 'todo',
          priority: task.priority,
          category: task.category,
          tags: [...task.tags],
          due_date: nextDate,
          due_time: task.due_time,
          recurrence_rule: task.recurrence_rule,
          sort_order: task.sort_order,
          goal_id: task.goal_id,
          completed_at: null,
        });
      }
    }
  },

  checkDueRemindersInApp: async (isReopen = false) => {
    const now = Date.now();
    const reminders = get().reminders.filter((r) => !r.deleted_at);
    const existingNotifications = get().notifications;
    const browserNotifEnabled = get().preferences.browser_notifications_enabled;
    let missedDetected = 0;

    for (const r of reminders) {
      const triggerTime =
        r.status === 'snoozed' && r.snoozed_until
          ? new Date(r.snoozed_until).getTime()
          : r.status === 'pending'
            ? new Date(r.remind_at).getTime()
            : null;

      if (triggerTime === null || Number.isNaN(triggerTime) || triggerTime > now) continue;

      const isMissed = now - triggerTime > 2 * 60 * 1000 && isReopen;
      const recentlySent = r.last_sent_at && now - new Date(r.last_sent_at).getTime() < 55_000;
      const alreadyHasUnread = existingNotifications.some(
        (n) => !n.deleted_at && n.reminder_id === r.id && n.status === 'unread'
      );

      if (!recentlySent && !alreadyHasUnread) {
        const bodyText = isMissed
          ? `Missed reminder: ${r.notes || 'Due while the app was closed.'}`
          : r.notes || 'Reminder due now.';

        let channel: 'in_app' | 'browser' = 'in_app';
        if (browserNotifEnabled) {
          const sentBrowser = await showLocalBrowserNotification(
            r.title,
            bodyText,
            `reminder-${r.id}`
          );
          if (sentBrowser) channel = 'browser';
        }

        await get().createRecord<AppNotification>('notifications', {
          reminder_id: r.id,
          title: r.title,
          body: bodyText,
          channel,
          status: 'unread',
        });

        if (isMissed) missedDetected += 1;
      }

      if (r.recurrence_rule) {
        const nextIso = getNextOccurrenceIso(r.remind_at, r.recurrence_rule);
        await get().upsertRecord('reminders', {
          ...r,
          remind_at: nextIso || r.remind_at,
          status: nextIso ? 'pending' : isMissed ? 'missed' : 'sent',
          snoozed_until: null,
          last_sent_at: nowIso(),
          delivery_attempts: (r.delivery_attempts || 0) + 1,
        });
      } else {
        await get().upsertRecord('reminders', {
          ...r,
          status: isMissed || now - triggerTime > 60 * 60 * 1000 ? 'missed' : 'sent',
          snoozed_until: null,
          last_sent_at: nowIso(),
          delivery_attempts: (r.delivery_attempts || 0) + 1,
        });
      }
    }

    return missedDetected;
  },

  clearLocalData: async (resetPreferences = false) => {
    await dbClearAllUserData();
    let prefs = get().preferences;
    if (resetPreferences) {
      clearPreferencesFromLocalStorage();
      prefs = { ...defaultPreferences };
      applyThemeToDom(prefs);
    } else {
      prefs = { ...prefs, last_backup_at: null, backup_banner_dismissed_at: null };
      savePreferencesToLocalStorage(prefs);
    }

    set({
      notes: [],
      folders: [],
      tags: [],
      tasks: [],
      subtasks: [],
      reminders: [],
      events: [],
      goals: [],
      milestones: [],
      learning_paths: [],
      learning_topics: [],
      study_sessions: [],
      focus_sessions: [],
      journal_entries: [],
      resources: [],
      inbox_items: [],
      notifications: [],
      missedRemindersOnReopen: 0,
      preferences: prefs,
    });
  },
}));
