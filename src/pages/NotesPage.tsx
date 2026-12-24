import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Archive,
  Copy,
  Download,
  FileText,
  FolderPlus,
  Link2,
  Maximize2,
  Minimize2,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { RichTextEditor } from '../components/editor/RichTextEditor';
import { Badge, Button, EmptyState, Input, Modal, Select } from '../components/ui/primitives';
import { cn, debounce, downloadFile } from '../lib/utils';
import { formatDatePref } from '../lib/dates';
import { tiptapJsonToMarkdown } from '../lib/markdown';
import type { Folder, Note } from '../types/models';

type NoteView = 'all' | 'pinned' | 'favorites' | 'archived' | 'trash';

export default function NotesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    notes,
    folders,
    tasks,
    goals,
    learning_topics,
    preferences,
    createRecord,
    upsertRecord,
    softDeleteRecord,
    restoreRecord,
  } = useWorkspaceStore();

  const [view, setView] = useState<NoteView>('all');
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(searchParams.get('id'));
  const [distractionFree, setDistractionFree] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');

  // Local editable title for smooth typing
  const [titleDraft, setTitleDraft] = useState('');
  const noteFolders = useMemo(() => folders.filter((f) => !f.deleted_at && f.scope === 'notes'), [folders]);

  useEffect(() => {
    const paramId = searchParams.get('id');
    if (paramId && paramId !== activeNoteId) {
      setActiveNoteId(paramId);
    }
  }, [searchParams, activeNoteId]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (view === 'trash') return Boolean(n.deleted_at);
        if (n.deleted_at) return false;
        if (view === 'archived') return n.is_archived;
        if (n.is_archived) return false;
        if (view === 'pinned' && !n.is_pinned) return false;
        if (view === 'favorites' && !n.is_favorite) return false;
        if (selectedFolder !== 'all' && n.folder_id !== selectedFolder) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.content_text.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (view !== 'trash' && a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      });
  }, [notes, view, selectedFolder, searchQuery]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) || null,
    [notes, activeNoteId]
  );

  useEffect(() => {
    setTitleDraft(activeNote?.title ?? '');
  }, [activeNote?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pendingPatchRef = useRef<{ noteId: string; patch: Partial<Note> } | null>(null);

  const flushPendingSave = useRef(async () => {
    const pending = pendingPatchRef.current;
    if (!pending) return;
    pendingPatchRef.current = null;
    const latest = useWorkspaceStore.getState().notes.find((n) => n.id === pending.noteId);
    if (!latest) return;
    await useWorkspaceStore.getState().upsertRecord('notes', { ...latest, ...pending.patch });
    setSaveState('saved');
    setTimeout(() => setSaveState('idle'), 1600);
  });

  const debouncedSaveRef = useRef(
    debounce(() => {
      void flushPendingSave.current();
    }, 400)
  );

  useEffect(() => {
    return () => {
      debouncedSaveRef.current.cancel();
      void flushPendingSave.current();
    };
  }, [activeNoteId]);

  const scheduleSave = (patch: Partial<Note>) => {
    if (!activeNote) return;
    setSaveState('saving');
    if (pendingPatchRef.current && pendingPatchRef.current.noteId === activeNote.id) {
      pendingPatchRef.current = {
        noteId: activeNote.id,
        patch: { ...pendingPatchRef.current.patch, ...patch },
      };
    } else {
      pendingPatchRef.current = { noteId: activeNote.id, patch };
    }
    debouncedSaveRef.current();
  };

  const handleCreateNote = async () => {
    const note = await createRecord<Note>('notes', {
      folder_id: selectedFolder !== 'all' ? selectedFolder : null,
      title: 'Untitled note',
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
    setView('all');
    setActiveNoteId(note.id);
    setSearchParams({ id: note.id });
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    await createRecord<Folder>('folders', {
      scope: 'notes',
      name: newFolderName.trim(),
      parent_id: null,
      sort_order: Date.now(),
    });
    setNewFolderName('');
    setFolderModalOpen(false);
  };

  const handleDuplicate = async () => {
    if (!activeNote) return;
    const copy = await createRecord<Note>('notes', {
      folder_id: activeNote.folder_id,
      title: `${activeNote.title} (Copy)`,
      content_json: activeNote.content_json,
      content_text: activeNote.content_text,
      content_markdown: activeNote.content_markdown,
      word_count: activeNote.word_count,
      is_pinned: false,
      is_favorite: activeNote.is_favorite,
      is_archived: false,
      tags: [...activeNote.tags],
      linked_task_ids: [...activeNote.linked_task_ids],
      linked_goal_ids: [...activeNote.linked_goal_ids],
      linked_topic_ids: [...activeNote.linked_topic_ids],
    });
    setActiveNoteId(copy.id);
    setSearchParams({ id: copy.id });
  };

  const handleExport = (formatType: 'md' | 'txt') => {
    if (!activeNote) return;
    const slug = (activeNote.title || 'note').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (formatType === 'md') {
      const mdBody = tiptapJsonToMarkdown(activeNote.content_json, activeNote.content_text);
      const md = `# ${activeNote.title}\n\n${mdBody}\n`;
      downloadFile(`${slug}.md`, md, 'text/markdown;charset=utf-8');
    } else {
      downloadFile(`${slug}.txt`, `${activeNote.title}\n\n${activeNote.content_text}`);
    }
  };

  const handleAddTag = async () => {
    if (!activeNote || !tagInput.trim()) return;
    const clean = tagInput.trim().toLowerCase().replace(/^#/, '');
    if (!activeNote.tags.includes(clean)) {
      await upsertRecord('notes', { ...activeNote, tags: [...activeNote.tags, clean] });
    }
    setTagInput('');
  };

  const toggleLinkId = async (
    field: 'linked_task_ids' | 'linked_goal_ids' | 'linked_topic_ids',
    targetId: string
  ) => {
    if (!activeNote) return;
    const current = activeNote[field] || [];
    const next = current.includes(targetId)
      ? current.filter((id) => id !== targetId)
      : [...current, targetId];
    await upsertRecord('notes', { ...activeNote, [field]: next });
  };

  const linkedTasks = activeNote
    ? tasks.filter((t) => !t.deleted_at && activeNote.linked_task_ids.includes(t.id))
    : [];
  const linkedGoals = activeNote
    ? goals.filter((g) => !g.deleted_at && activeNote.linked_goal_ids.includes(g.id))
    : [];
  const linkedTopics = activeNote
    ? learning_topics.filter((t) => !t.deleted_at && activeNote.linked_topic_ids.includes(t.id))
    : [];

  return (
    <div className="sb-fade-in">
      <div
        className={cn(
          'grid gap-4',
          distractionFree ? 'grid-cols-1' : 'lg:grid-cols-[290px_1fr]'
        )}
      >
        {/* Notes Sidebar List */}
        {!distractionFree && (
          <div className="flex flex-col rounded-lg border border-[var(--border)] bg-[var(--surface)] lg:h-[calc(100vh-116px)]">
            <div className="space-y-2.5 border-b border-[var(--border)] p-3">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-[15px] font-semibold">Notes</h1>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() => setFolderModalOpen(true)}
                    title="New folder"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="primary" size="sm" onClick={handleCreateNote}>
                    <Plus className="h-3.5 w-3.5" /> New
                  </Button>
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search notes or tags…"
                  className="pl-8"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {(['all', 'pinned', 'favorites', 'archived', 'trash'] as NoteView[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setView(v)}
                    className={cn(
                      'rounded px-2 py-0.5 text-[11px] font-medium capitalize transition-colors',
                      view === v
                        ? 'bg-[var(--primary)] text-[var(--primary-fg)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
                    )}
                  >
                    {v}
                  </button>
                ))}
              </div>

              {noteFolders.length > 0 && view !== 'trash' && (
                <Select
                  value={selectedFolder}
                  onChange={(e) => setSelectedFolder(e.target.value)}
                  className="h-7 w-full text-xs"
                  aria-label="Filter by folder"
                >
                  <option value="all">All folders</option>
                  {noteFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </Select>
              )}
            </div>

            <div className="max-h-[300px] flex-1 overflow-y-auto divide-y divide-[var(--border)] lg:max-h-none">
              {filteredNotes.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                  No notes in this view.
                </p>
              ) : (
                filteredNotes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setActiveNoteId(n.id);
                      setSearchParams({ id: n.id });
                    }}
                    className={cn(
                      'w-full px-3 py-2.5 text-left transition-colors hover:bg-[var(--surface-subtle)]',
                      activeNoteId === n.id && 'bg-[var(--surface-subtle)]'
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      {n.is_pinned && <Pin className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />}
                      {n.is_favorite && <Star className="h-3 w-3 shrink-0 fill-current text-[var(--warning)]" />}
                      <span className="truncate text-[13px] font-medium text-[var(--text)]">
                        {n.title || 'Untitled'}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11.5px] text-[var(--text-muted)]">
                      {n.content_text || 'Empty note'}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
                      <span>{formatDatePref(n.updated_at, preferences.date_format, preferences.timezone)}</span>
                      <span>{n.word_count}w</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Editor Pane */}
        <div className="min-w-0">
          {!activeNote ? (
            <EmptyState
              icon={FileText}
              title="Select or create a note"
              description="Write rich-text notes with Markdown shortcuts, syntax-highlighted code blocks, checklists, tables, and KaTeX math expressions."
              action={
                <Button variant="primary" size="md" onClick={handleCreateNote}>
                  <Plus className="h-3.5 w-3.5" /> New Note
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--text-muted)]">
                  <span>{activeNote.word_count} words</span>
                  <span>·</span>
                  <span>
                    {saveState === 'saving'
                      ? 'Saving…'
                      : saveState === 'saved'
                        ? 'Saved'
                        : `Updated ${formatDatePref(activeNote.updated_at, preferences.date_format, preferences.timezone)}`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {activeNote.deleted_at ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void restoreRecord('notes', activeNote.id)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Restore
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        title={activeNote.is_pinned ? 'Unpin' : 'Pin note'}
                        onClick={() =>
                          void upsertRecord('notes', { ...activeNote, is_pinned: !activeNote.is_pinned })
                        }
                      >
                        <Pin className={cn('h-3.5 w-3.5', activeNote.is_pinned && 'text-[var(--text)] fill-current')} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        title={activeNote.is_favorite ? 'Remove favorite' : 'Favorite note'}
                        onClick={() =>
                          void upsertRecord('notes', { ...activeNote, is_favorite: !activeNote.is_favorite })
                        }
                      >
                        <Star
                          className={cn(
                            'h-3.5 w-3.5',
                            activeNote.is_favorite && 'fill-current text-[var(--warning)]'
                          )}
                        />
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        title="Link to tasks, goals, or learning topics"
                        onClick={() => setLinkModalOpen(true)}
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="iconSm" title="Duplicate note" onClick={handleDuplicate}>
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => handleExport('md')} title="Export Markdown">
                        <Download className="h-3.5 w-3.5" /> .md
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => handleExport('txt')} title="Export Plain Text">
                        .txt
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        title={activeNote.is_archived ? 'Unarchive' : 'Archive'}
                        onClick={() =>
                          void upsertRecord('notes', { ...activeNote, is_archived: !activeNote.is_archived })
                        }
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        title={distractionFree ? 'Exit focus view' : 'Distraction-free mode'}
                        onClick={() => setDistractionFree((d) => !d)}
                      >
                        {distractionFree ? (
                          <Minimize2 className="h-3.5 w-3.5" />
                        ) : (
                          <Maximize2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        title="Move to trash"
                        onClick={() => void softDeleteRecord('notes', activeNote.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Title + Metadata */}
              <div className={cn('mx-auto space-y-3', distractionFree && 'max-w-3xl')}>
                <input
                  value={titleDraft}
                  onChange={(e) => {
                    setTitleDraft(e.target.value);
                    scheduleSave({ title: e.target.value });
                  }}
                  placeholder="Note title"
                  className="w-full bg-transparent font-[var(--font-display)] text-[24px] font-semibold tracking-tight text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />

                {!distractionFree && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={activeNote.folder_id || ''}
                      onChange={(e) =>
                        void upsertRecord('notes', {
                          ...activeNote,
                          folder_id: e.target.value || null,
                        })
                      }
                      className="h-7 text-xs"
                    >
                      <option value="">No folder</option>
                      {noteFolders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </Select>

                    {activeNote.tags.map((tag) => (
                      <Badge key={tag} variant="neutral" className="gap-1">
                        #{tag}
                        <button
                          type="button"
                          onClick={() =>
                            void upsertRecord('notes', {
                              ...activeNote,
                              tags: activeNote.tags.filter((t) => t !== tag),
                            })
                          }
                          className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                        >
                          ×
                        </button>
                      </Badge>
                    ))}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleAddTag();
                      }}
                      className="flex items-center"
                    >
                      <input
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        placeholder="+ Add tag"
                        className="h-6 w-24 rounded border border-dashed border-[var(--border)] bg-transparent px-2 text-[11px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                      />
                    </form>
                  </div>
                )}

                <RichTextEditor
                  key={activeNote.id}
                  content={activeNote.content_json}
                  fallbackText={activeNote.content_text}
                  onChange={({ json, text, wordCount }) => {
                    scheduleSave({
                      content_json: json,
                      content_text: text,
                      content_markdown: tiptapJsonToMarkdown(json, text),
                      word_count: wordCount,
                    });
                  }}
                />

                {/* Linked context chips */}
                {(linkedTasks.length > 0 || linkedGoals.length > 0 || linkedTopics.length > 0) && (
                  <div className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
                    <span className="text-[var(--text-muted)]">Linked:</span>
                    {linkedTasks.map((t) => (
                      <Badge key={t.id}>Task: {t.title}</Badge>
                    ))}
                    {linkedGoals.map((g) => (
                      <Badge key={g.id}>Goal: {g.title}</Badge>
                    ))}
                    {linkedTopics.map((tp) => (
                      <Badge key={tp.id}>Topic: {tp.title}</Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Folder Modal */}
      <Modal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title="New Notes Folder"
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreateFolder();
          }}
          className="space-y-3"
        >
          <Input
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="e.g., Operating Systems, Algorithms"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setFolderModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!newFolderName.trim()}>
              Create Folder
            </Button>
          </div>
        </form>
      </Modal>

      {/* Link Modal */}
      <Modal
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title="Link Note"
        description="Connect this note to tasks, goals, or learning topics."
        size="md"
      >
        {activeNote && (
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Tasks
              </h3>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {tasks.filter((t) => !t.deleted_at).length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No tasks yet.</p>
                ) : (
                  tasks
                    .filter((t) => !t.deleted_at)
                    .map((t) => (
                      <label key={t.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-[var(--surface-subtle)] text-[13px]">
                        <input
                          type="checkbox"
                          checked={activeNote.linked_task_ids.includes(t.id)}
                          onChange={() => void toggleLinkId('linked_task_ids', t.id)}
                        />
                        <span className="truncate">{t.title}</span>
                      </label>
                    ))
                )}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Goals
              </h3>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {goals.filter((g) => !g.deleted_at).length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No goals yet.</p>
                ) : (
                  goals
                    .filter((g) => !g.deleted_at)
                    .map((g) => (
                      <label key={g.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-[var(--surface-subtle)] text-[13px]">
                        <input
                          type="checkbox"
                          checked={activeNote.linked_goal_ids.includes(g.id)}
                          onChange={() => void toggleLinkId('linked_goal_ids', g.id)}
                        />
                        <span className="truncate">{g.title}</span>
                      </label>
                    ))
                )}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Learning Topics
              </h3>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {learning_topics.filter((tp) => !tp.deleted_at).length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No learning topics yet.</p>
                ) : (
                  learning_topics
                    .filter((tp) => !tp.deleted_at)
                    .map((tp) => (
                      <label key={tp.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-[var(--surface-subtle)] text-[13px]">
                        <input
                          type="checkbox"
                          checked={activeNote.linked_topic_ids.includes(tp.id)}
                          onChange={() => void toggleLinkId('linked_topic_ids', tp.id)}
                        />
                        <span className="truncate">{tp.title}</span>
                      </label>
                    ))
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
