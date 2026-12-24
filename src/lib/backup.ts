import { ALL_ENTITY_TABLES, CURRENT_DB_SCHEMA_VERSION, db, getTable } from '../db';
import type { BaseEntity, StoreTableName, UserPreferences } from '../types/models';
import {
  defaultPreferences,
  loadPreferencesFromLocalStorage,
  savePreferencesToLocalStorage,
} from './preferences';

export const BACKUP_FORMAT_VERSION = 2;

export interface SecondBrainBackupEnvelope {
  app: 'SecondBrain';
  formatVersion: number;
  dbSchemaVersion: number;
  exportedAt: string;
  preferences?: Partial<UserPreferences>;
  data: Partial<Record<StoreTableName, Array<Record<string, unknown>>>>;
}

export interface BackupValidationResult {
  valid: boolean;
  error: string | null;
  warnings: string[];
  envelope: SecondBrainBackupEnvelope | null;
  counts: Partial<Record<StoreTableName, number>>;
  totalRecords: number;
  hasPreferences: boolean;
}

export type RestoreMode = 'merge' | 'replace';

export interface RestoreSummary {
  mode: RestoreMode;
  inserted: number;
  updated: number;
  skipped: number;
  totalProcessed: number;
  preferencesRestored: boolean;
}

export async function buildFullBackupJson(): Promise<string> {
  const data: Partial<Record<StoreTableName, Array<Record<string, unknown>>>> = {};
  for (const table of ALL_ENTITY_TABLES) {
    data[table] = await getTable(table).toArray();
  }

  const envelope: SecondBrainBackupEnvelope = {
    app: 'SecondBrain',
    formatVersion: BACKUP_FORMAT_VERSION,
    dbSchemaVersion: CURRENT_DB_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    preferences: loadPreferencesFromLocalStorage(),
    data,
  };

  return JSON.stringify(envelope, null, 2);
}

/**
 * Validates a backup JSON string strictly before modifying any IndexedDB records.
 * Supports both formatVersion 2 (`{ data: { ... } }`) and earlier flat v1 exports
 * (`{ app: "SecondBrain", notes: [...], tasks: [...] }`).
 */
export function validateBackupJson(rawText: string): BackupValidationResult {
  const emptyFail = (error: string): BackupValidationResult => ({
    valid: false,
    error,
    warnings: [],
    envelope: null,
    counts: {},
    totalRecords: 0,
    hasPreferences: false,
  });

  if (!rawText || !rawText.trim()) {
    return emptyFail('The selected file is empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return emptyFail('Invalid JSON syntax. Please select a valid SecondBrain backup file.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return emptyFail('Backup root must be a JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'SecondBrain') {
    return emptyFail('Unrecognized backup format (missing app: "SecondBrain").');
  }

  const formatVersion = Number(obj.formatVersion ?? obj.schema_version ?? 1);
  if (Number.isNaN(formatVersion) || formatVersion < 1) {
    return emptyFail('Invalid backup format version.');
  }

  const warnings: string[] = [];
  if (formatVersion > BACKUP_FORMAT_VERSION) {
    warnings.push(
      `This backup was created with a newer format (v${formatVersion}). Unknown fields will be ignored.`
    );
  }

  // Normalize v1 flat shape into v2 `data` map
  let sourceData: Record<string, unknown>;
  if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
    sourceData = obj.data as Record<string, unknown>;
  } else {
    sourceData = obj;
    warnings.push('Detected legacy flat v1 backup format; it will be migrated safely.');
  }

  const normalizedData: Partial<Record<StoreTableName, Array<Record<string, unknown>>>> = {};
  const counts: Partial<Record<StoreTableName, number>> = {};
  let totalRecords = 0;

  for (const table of ALL_ENTITY_TABLES) {
    const rawTable = sourceData[table];
    if (rawTable === undefined) continue;
    if (!Array.isArray(rawTable)) {
      return emptyFail(`Invalid table data: "${table}" must be an array.`);
    }

    const cleanRows: Array<Record<string, unknown>> = [];
    for (let i = 0; i < rawTable.length; i += 1) {
      const row = rawTable[i];
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        return emptyFail(`Invalid record at "${table}[${i}]": expected an object.`);
      }
      const record = { ...(row as Record<string, unknown>) };
      if (typeof record.id !== 'string' || !record.id.trim()) {
        return emptyFail(`Missing valid string "id" at "${table}[${i}]".`);
      }
      // Strip legacy cloud/sync fields if importing from an older v1 export
      delete record.user_id;
      delete record.sync_status;

      const now = new Date().toISOString();
      if (typeof record.created_at !== 'string') record.created_at = now;
      if (typeof record.updated_at !== 'string') record.updated_at = now;
      if (record.deleted_at === undefined) record.deleted_at = null;
      if (typeof record.version !== 'number') record.version = 1;

      cleanRows.push(record);
    }

    normalizedData[table] = cleanRows;
    counts[table] = cleanRows.length;
    totalRecords += cleanRows.length;
  }

  const hasPreferences = Boolean(
    obj.preferences && typeof obj.preferences === 'object' && !Array.isArray(obj.preferences)
  );

  if (totalRecords === 0 && !hasPreferences) {
    warnings.push('This backup contains no records.');
  }

  const envelope: SecondBrainBackupEnvelope = {
    app: 'SecondBrain',
    formatVersion,
    dbSchemaVersion: Number(obj.dbSchemaVersion ?? obj.schema_version ?? CURRENT_DB_SCHEMA_VERSION),
    exportedAt:
      typeof obj.exportedAt === 'string'
        ? obj.exportedAt
        : typeof obj.exported_at === 'string'
          ? obj.exported_at
          : new Date().toISOString(),
    preferences: hasPreferences ? (obj.preferences as Partial<UserPreferences>) : undefined,
    data: normalizedData,
  };

  return {
    valid: true,
    error: null,
    warnings,
    envelope,
    counts,
    totalRecords,
    hasPreferences,
  };
}

/**
 * Atomically restores a validated backup into Dexie.js.
 * - `merge`: inserts new records and updates existing ones only if the backup's `updated_at` is newer.
 * - `replace`: clears all tables inside the same read-write transaction before inserting backup rows.
 */
export async function applyValidatedBackup(
  envelope: SecondBrainBackupEnvelope,
  mode: RestoreMode,
  restorePreferences = true
): Promise<RestoreSummary> {
  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  await db.transaction(
    'rw',
    ALL_ENTITY_TABLES.map((t) => getTable(t)),
    async () => {
      if (mode === 'replace') {
        for (const table of ALL_ENTITY_TABLES) {
          await getTable(table).clear();
        }
        for (const table of ALL_ENTITY_TABLES) {
          const rows = envelope.data[table];
          if (!rows || rows.length === 0) continue;
          await getTable(table).bulkPut(rows);
          inserted += rows.length;
        }
      } else {
        for (const table of ALL_ENTITY_TABLES) {
          const rows = envelope.data[table];
          if (!rows || rows.length === 0) continue;
          const tbl = getTable(table);
          for (const row of rows) {
            const id = String(row.id);
            const existing = (await tbl.get(id)) as BaseEntity | undefined;
            if (!existing) {
              await tbl.put(row);
              inserted += 1;
            } else {
              const incomingTime = new Date(String(row.updated_at || 0)).getTime();
              const existingTime = new Date(existing.updated_at || 0).getTime();
              if (incomingTime > existingTime) {
                await tbl.put(row);
                updated += 1;
              } else {
                skipped += 1;
              }
            }
          }
        }
      }
    }
  );

  let preferencesRestored = false;
  if (restorePreferences && envelope.preferences) {
    const current = loadPreferencesFromLocalStorage();
    const mergedPrefs: UserPreferences = {
      ...defaultPreferences,
      ...(mode === 'replace' ? {} : current),
      ...envelope.preferences,
      // Keep the current backup timestamp valid
      last_backup_at: envelope.preferences.last_backup_at ?? current.last_backup_at,
      updated_at: new Date().toISOString(),
    };
    savePreferencesToLocalStorage(mergedPrefs);
    preferencesRestored = true;
  }

  return {
    mode,
    inserted,
    updated,
    skipped,
    totalProcessed: inserted + updated + skipped,
    preferencesRestored,
  };
}

export function isBackupOverdue(prefs: UserPreferences, recordCount: number): {
  overdue: boolean;
  daysSinceLastBackup: number | null;
} {
  if (prefs.backup_reminder_days <= 0 || recordCount === 0) {
    return { overdue: false, daysSinceLastBackup: null };
  }

  // Respect temporary dismissal for 24 hours
  if (prefs.backup_banner_dismissed_at) {
    const hoursSinceDismiss =
      (Date.now() - new Date(prefs.backup_banner_dismissed_at).getTime()) / (1000 * 60 * 60);
    if (hoursSinceDismiss < 24) {
      return { overdue: false, daysSinceLastBackup: null };
    }
  }

  if (!prefs.last_backup_at) {
    return { overdue: true, daysSinceLastBackup: null };
  }

  const days = (Date.now() - new Date(prefs.last_backup_at).getTime()) / (1000 * 60 * 60 * 24);
  return {
    overdue: days >= prefs.backup_reminder_days,
    daysSinceLastBackup: Math.floor(days),
  };
}
