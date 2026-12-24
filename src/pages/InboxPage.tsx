import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  CheckSquare,
  FileText,
  Inbox,
  Plus,
  Trash2,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { Badge, Button, Card, EmptyState, Input, PageHeader } from '../components/ui/primitives';
import { formatDateTimePref, todayInTimezone } from '../lib/dates';
import { nowIso, safeUrl } from '../lib/utils';
import type { InboxItem, Note, Reminder, Resource, Task } from '../types/models';

export default function InboxPage() {
  const navigate = useNavigate();
  const { inbox_items, preferences, createRecord, upsertRecord, softDeleteRecord } = useWorkspaceStore();
  const [content, setContent] = useState('');
  const [showProcessed, setShowProcessed] = useState(false);

  const items = useMemo(
    () =>
      inbox_items
        .filter((i) => !i.deleted_at && (showProcessed ? true : !i.processed_at))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [inbox_items, showProcessed]
  );

  const handleCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    await createRecord<InboxItem>('inbox_items', {
      content: content.trim(),
      processed_at: null,
      converted_to: null,
    });
    setContent('');
  };

  const convertToTask = async (item: InboxItem) => {
    await createRecord<Task>('tasks', {
      title: item.content.slice(0, 120),
      description: item.content.length > 120 ? item.content : '',
      status: 'todo',
      priority: 'none',
      category: 'Inbox',
      tags: [],
      due_date: todayInTimezone(preferences.timezone),
      due_time: null,
      recurrence_rule: null,
      sort_order: Date.now(),
      goal_id: null,
      completed_at: null,
    });
    await upsertRecord('inbox_items', { ...item, processed_at: nowIso(), converted_to: 'task' });
  };

  const convertToNote = async (item: InboxItem) => {
    const note = await createRecord<Note>('notes', {
      folder_id: null,
      title: item.content.split('\n')[0].slice(0, 80) || 'Captured Note',
      content_json: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: item.content }] }],
      },
      content_text: item.content,
      content_markdown: item.content,
      word_count: item.content.split(/\s+/).filter(Boolean).length,
      is_pinned: false,
      is_favorite: false,
      is_archived: false,
      tags: ['inbox'],
      linked_task_ids: [],
      linked_goal_ids: [],
      linked_topic_ids: [],
    });
    await upsertRecord('inbox_items', { ...item, processed_at: nowIso(), converted_to: 'note' });
    navigate(`/notes?id=${note.id}`);
  };

  const convertToReminder = async (item: InboxItem) => {
    const inOneHour = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await createRecord<Reminder>('reminders', {
      title: item.content.slice(0, 100),
      notes: '',
      remind_at: inOneHour,
      timezone: preferences.timezone,
      recurrence_rule: null,
      task_id: null,
      status: 'pending',
      snoozed_until: null,
      last_sent_at: null,
      delivery_attempts: 0,
    });
    await upsertRecord('inbox_items', { ...item, processed_at: nowIso(), converted_to: 'reminder' });
    navigate('/reminders');
  };

  const convertToResource = async (item: InboxItem) => {
    const urlMatch = item.content.match(/https?:\/\/\S+/i);
    const url = urlMatch ? safeUrl(urlMatch[0]) : '';
    await createRecord<Resource>('resources', {
      folder_id: null,
      title: item.content.slice(0, 80),
      url: url || 'https://example.com',
      type: 'bookmark',
      description: item.content,
      reading_status: 'to_read',
      is_favorite: false,
      tags: [],
    });
    await upsertRecord('inbox_items', { ...item, processed_at: nowIso(), converted_to: 'resource' });
    navigate('/resources');
  };

  return (
    <div className="space-y-5 sb-fade-in">
      <PageHeader
        title="Inbox"
        description="Capture thoughts quickly and triage them into tasks, notes, reminders, or resources."
        actions={
          <Button variant="outline" size="sm" onClick={() => setShowProcessed((s) => !s)}>
            {showProcessed ? 'Hide processed' : 'Show processed'}
          </Button>
        }
      />

      <form onSubmit={handleCapture} className="flex gap-2">
        <Input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Dump an idea, link, or quick reminder… (Enter to save)"
          className="h-9"
          autoFocus
        />
        <Button type="submit" variant="primary" size="lg" disabled={!content.trim()}>
          <Plus className="h-4 w-4" /> Capture
        </Button>
      </form>

      {items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Inbox zero"
          description="Anything you capture from Home or here lands here until you organize it into your workspace."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <Card key={item.id} className="p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap text-[13.5px] text-[var(--text)]">{item.content}</p>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>
                      {formatDateTimePref(
                        item.created_at,
                        preferences.date_format,
                        preferences.time_format,
                        preferences.timezone
                      )}
                    </span>
                    {item.converted_to && <Badge variant="success">Converted to {item.converted_to}</Badge>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {!item.processed_at && (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => void convertToTask(item)} title="Convert to Task">
                        <CheckSquare className="h-3.5 w-3.5" /> Task
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void convertToNote(item)} title="Convert to Note">
                        <FileText className="h-3.5 w-3.5" /> Note
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void convertToReminder(item)} title="Convert to Reminder">
                        <Bell className="h-3.5 w-3.5" /> Remind
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void convertToResource(item)} title="Save as Resource">
                        <Bookmark className="h-3.5 w-3.5" /> Link
                      </Button>
                    </>
                  )}
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() => void softDeleteRecord('inbox_items', item.id)}
                    aria-label="Delete inbox item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
