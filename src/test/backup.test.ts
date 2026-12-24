import { beforeEach, describe, expect, it } from 'vitest';
import { dbClearAllUserData, dbGetAll, dbPut } from '../db';
import {
  applyValidatedBackup,
  buildFullBackupJson,
  isBackupOverdue,
  validateBackupJson,
} from '../lib/backup';
import { clearPreferencesFromLocalStorage, defaultPreferences } from '../lib/preferences';
import { createBaseFields } from '../lib/utils';
import type { Note, Task } from '../types/models';

describe('JSON Backup & Restore engine', () => {
  beforeEach(async () => {
    await dbClearAllUserData();
    clearPreferencesFromLocalStorage();
  });

  it('rejects invalid JSON, wrong app signature, and records without IDs', () => {
    expect(validateBackupJson('{bad json').valid).toBe(false);
    expect(validateBackupJson(JSON.stringify({ app: 'OtherApp', data: {} })).valid).toBe(false);
    expect(
      validateBackupJson(JSON.stringify({ app: 'SecondBrain', data: { notes: 'not-an-array' } })).valid
    ).toBe(false);
    expect(
      validateBackupJson(JSON.stringify({ app: 'SecondBrain', data: { notes: [{ title: 'No ID' }] } })).valid
    ).toBe(false);
  });

  it('exports valid v2 backup and supports atomic merge & replace restores', async () => {
    const existingNote: Note = {
      ...createBaseFields(),
      id: 'n-1',
      updated_at: '2026-12-20T00:00:00.000Z',
      folder_id: null,
      title: 'Original Title',
      content_json: null,
      content_text: 'Original',
      content_markdown: 'Original',
      word_count: 1,
      is_pinned: false,
      is_favorite: false,
      is_archived: false,
      tags: [],
      linked_task_ids: [],
      linked_goal_ids: [],
      linked_topic_ids: [],
    };
    const task: Task = {
      ...createBaseFields(),
      id: 't-1',
      title: 'Export Task',
      description: '',
      status: 'todo',
      priority: 'high',
      category: 'General',
      tags: [],
      due_date: '2026-12-24',
      due_time: null,
      recurrence_rule: null,
      sort_order: 1,
      goal_id: null,
      completed_at: null,
    };

    await dbPut('notes', existingNote);
    await dbPut('tasks', task);

    const exportedRaw = await buildFullBackupJson();
    const validation = validateBackupJson(exportedRaw);
    expect(validation.valid).toBe(true);
    expect(validation.totalRecords).toBe(2);
    expect(validation.counts.notes).toBe(1);
    expect(validation.counts.tasks).toBe(1);

    // Modify local note to be NEWER than backup and add another note
    await dbPut('notes', {
      ...existingNote,
      title: 'Newer Local Edit',
      updated_at: '2026-12-24T12:00:00.000Z',
    });
    await dbPut('notes', {
      ...existingNote,
      id: 'n-local-only',
      title: 'Local Only',
    });

    // Merge should preserve newer local edit and local-only note
    const mergeSummary = await applyValidatedBackup(validation.envelope!, 'merge', false);
    expect(mergeSummary.skipped).toBeGreaterThanOrEqual(1);
    const notesAfterMerge = await dbGetAll<Note>('notes');
    expect(notesAfterMerge).toHaveLength(2);
    expect(notesAfterMerge.find((n) => n.id === 'n-1')?.title).toBe('Newer Local Edit');

    // Replace should wipe local-only note and restore exact backup state
    const replaceSummary = await applyValidatedBackup(validation.envelope!, 'replace', true);
    expect(replaceSummary.inserted).toBe(2);
    const notesAfterReplace = await dbGetAll<Note>('notes');
    expect(notesAfterReplace).toHaveLength(1);
    expect(notesAfterReplace[0].title).toBe('Original Title');
  });

  it('supports legacy flat v1 backup format safely', () => {
    const legacy = JSON.stringify({
      app: 'SecondBrain',
      schema_version: 1,
      notes: [
        {
          id: 'old-1',
          user_id: 'old-user',
          sync_status: 'synced',
          title: 'Legacy Note',
          content_text: 'Hello',
        },
      ],
    });
    const res = validateBackupJson(legacy);
    expect(res.valid).toBe(true);
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.envelope?.data.notes?.[0]).not.toHaveProperty('user_id');
    expect(res.envelope?.data.notes?.[0]).not.toHaveProperty('sync_status');
  });

  it('calculates periodic backup reminder overdue state accurately', () => {
    expect(isBackupOverdue(defaultPreferences, 0).overdue).toBe(false);
    expect(isBackupOverdue(defaultPreferences, 5).overdue).toBe(true);

    const recent = { ...defaultPreferences, last_backup_at: new Date().toISOString() };
    expect(isBackupOverdue(recent, 5).overdue).toBe(false);

    const old = {
      ...defaultPreferences,
      backup_reminder_days: 7,
      last_backup_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    };
    expect(isBackupOverdue(old, 5).overdue).toBe(true);
    expect(isBackupOverdue(old, 5).daysSinceLastBackup).toBe(10);
  });
});
