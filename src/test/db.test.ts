import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CURRENT_DB_SCHEMA_VERSION,
  db,
  dbClearAllUserData,
  dbGetAll,
  dbPut,
  SecondBrainDB,
} from '../db';
import {
  clearPreferencesFromLocalStorage,
  loadPreferencesFromLocalStorage,
  savePreferencesToLocalStorage,
} from '../lib/preferences';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { createBaseFields } from '../lib/utils';
import type { Note, Reminder, Task } from '../types/models';

describe('Dexie.js local-first persistence & migrations', () => {
  beforeEach(async () => {
    await dbClearAllUserData();
    clearPreferencesFromLocalStorage();
    useWorkspaceStore.setState({
      initialized: false,
      notes: [],
      tasks: [],
      reminders: [],
      notifications: [],
      missedRemindersOnReopen: 0,
    });
  });

  it('persists records cleanly inside Dexie.js IndexedDB', async () => {
    const note: Note = {
      ...createBaseFields(),
      folder_id: null,
      title: 'Binary Trees',
      content_json: null,
      content_text: 'Inorder traversal yields sorted order for BST.',
      content_markdown: 'Inorder traversal yields sorted order for BST.',
      word_count: 7,
      is_pinned: true,
      is_favorite: false,
      is_archived: false,
      tags: ['dsa'],
      linked_task_ids: [],
      linked_goal_ids: [],
      linked_topic_ids: [],
    };
    await dbPut('notes', note);

    const all = await dbGetAll<Note>('notes');
    expect(all).toHaveLength(1);
    expect(all[0].title).toBe('Binary Trees');
    expect(db.verno).toBe(CURRENT_DB_SCHEMA_VERSION);
  });

  it('preserves user data during non-destructive v1 -> v2 schema upgrade', async () => {
    const upgradeDbName = 'SecondBrainMigrationTestDB';
    await Dexie.delete(upgradeDbName);

    // Simulate an existing v1 database containing a user note
    const v1 = new Dexie(upgradeDbName);
    v1.version(1).stores({
      notes: 'id, folder_id, is_pinned, is_favorite, is_archived, updated_at, deleted_at, *tags',
    });
    await v1.open();
    await v1.table('notes').put({
      id: 'legacy-note-1',
      title: 'Kept Across Upgrade',
      content_text: 'Must survive schema v2 migration.',
      word_count: 5,
      is_pinned: false,
      is_favorite: false,
      is_archived: false,
      tags: ['upgrade'],
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
      deleted_at: null,
      version: 1,
    });
    v1.close();

    // Reopen using the real SecondBrainDB class (runs v2 upgrade)
    const upgraded = new SecondBrainDB(upgradeDbName);
    await upgraded.open();
    const notesAfter = await upgraded.notes.toArray();
    const schemaMeta = await upgraded.metadata.get('schema_version');

    expect(notesAfter).toHaveLength(1);
    expect(notesAfter[0].title).toBe('Kept Across Upgrade');
    expect(schemaMeta?.value).toBe(String(CURRENT_DB_SCHEMA_VERSION));

    upgraded.close();
    await Dexie.delete(upgradeDbName);
  });

  it('stores lightweight preferences in LocalStorage defaulting to Asia/Kolkata', () => {
    const prefs = loadPreferencesFromLocalStorage();
    expect(prefs.timezone).toBe('Asia/Kolkata');

    savePreferencesToLocalStorage({ ...prefs, theme: 'dark', focus_work_min: 50, display_name: 'Sam' });
    const reloaded = loadPreferencesFromLocalStorage();
    expect(reloaded.theme).toBe('dark');
    expect(reloaded.focus_work_min).toBe(50);
    expect(reloaded.display_name).toBe('Sam');
  });

  it('spawns next occurrence when completing a recurring task', async () => {
    await useWorkspaceStore.getState().initialize();
    const task = await useWorkspaceStore.getState().createRecord<Task>('tasks', {
      title: 'Review flashcards',
      description: '',
      status: 'todo',
      priority: 'medium',
      category: 'Study',
      tags: [],
      due_date: '2026-12-24',
      due_time: '09:00',
      recurrence_rule: { frequency: 'daily', interval: 1 },
      sort_order: 1,
      goal_id: null,
      completed_at: null,
    });

    await useWorkspaceStore.getState().completeTaskWithRecurrence(task.id);
    const allTasks = useWorkspaceStore.getState().tasks;
    expect(allTasks).toHaveLength(2);
    expect(allTasks.some((t) => t.status === 'done')).toBe(true);
    expect(allTasks.some((t) => t.status === 'todo' && t.due_date === '2026-12-25')).toBe(true);
  });

  it('detects missed reminders on reopen without creating duplicate notifications', async () => {
    await useWorkspaceStore.getState().initialize();
    const pastIso = new Date(Date.now() - 30 * 60_000).toISOString();
    await useWorkspaceStore.getState().createRecord<Reminder>('reminders', {
      title: 'Hydrate & stretch',
      notes: 'Quick break',
      remind_at: pastIso,
      timezone: 'Asia/Kolkata',
      recurrence_rule: null,
      task_id: null,
      status: 'pending',
      snoozed_until: null,
      last_sent_at: null,
      delivery_attempts: 0,
    });

    const missed = await useWorkspaceStore.getState().checkDueRemindersInApp(true);
    const missedAgain = await useWorkspaceStore.getState().checkDueRemindersInApp(true);

    expect(missed).toBe(1);
    expect(missedAgain).toBe(0);
    expect(useWorkspaceStore.getState().reminders[0].status).toBe('missed');
    expect(useWorkspaceStore.getState().notifications).toHaveLength(1);
  });
});
