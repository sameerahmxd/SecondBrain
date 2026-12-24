import Dexie, { type Table } from 'dexie';
import type {
  AppMetadata,
  AppNotification,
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
} from '../types/models';

export const DB_NAME = 'SecondBrainLocalDB';
export const CURRENT_DB_SCHEMA_VERSION = 2;

export const ALL_ENTITY_TABLES: StoreTableName[] = [
  'notes',
  'folders',
  'tags',
  'tasks',
  'subtasks',
  'reminders',
  'events',
  'goals',
  'milestones',
  'learning_paths',
  'learning_topics',
  'study_sessions',
  'focus_sessions',
  'journal_entries',
  'resources',
  'inbox_items',
  'notifications',
];

/**
 * SecondBrainLocalDB — versioned, non-destructive Dexie.js IndexedDB database.
 *
 * Schema Migration Guidelines:
 * - NEVER remove or rename an existing version() block.
 * - Always add a new version(N + 1).stores({...}).upgrade(async (tx) => { ... })
 *   so users upgrading across Vercel deployments keep 100% of their local data.
 */
export class SecondBrainDB extends Dexie {
  notes!: Table<Note, string>;
  folders!: Table<Folder, string>;
  tags!: Table<TagItem, string>;
  tasks!: Table<Task, string>;
  subtasks!: Table<Subtask, string>;
  reminders!: Table<Reminder, string>;
  events!: Table<CalendarEvent, string>;
  goals!: Table<Goal, string>;
  milestones!: Table<Milestone, string>;
  learning_paths!: Table<LearningPath, string>;
  learning_topics!: Table<LearningTopic, string>;
  study_sessions!: Table<StudySession, string>;
  focus_sessions!: Table<FocusSession, string>;
  journal_entries!: Table<JournalEntry, string>;
  resources!: Table<Resource, string>;
  inbox_items!: Table<InboxItem, string>;
  notifications!: Table<AppNotification, string>;
  metadata!: Table<AppMetadata, string>;

  constructor(name = DB_NAME) {
    super(name);

    // Version 1: Initial normalized local-first object stores
    this.version(1).stores({
      notes: 'id, folder_id, is_pinned, is_favorite, is_archived, updated_at, deleted_at, *tags',
      folders: 'id, scope, parent_id, sort_order, updated_at, deleted_at',
      tags: 'id, &name, updated_at, deleted_at',
      tasks: 'id, status, priority, due_date, goal_id, sort_order, updated_at, deleted_at',
      subtasks: 'id, task_id, sort_order, updated_at, deleted_at',
      reminders: 'id, status, remind_at, task_id, updated_at, deleted_at',
      events: 'id, start_at, end_at, category, updated_at, deleted_at',
      goals: 'id, timeframe, status, target_date, updated_at, deleted_at',
      milestones: 'id, goal_id, sort_order, updated_at, deleted_at',
      learning_paths: 'id, status, subject, updated_at, deleted_at',
      learning_topics: 'id, path_id, parent_id, is_completed, sort_order, updated_at, deleted_at',
      study_sessions: 'id, path_id, topic_id, session_date, updated_at, deleted_at',
      focus_sessions: 'id, mode, task_id, started_at, completed, updated_at, deleted_at',
      journal_entries: 'id, entry_date, updated_at, deleted_at, *tags',
      resources: 'id, folder_id, type, reading_status, is_favorite, updated_at, deleted_at, *tags',
      inbox_items: 'id, processed_at, created_at, updated_at, deleted_at',
      notifications: 'id, reminder_id, status, created_at, updated_at, deleted_at',
    });

    // Version 2: Non-destructive upgrade adding `metadata` store for schema tracking
    // and last-opened timestamps (used for missed-reminder detection on reopen).
    this.version(2)
      .stores({
        notes: 'id, folder_id, is_pinned, is_favorite, is_archived, updated_at, deleted_at, *tags',
        folders: 'id, scope, parent_id, sort_order, updated_at, deleted_at',
        tags: 'id, &name, updated_at, deleted_at',
        tasks: 'id, status, priority, due_date, goal_id, sort_order, updated_at, deleted_at',
        subtasks: 'id, task_id, sort_order, updated_at, deleted_at',
        reminders: 'id, status, remind_at, task_id, updated_at, deleted_at',
        events: 'id, start_at, end_at, category, updated_at, deleted_at',
        goals: 'id, timeframe, status, target_date, updated_at, deleted_at',
        milestones: 'id, goal_id, sort_order, updated_at, deleted_at',
        learning_paths: 'id, status, subject, updated_at, deleted_at',
        learning_topics: 'id, path_id, parent_id, is_completed, sort_order, updated_at, deleted_at',
        study_sessions: 'id, path_id, topic_id, session_date, updated_at, deleted_at',
        focus_sessions: 'id, mode, task_id, started_at, completed, updated_at, deleted_at',
        journal_entries: 'id, entry_date, updated_at, deleted_at, *tags',
        resources: 'id, folder_id, type, reading_status, is_favorite, updated_at, deleted_at, *tags',
        inbox_items: 'id, processed_at, created_at, updated_at, deleted_at',
        notifications: 'id, reminder_id, status, created_at, updated_at, deleted_at',
        metadata: 'key, updated_at',
      })
      .upgrade(async (tx) => {
        await tx.table('metadata').put({
          key: 'schema_version',
          value: String(CURRENT_DB_SCHEMA_VERSION),
          updated_at: new Date().toISOString(),
        });
      });
  }
}

export const db = new SecondBrainDB();

export function getTable(name: StoreTableName): Table<Record<string, unknown>, string> {
  return db.table(name) as Table<Record<string, unknown>, string>;
}

export async function dbGetAll<T>(table: StoreTableName): Promise<T[]> {
  return (await getTable(table).toArray()) as unknown as T[];
}

export async function dbPut<T extends { id: string }>(table: StoreTableName, record: T): Promise<void> {
  await getTable(table).put(record as unknown as Record<string, unknown>);
}

export async function dbBulkPut<T extends { id: string }>(table: StoreTableName, records: T[]): Promise<void> {
  if (records.length === 0) return;
  await getTable(table).bulkPut(records as unknown as Array<Record<string, unknown>>);
}

export async function dbDelete(table: StoreTableName, id: string): Promise<void> {
  await getTable(table).delete(id);
}

export async function dbGetMeta(key: string): Promise<string | null> {
  const row = await db.metadata.get(key);
  return row?.value ?? null;
}

export async function dbSetMeta(key: string, value: string): Promise<void> {
  await db.metadata.put({
    key,
    value,
    updated_at: new Date().toISOString(),
  });
}

export async function dbCountAllRecords(): Promise<number> {
  let total = 0;
  for (const table of ALL_ENTITY_TABLES) {
    total += await getTable(table).count();
  }
  return total;
}

export async function dbClearAllUserData(): Promise<void> {
  await db.transaction(
    'rw',
    ALL_ENTITY_TABLES.map((t) => getTable(t)),
    async () => {
      for (const table of ALL_ENTITY_TABLES) {
        await getTable(table).clear();
      }
    }
  );
}

/**
 * Non-destructive one-time migration helper for users upgrading from an earlier
 * v1 `idb` database (`secondbrain_db`). Never deletes the legacy DB.
 */
export async function migrateFromLegacyIdbIfNeeded(): Promise<number> {
  if (typeof indexedDB === 'undefined') return 0;
  const alreadyMigrated = await dbGetMeta('legacy_idb_migrated');
  if (alreadyMigrated === 'true') return 0;

  const existingCount = await dbCountAllRecords();
  if (existingCount > 0) {
    await dbSetMeta('legacy_idb_migrated', 'true');
    return 0;
  }

  let migrated = 0;
  try {
    const legacyList =
      typeof indexedDB.databases === 'function' ? await indexedDB.databases() : [];
    const hasLegacy = legacyList.some((info) => info.name === 'secondbrain_db');
    if (!hasLegacy) {
      await dbSetMeta('legacy_idb_migrated', 'true');
      return 0;
    }

    const legacyDb = new Dexie('secondbrain_db');
    await legacyDb.open();
    for (const tableName of ALL_ENTITY_TABLES) {
      if (legacyDb.tables.some((t) => t.name === tableName)) {
        const rows = await legacyDb.table(tableName).toArray();
        if (rows.length > 0) {
          const cleaned = rows.map((raw) => {
            const copy = { ...(raw as Record<string, unknown>) };
            delete copy.user_id;
            delete copy.sync_status;
            return copy;
          });
          await getTable(tableName).bulkPut(cleaned);
          migrated += cleaned.length;
        }
      }
    }
    legacyDb.close();
  } catch {
    // Legacy database absent or unreadable — proceed cleanly with Dexie DB
  }

  await dbSetMeta('legacy_idb_migrated', 'true');
  return migrated;
}
