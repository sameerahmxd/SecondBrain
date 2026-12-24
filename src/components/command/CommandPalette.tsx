import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  CheckSquare,
  FileText,
  GraduationCap,
  Moon,
  Plus,
  Search,
  Sun,
  Target,
  Timer,
} from 'lucide-react';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { ALL_NAV_ITEMS } from './../layout/navigation';
import { todayInTimezone } from '../../lib/dates';
import type { Note, Task } from '../../types/models';
import { cn } from '../../lib/utils';

interface PaletteResult {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function CommandPalette() {
  const navigate = useNavigate();
  const {
    commandOpen,
    setCommandOpen,
    notes,
    tasks,
    reminders,
    goals,
    resources,
    learning_paths,
    preferences,
    updatePreferences,
    createRecord,
  } = useWorkspaceStore();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(!useWorkspaceStore.getState().commandOpen);
      } else if (e.key === 'Escape' && useWorkspaceStore.getState().commandOpen) {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandOpen]);

  useEffect(() => {
    if (commandOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [commandOpen]);

  const results = useMemo<PaletteResult[]>(() => {
    const q = query.trim().toLowerCase();
    const items: PaletteResult[] = [];
    const close = () => setCommandOpen(false);

    // Quick actions
    const actions: PaletteResult[] = [
      {
        id: 'act-new-note',
        group: 'Quick Actions',
        label: q ? `Create note "${query.trim()}"` : 'New Note',
        subtitle: 'Open in rich-text editor',
        icon: Plus,
        onSelect: async () => {
          const note = await createRecord<Note>('notes', {
            folder_id: null,
            title: q ? query.trim() : 'Untitled note',
            content_json: null,
            content_text: '',
            content_markdown: '',
            word_count: 0,
            is_pinned: false,
            is_favorite: false,
            is_archived: false,
            tags: [],
            linked_task_ids: [],
            linked_goal_ids: [],
            linked_topic_ids: [],
          });
          close();
          navigate(`/notes?id=${note.id}`);
        },
      },
      {
        id: 'act-new-task',
        group: 'Quick Actions',
        label: q ? `Create task "${query.trim()}"` : 'New Task',
        subtitle: 'Due today',
        icon: CheckSquare,
        onSelect: async () => {
          await createRecord<Task>('tasks', {
            title: q ? query.trim() : 'New task',
            description: '',
            status: 'todo',
            priority: 'medium',
            category: 'General',
            tags: [],
            due_date: todayInTimezone(preferences.timezone),
            due_time: null,
            recurrence_rule: null,
            sort_order: Date.now(),
            goal_id: null,
            completed_at: null,
          });
          close();
          navigate('/tasks');
        },
      },
      {
        id: 'act-start-focus',
        group: 'Quick Actions',
        label: 'Start Focus Session',
        subtitle: `${preferences.focus_work_min} min Pomodoro`,
        icon: Timer,
        onSelect: () => {
          close();
          navigate('/focus');
        },
      },
      {
        id: 'act-theme',
        group: 'Quick Actions',
        label: preferences.theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        subtitle: 'Appearance',
        icon: preferences.theme === 'dark' ? Sun : Moon,
        onSelect: () => {
          void updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' });
          close();
        },
      },
    ];

    if (!q) {
      items.push(...actions);
      for (const nav of ALL_NAV_ITEMS) {
        items.push({
          id: `nav-${nav.path}`,
          group: 'Navigate',
          label: nav.label,
          subtitle: nav.shortcut,
          icon: nav.icon,
          onSelect: () => {
            close();
            navigate(nav.path);
          },
        });
      }
      return items;
    }

    // Matching quick actions
    items.push(
      ...actions.filter(
        (a) =>
          a.id === 'act-new-note' ||
          a.id === 'act-new-task' ||
          a.label.toLowerCase().includes(q)
      )
    );

    // Matching navigation
    for (const nav of ALL_NAV_ITEMS) {
      if (nav.label.toLowerCase().includes(q)) {
        items.push({
          id: `nav-${nav.path}`,
          group: 'Navigate',
          label: nav.label,
          icon: nav.icon,
          onSelect: () => {
            close();
            navigate(nav.path);
          },
        });
      }
    }

    // Notes
    for (const n of notes) {
      if (n.deleted_at) continue;
      if (
        n.title.toLowerCase().includes(q) ||
        n.content_text.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        items.push({
          id: `note-${n.id}`,
          group: 'Notes',
          label: n.title || 'Untitled',
          subtitle: `${n.word_count} words`,
          icon: FileText,
          onSelect: () => {
            close();
            navigate(`/notes?id=${n.id}`);
          },
        });
      }
    }

    // Tasks
    for (const t of tasks) {
      if (t.deleted_at) continue;
      if (t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)) {
        items.push({
          id: `task-${t.id}`,
          group: 'Tasks',
          label: t.title,
          subtitle: t.due_date || t.status,
          icon: CheckSquare,
          onSelect: () => {
            close();
            navigate('/tasks');
          },
        });
      }
    }

    // Reminders
    for (const r of reminders) {
      if (r.deleted_at) continue;
      if (r.title.toLowerCase().includes(q) || r.notes.toLowerCase().includes(q)) {
        items.push({
          id: `rem-${r.id}`,
          group: 'Reminders',
          label: r.title,
          subtitle: r.status,
          icon: Bell,
          onSelect: () => {
            close();
            navigate('/reminders');
          },
        });
      }
    }

    // Goals
    for (const g of goals) {
      if (g.deleted_at) continue;
      if (g.title.toLowerCase().includes(q) || g.category.toLowerCase().includes(q)) {
        items.push({
          id: `goal-${g.id}`,
          group: 'Goals',
          label: g.title,
          subtitle: g.timeframe,
          icon: Target,
          onSelect: () => {
            close();
            navigate('/goals');
          },
        });
      }
    }

    // Learning paths
    for (const p of learning_paths) {
      if (p.deleted_at) continue;
      if (p.title.toLowerCase().includes(q) || p.subject.toLowerCase().includes(q)) {
        items.push({
          id: `learn-${p.id}`,
          group: 'Learning',
          label: p.title,
          subtitle: p.subject,
          icon: GraduationCap,
          onSelect: () => {
            close();
            navigate('/learning');
          },
        });
      }
    }

    // Resources
    for (const res of resources) {
      if (res.deleted_at) continue;
      if (
        res.title.toLowerCase().includes(q) ||
        res.url.toLowerCase().includes(q) ||
        res.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        items.push({
          id: `res-${res.id}`,
          group: 'Resources',
          label: res.title,
          subtitle: res.type,
          icon: Bookmark,
          onSelect: () => {
            close();
            navigate('/resources');
          },
        });
      }
    }

    return items.slice(0, 30);
  }, [
    query,
    notes,
    tasks,
    reminders,
    goals,
    resources,
    learning_paths,
    preferences,
    createRecord,
    navigate,
    setCommandOpen,
    updatePreferences,
  ]);

  if (!commandOpen) return null;

  const groups = Array.from(new Set(results.map((r) => r.group)));

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + results.length) % Math.max(1, results.length));
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      results[selectedIndex].onSelect();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setCommandOpen(false);
      }}
    >
      <div className="sb-fade-in w-full max-w-xl overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl">
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search notes, tasks, goals, resources, or run a command..."
            className="w-full bg-transparent text-[13.5px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandOpen(false)}
            className="rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">No matching results found.</p>
          ) : (
            groups.map((group) => (
              <div key={group} className="mb-1.5 last:mb-0">
                <div className="px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  {group}
                </div>
                {results
                  .filter((r) => r.group === group)
                  .map((item) => {
                    const idx = results.indexOf(item);
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={item.onSelect}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors',
                          idx === selectedIndex
                            ? 'bg-[var(--surface-subtle)] text-[var(--text)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                        )}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                        <span className="flex-1 truncate font-medium">{item.label}</span>
                        {item.subtitle && (
                          <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{item.subtitle}</span>
                        )}
                      </button>
                    );
                  })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
