# Database Design (IndexedDB via Dexie.js)

SecondBrain stores all user records locally inside IndexedDB using **Dexie.js** (`SecondBrainLocalDB` in [src/db/index.ts](./src/db/index.ts)).

## Design Principles

1. **Client-Generated UUIDs**: Every entity receives a UUID (`crypto.randomUUID()`) for deterministic conflict-free backup merges across devices.
2. **Soft Deletes (`deleted_at`)**: Deleting notes, tasks, or other items sets a timestamp rather than removing immediately, enabling trash recovery and predictable merges.
3. **Audit Columns**: Every record includes `created_at`, `updated_at`, `deleted_at`, and `version`.
4. **Lightweight Separation**: Preferences live in `localStorage` (`secondbrain-preferences-v1`), keeping IndexedDB strictly for structured user records.

## Stores & Indexes (Schema v2)

| Store | Primary Key & Indexes |
|---|---|
| `notes` | `id, folder_id, is_pinned, is_favorite, is_archived, updated_at, deleted_at, *tags` |
| `folders` | `id, scope, parent_id, sort_order, updated_at, deleted_at` |
| `tags` | `id, &name, updated_at, deleted_at` |
| `tasks` | `id, status, priority, due_date, goal_id, sort_order, updated_at, deleted_at` |
| `subtasks` | `id, task_id, sort_order, updated_at, deleted_at` |
| `reminders` | `id, status, remind_at, task_id, updated_at, deleted_at` |
| `events` | `id, start_at, end_at, category, updated_at, deleted_at` |
| `goals` | `id, timeframe, status, target_date, updated_at, deleted_at` |
| `milestones` | `id, goal_id, sort_order, updated_at, deleted_at` |
| `learning_paths` | `id, status, subject, updated_at, deleted_at` |
| `learning_topics` | `id, path_id, parent_id, is_completed, sort_order, updated_at, deleted_at` |
| `study_sessions` | `id, path_id, topic_id, session_date, updated_at, deleted_at` |
| `focus_sessions` | `id, mode, task_id, started_at, completed, updated_at, deleted_at` |
| `journal_entries` | `id, entry_date, updated_at, deleted_at, *tags` |
| `resources` | `id, folder_id, type, reading_status, is_favorite, updated_at, deleted_at, *tags` |
| `inbox_items` | `id, processed_at, created_at, updated_at, deleted_at` |
| `notifications` | `id, reminder_id, status, created_at, updated_at, deleted_at` |
| `metadata` *(added in v2)* | `key, updated_at` |

## Non-Destructive Schema Migrations

Never remove or alter historical `this.version(N)` blocks. When adding a field index or table in a future Vercel deployment:

```ts
this.version(3)
  .stores({
    ...previousStores,
    new_table: 'id, updated_at, deleted_at',
  })
  .upgrade(async (tx) => {
    // Transform or initialize records safely without deleting existing data
  });
```

### Version History
- **v1**: Initial 17 entity stores.
- **v2**: Added `metadata` store (`schema_version`, `last_opened_at`, `legacy_idb_migrated`) with an `.upgrade()` hook preserving all v1 records untouched. Tested automatically in [src/test/db.test.ts](./src/test/db.test.ts).
