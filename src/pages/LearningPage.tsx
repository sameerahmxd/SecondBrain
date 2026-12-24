import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  GraduationCap,
  Plus,
  Trash2,
} from 'lucide-react';
import { useWorkspaceStore } from '../store/useWorkspaceStore';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from '../components/ui/primitives';
import { formatDurationMinutes, todayInTimezone } from '../lib/dates';
import { cn, nowIso, safeUrl } from '../lib/utils';
import type { LearningPath, LearningTopic, LearningTopicKind, StudySession } from '../types/models';

export default function LearningPage() {
  const {
    learning_paths,
    learning_topics,
    study_sessions,
    notes,
    preferences,
    createRecord,
    upsertRecord,
    softDeleteRecord,
  } = useWorkspaceStore();

  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [pathModalOpen, setPathModalOpen] = useState(false);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);

  const [pathTitle, setPathTitle] = useState('');
  const [pathDesc, setPathDesc] = useState('');
  const [pathSubject, setPathSubject] = useState('Computer Science');
  const [pathTarget, setPathTarget] = useState('');

  const [topicTitle, setTopicTitle] = useState('');
  const [topicKind, setTopicKind] = useState<LearningTopicKind>('topic');
  const [topicUrl, setTopicUrl] = useState('');

  const [sessionMin, setSessionMin] = useState(45);
  const [sessionTopicId, setSessionTopicId] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');

  const activePaths = useMemo(
    () =>
      learning_paths
        .filter((p) => !p.deleted_at)
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()),
    [learning_paths]
  );

  const activePath =
    activePaths.find((p) => p.id === selectedPathId) || activePaths[0] || null;

  const pathTopics = useMemo(
    () =>
      activePath
        ? learning_topics
            .filter((t) => !t.deleted_at && t.path_id === activePath.id)
            .sort((a, b) => a.sort_order - b.sort_order)
        : [],
    [learning_topics, activePath]
  );

  const pathSessions = useMemo(
    () =>
      activePath
        ? study_sessions
            .filter((s) => !s.deleted_at && s.path_id === activePath.id)
            .sort((a, b) => b.session_date.localeCompare(a.session_date))
        : [],
    [study_sessions, activePath]
  );

  const handleCreatePath = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pathTitle.trim()) return;
    const created = await createRecord<LearningPath>('learning_paths', {
      title: pathTitle.trim(),
      description: pathDesc.trim(),
      subject: pathSubject.trim() || 'General',
      target_date: pathTarget || null,
      status: 'active',
    });
    setSelectedPathId(created.id);
    setPathTitle('');
    setPathDesc('');
    setPathTarget('');
    setPathModalOpen(false);
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePath || !topicTitle.trim()) return;
    await createRecord<LearningTopic>('learning_topics', {
      path_id: activePath.id,
      parent_id: null,
      title: topicTitle.trim(),
      kind: topicKind,
      resource_url: safeUrl(topicUrl),
      is_completed: false,
      study_minutes: 0,
      linked_note_ids: [],
      sort_order: Date.now(),
      completed_at: null,
    });
    setTopicTitle('');
    setTopicUrl('');
  };

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePath || sessionMin <= 0) return;
    await createRecord<StudySession>('study_sessions', {
      path_id: activePath.id,
      topic_id: sessionTopicId || null,
      duration_min: sessionMin,
      notes: sessionNotes.trim(),
      session_date: todayInTimezone(preferences.timezone),
    });
    if (sessionTopicId) {
      const topic = learning_topics.find((t) => t.id === sessionTopicId);
      if (topic) {
        await upsertRecord('learning_topics', {
          ...topic,
          study_minutes: (topic.study_minutes || 0) + sessionMin,
        });
      }
    }
    setSessionNotes('');
    setSessionTopicId('');
    setSessionModalOpen(false);
  };

  const getPathProgress = (pathId: string) => {
    const items = learning_topics.filter((t) => !t.deleted_at && t.path_id === pathId);
    if (items.length === 0) return 0;
    return Math.round((items.filter((i) => i.is_completed).length / items.length) * 100);
  };

  const totalPathMinutes = pathSessions.reduce((acc, s) => acc + s.duration_min, 0);

  return (
    <div className="space-y-5 sb-fade-in">
      <PageHeader
        title="Learning"
        description="Build custom learning roadmaps, track topics and practical exercises, and log study sessions."
        actions={
          <Button variant="primary" onClick={() => setPathModalOpen(true)}>
            <Plus className="h-4 w-4" /> New Roadmap
          </Button>
        }
      />

      {activePaths.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No learning roadmaps yet"
          description="Create your own roadmap for subjects, courses, books, or projects — nothing hardcoded."
          action={
            <Button variant="primary" onClick={() => setPathModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Create Roadmap
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[270px_1fr]">
          {/* Paths List */}
          <div className="space-y-2">
            {activePaths.map((p) => {
              const prog = getPathProgress(p.id);
              const isSelected = activePath?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPathId(p.id)}
                  className={cn(
                    'w-full rounded-lg border p-3 text-left transition-colors',
                    isSelected
                      ? 'border-[var(--border-strong)] bg-[var(--surface-subtle)]'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)]/50'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13.5px] font-semibold text-[var(--text)]">{p.title}</span>
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">{prog}%</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{p.subject}</p>
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--border)]">
                    <div className="h-full bg-[var(--primary)]" style={{ width: `${prog}%` }} />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Path Detail */}
          {activePath && (
            <div className="space-y-4">
              <Card className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Badge>{activePath.subject}</Badge>
                    <h2 className="mt-1.5 text-[18px] font-semibold text-[var(--text)]">{activePath.title}</h2>
                    {activePath.description && (
                      <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{activePath.description}</p>
                    )}
                    <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">
                      {getPathProgress(activePath.id)}% complete · {formatDurationMinutes(totalPathMinutes)} logged
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setSessionModalOpen(true)}>
                      <Clock className="h-3.5 w-3.5" /> Log Study
                    </Button>
                    <Button
                      variant="ghost"
                      size="iconSm"
                      onClick={() => void softDeleteRecord('learning_paths', activePath.id)}
                      aria-label="Delete roadmap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>

              {/* Add Topic */}
              <Card className="p-4">
                <h3 className="mb-3 text-[13.5px] font-semibold">Topics, Exercises & Projects</h3>
                <form onSubmit={handleAddTopic} className="mb-3 flex flex-wrap gap-2">
                  <Input
                    value={topicTitle}
                    onChange={(e) => setTopicTitle(e.target.value)}
                    placeholder="Add topic or exercise…"
                    className="min-w-[180px] flex-1"
                  />
                  <Select
                    value={topicKind}
                    onChange={(e) => setTopicKind(e.target.value as LearningTopicKind)}
                  >
                    <option value="topic">Topic</option>
                    <option value="exercise">Exercise</option>
                    <option value="project">Project</option>
                    <option value="milestone">Milestone</option>
                  </Select>
                  <Input
                    value={topicUrl}
                    onChange={(e) => setTopicUrl(e.target.value)}
                    placeholder="Resource URL (optional)"
                    className="w-48"
                  />
                  <Button type="submit" variant="primary" disabled={!topicTitle.trim()}>
                    Add
                  </Button>
                </form>

                {pathTopics.length === 0 ? (
                  <p className="py-5 text-center text-xs text-[var(--text-muted)]">
                    No topics added yet. Start outlining your roadmap above.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {pathTopics.map((topic) => {
                      const attachedNotes = notes.filter(
                        (n) => !n.deleted_at && n.linked_topic_ids.includes(topic.id)
                      );
                      return (
                        <div key={topic.id} className="flex items-start gap-2.5 py-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              void upsertRecord('learning_topics', {
                                ...topic,
                                is_completed: !topic.is_completed,
                                completed_at: !topic.is_completed ? nowIso() : null,
                              })
                            }
                            className="mt-0.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                          >
                            {topic.is_completed ? (
                              <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                            ) : (
                              <Circle className="h-4 w-4" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={cn(
                                  'text-[13.5px] font-medium',
                                  topic.is_completed && 'line-through text-[var(--text-muted)]'
                                )}
                              >
                                {topic.title}
                              </span>
                              <Badge>{topic.kind}</Badge>
                              {topic.study_minutes > 0 && (
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  {formatDurationMinutes(topic.study_minutes)}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
                              {topic.resource_url && (
                                <a
                                  href={topic.resource_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline hover:text-[var(--text)]"
                                >
                                  Open resource
                                </a>
                              )}
                              {attachedNotes.map((n) => (
                                <span key={n.id}>Note: {n.title}</span>
                              ))}
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="iconSm"
                            onClick={() => void softDeleteRecord('learning_topics', topic.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* Recent Study Sessions */}
              <Card className="p-4">
                <h3 className="mb-3 text-[13.5px] font-semibold">Study Session Log</h3>
                {pathSessions.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                    No study sessions logged yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {pathSessions.slice(0, 10).map((s) => {
                      const topic = s.topic_id ? pathTopics.find((t) => t.id === s.topic_id) : null;
                      return (
                        <div key={s.id} className="flex items-start justify-between gap-2 py-2 text-[12.5px]">
                          <div>
                            <p className="font-medium text-[var(--text)]">
                              {formatDurationMinutes(s.duration_min)}
                              {topic ? ` · ${topic.title}` : ''}
                            </p>
                            {s.notes && <p className="text-[var(--text-muted)]">{s.notes}</p>}
                          </div>
                          <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{s.session_date}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      {/* New Path Modal */}
      <Modal open={pathModalOpen} onClose={() => setPathModalOpen(false)} title="Create Learning Roadmap" size="md">
        <form onSubmit={handleCreatePath} className="space-y-3.5">
          <Input
            autoFocus
            required
            value={pathTitle}
            onChange={(e) => setPathTitle(e.target.value)}
            placeholder="e.g., Operating Systems Fundamentals"
          />
          <Textarea
            rows={2}
            value={pathDesc}
            onChange={(e) => setPathDesc(e.target.value)}
            placeholder="Scope and learning objectives…"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              value={pathSubject}
              onChange={(e) => setPathSubject(e.target.value)}
              placeholder="Subject"
            />
            <Input
              type="date"
              value={pathTarget}
              onChange={(e) => setPathTarget(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setPathModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!pathTitle.trim()}>
              Create Roadmap
            </Button>
          </div>
        </form>
      </Modal>

      {/* Log Study Session Modal */}
      <Modal open={sessionModalOpen} onClose={() => setSessionModalOpen(false)} title="Log Study Session" size="sm">
        <form onSubmit={handleLogSession} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Duration (minutes)</label>
            <Input
              type="number"
              min={1}
              max={600}
              required
              value={sessionMin}
              onChange={(e) => setSessionMin(Number(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">Topic (optional)</label>
            <Select
              className="w-full"
              value={sessionTopicId}
              onChange={(e) => setSessionTopicId(e.target.value)}
            >
              <option value="">General roadmap study</option>
              {pathTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </div>
          <Textarea
            rows={2}
            value={sessionNotes}
            onChange={(e) => setSessionNotes(e.target.value)}
            placeholder="Key takeaways…"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setSessionModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Session
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
