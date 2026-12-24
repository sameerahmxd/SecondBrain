import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format, parseISO, subDays } from 'date-fns';
import { ChevronLeft, ChevronRight, Lock, Search } from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import { RichTextEditor } from '../components/editor/RichTextEditor';
import { Badge, Button, Card, Input, PageHeader, Textarea } from '../components/ui/primitives';
import { formatDatePref, todayInTimezone } from '../lib/dates';
import { cn, createBaseFields, debounce } from '../lib/utils';
import type { JournalEntry } from '../types/models';

export default function JournalPage() {
  const { journal_entries, preferences } = useWorkspaceStore();

  const today = todayInTimezone(preferences.timezone);
  const [selectedDate, setSelectedDate] = useState(today);
  const [searchQuery, setSearchQuery] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [tagInput, setTagInput] = useState('');

  const existingEntry = useMemo(
    () => journal_entries.find((e) => !e.deleted_at && e.entry_date === selectedDate) || null,
    [journal_entries, selectedDate]
  );

  const [learnedToday, setLearnedToday] = useState('');
  const [tomorrowPriorities, setTomorrowPriorities] = useState('');
  const [reflection, setReflection] = useState('');

  useEffect(() => {
    setLearnedToday(existingEntry?.learned_today || '');
    setTomorrowPriorities(existingEntry?.tomorrow_priorities || '');
    setReflection(existingEntry?.reflection || '');
  }, [selectedDate, existingEntry?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pendingPatchRef = useRef<{ date: string; patch: Partial<JournalEntry> } | null>(null);

  const flushPendingSave = useRef(async () => {
    const pending = pendingPatchRef.current;
    if (!pending) return;
    pendingPatchRef.current = null;
    const state = useWorkspaceStore.getState();
    const latest = state.journal_entries.find((e) => !e.deleted_at && e.entry_date === pending.date);
    const base: JournalEntry = latest || {
      ...createBaseFields(),
      entry_date: pending.date,
      content_json: null,
      content_text: '',
      learned_today: '',
      tomorrow_priorities: '',
      reflection: '',
      tags: [],
    };
    await state.upsertRecord('journal_entries', { ...base, ...pending.patch });
    setSaveState('saved');
    setTimeout(() => setSaveState('idle'), 1600);
  });

  const debouncedSaveRef = useRef(
    debounce(() => {
      void flushPendingSave.current();
    }, 450)
  );

  useEffect(() => {
    return () => {
      debouncedSaveRef.current.cancel();
      void flushPendingSave.current();
    };
  }, [selectedDate]);

  const buildDraft = (patch: Partial<JournalEntry>): JournalEntry => {
    if (existingEntry) return { ...existingEntry, ...patch };
    return {
      ...createBaseFields(),
      entry_date: selectedDate,
      content_json: null,
      content_text: '',
      learned_today: learnedToday,
      tomorrow_priorities: tomorrowPriorities,
      reflection,
      tags: [],
      ...patch,
    };
  };

  const scheduleSave = (patch: Partial<JournalEntry>) => {
    setSaveState('saving');
    if (pendingPatchRef.current && pendingPatchRef.current.date === selectedDate) {
      pendingPatchRef.current = {
        date: selectedDate,
        patch: { ...pendingPatchRef.current.patch, ...patch },
      };
    } else {
      pendingPatchRef.current = { date: selectedDate, patch };
    }
    debouncedSaveRef.current();
  };

  const matchingEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return journal_entries
      .filter((e) => !e.deleted_at)
      .filter((e) => {
        if (!q) return true;
        return (
          e.entry_date.includes(q) ||
          e.content_text.toLowerCase().includes(q) ||
          e.learned_today.toLowerCase().includes(q) ||
          e.reflection.toLowerCase().includes(q) ||
          e.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.entry_date.localeCompare(a.entry_date));
  }, [journal_entries, searchQuery]);

  const handleAddTag = async () => {
    const clean = tagInput.trim().toLowerCase().replace(/^#/, '');
    if (!clean) return;
    const draft = buildDraft({});
    if (!draft.tags.includes(clean)) {
      await useWorkspaceStore.getState().upsertRecord('journal_entries', {
        ...draft,
        tags: [...draft.tags, clean],
      });
    }
    setTagInput('');
  };

  const stepDate = (days: number) => {
    const d = parseISO(`${selectedDate}T12:00:00`);
    const next = days > 0 ? addDays(d, days) : subDays(d, Math.abs(days));
    setSelectedDate(format(next, 'yyyy-MM-dd'));
  };

  return (
    <div className="space-y-5 sb-fade-in">
      <PageHeader
        title="Journal"
        description="Private daily reflections, learning takeaways, and next-day priorities."
        actions={
          <Badge variant="neutral">
            <Lock className="h-3 w-3" /> Private
          </Badge>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        {/* Date list / search */}
        <Card className="flex flex-col p-3 lg:h-[calc(100vh-180px)]">
          <div className="relative mb-2.5">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search entries…"
              className="pl-8"
            />
          </div>
          <Button
            variant={selectedDate === today ? 'secondary' : 'outline'}
            size="sm"
            className="mb-3 w-full"
            onClick={() => setSelectedDate(today)}
          >
            Jump to Today
          </Button>
          <div className="max-h-56 flex-1 space-y-1 overflow-y-auto lg:max-h-none">
            {matchingEntries.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">No journal entries yet.</p>
            ) : (
              matchingEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedDate(entry.entry_date)}
                  className={cn(
                    'w-full rounded-md px-2.5 py-2 text-left transition-colors hover:bg-[var(--surface-subtle)]',
                    selectedDate === entry.entry_date && 'bg-[var(--surface-subtle)]'
                  )}
                >
                  <p className="text-[12.5px] font-medium text-[var(--text)]">
                    {formatDatePref(entry.entry_date, preferences.date_format, preferences.timezone)}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-muted)]">
                    {entry.learned_today || entry.content_text || entry.reflection || 'Entry saved'}
                  </p>
                </button>
              ))
            )}
          </div>
        </Card>

        {/* Active Day Editor */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="iconSm" onClick={() => stepDate(-1)} aria-label="Previous day">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="h-7 w-[145px] text-xs"
              />
              <Button variant="ghost" size="iconSm" onClick={() => stepDate(1)} aria-label="Next day">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : 'Autosave enabled'}
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <Card className="p-3.5">
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text)]">
                What I learned today
              </label>
              <Textarea
                rows={3}
                value={learnedToday}
                onChange={(e) => {
                  setLearnedToday(e.target.value);
                  scheduleSave({ learned_today: e.target.value });
                }}
                placeholder="Key insights, concepts, or mistakes to remember…"
              />
            </Card>
            <Card className="p-3.5">
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text)]">
                Tomorrow's priorities
              </label>
              <Textarea
                rows={3}
                value={tomorrowPriorities}
                onChange={(e) => {
                  setTomorrowPriorities(e.target.value);
                  scheduleSave({ tomorrow_priorities: e.target.value });
                }}
                placeholder="Top 1–3 outcomes that make tomorrow a win…"
              />
            </Card>
          </div>

          <Card className="p-3.5">
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text)]">
              Daily reflection
            </label>
            <Textarea
              rows={2}
              value={reflection}
              onChange={(e) => {
                setReflection(e.target.value);
                scheduleSave({ reflection: e.target.value });
              }}
              placeholder="How did today feel? What went well and what could be simpler?"
            />
          </Card>

          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--text)]">Freeform Entry</p>
            <RichTextEditor
              key={selectedDate}
              compact
              content={existingEntry?.content_json || null}
              fallbackText={existingEntry?.content_text || ''}
              placeholder="Write freely about your day…"
              onChange={({ json, text }) => {
                scheduleSave({ content_json: json, content_text: text });
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(existingEntry?.tags || []).map((tag) => (
              <Badge key={tag}>
                #{tag}
                <button
                  type="button"
                  onClick={() =>
                    existingEntry &&
                    void useWorkspaceStore.getState().upsertRecord('journal_entries', {
                      ...existingEntry,
                      tags: existingEntry.tags.filter((t) => t !== tag),
                    })
                  }
                  className="ml-1"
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
            >
              <input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="+ Add tag"
                className="h-6 w-24 rounded border border-dashed border-[var(--border)] bg-transparent px-2 text-[11px] focus:outline-none"
              />
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
