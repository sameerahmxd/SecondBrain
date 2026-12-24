import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  FolderPlus,
  Plus,
  Search,
  Star,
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
import { cn, safeUrl } from '../lib/utils';
import type { Folder, ReadingStatus, Resource, ResourceType } from '../types/models';

const RESOURCE_TYPES: Array<{ value: ResourceType; label: string }> = [
  { value: 'website', label: 'Website' },
  { value: 'article', label: 'Article' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'course', label: 'Course' },
  { value: 'docs', label: 'Documentation' },
  { value: 'github', label: 'GitHub Repo' },
  { value: 'pdf', label: 'PDF Reference' },
  { value: 'bookmark', label: 'Bookmark' },
];

export default function ResourcesPage() {
  const { resources, folders, createRecord, upsertRecord, softDeleteRecord } = useWorkspaceStore();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ResourceType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ReadingStatus>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [type, setType] = useState<ResourceType>('article');
  const [description, setDescription] = useState('');
  const [folderId, setFolderId] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');

  const resourceFolders = useMemo(
    () => folders.filter((f) => !f.deleted_at && f.scope === 'resources'),
    [folders]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources
      .filter((r) => {
        if (r.deleted_at) return false;
        if (typeFilter !== 'all' && r.type !== typeFilter) return false;
        if (statusFilter !== 'all' && r.reading_status !== statusFilter) return false;
        if (folderFilter !== 'all' && r.folder_id !== folderFilter) return false;
        if (onlyFavorites && !r.is_favorite) return false;
        if (!q) return true;
        return (
          r.title.toLowerCase().includes(q) ||
          r.url.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [resources, search, typeFilter, statusFilter, folderFilter, onlyFavorites]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = safeUrl(url);
    if (!title.trim() || !cleanUrl) return;
    await createRecord<Resource>('resources', {
      folder_id: folderId || null,
      title: title.trim(),
      url: cleanUrl,
      type,
      description: description.trim(),
      reading_status: 'to_read',
      is_favorite: false,
      tags: tagsRaw
        .split(',')
        .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
        .filter(Boolean),
    });
    setTitle('');
    setUrl('');
    setDescription('');
    setTagsRaw('');
    setFolderId('');
    setModalOpen(false);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await createRecord<Folder>('folders', {
      scope: 'resources',
      name: newFolderName.trim(),
      parent_id: null,
      sort_order: Date.now(),
    });
    setNewFolderName('');
    setFolderModalOpen(false);
  };

  return (
    <div className="space-y-5 sb-fade-in">
      <PageHeader
        title="Resources"
        description="Curate articles, docs, GitHub repositories, YouTube videos, courses, and PDF references."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setFolderModalOpen(true)}>
              <FolderPlus className="h-3.5 w-3.5" /> Folder
            </Button>
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Resource
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search links, descriptions, tags…"
            className="pl-8"
          />
        </div>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'all' | ResourceType)}>
          <option value="all">All types</option>
          {RESOURCE_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ReadingStatus)}
        >
          <option value="all">All statuses</option>
          <option value="to_read">To Read</option>
          <option value="reading">Reading</option>
          <option value="completed">Completed</option>
        </Select>
        {resourceFolders.length > 0 && (
          <Select value={folderFilter} onChange={(e) => setFolderFilter(e.target.value)}>
            <option value="all">All folders</option>
            {resourceFolders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        )}
        <Button
          variant={onlyFavorites ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setOnlyFavorites((f) => !f)}
        >
          <Star className="h-3.5 w-3.5" /> Favorites
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved resources"
          description="Save documentation, tutorials, papers, or repos to reference anytime."
          action={
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Save First Resource
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((res) => (
            <Card key={res.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <Badge>{RESOURCE_TYPES.find((t) => t.value === res.type)?.label || res.type}</Badge>
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() =>
                      void upsertRecord('resources', { ...res, is_favorite: !res.is_favorite })
                    }
                    aria-label="Toggle favorite"
                  >
                    <Star
                      className={cn(
                        'h-3.5 w-3.5',
                        res.is_favorite && 'fill-current text-[var(--warning)]'
                      )}
                    />
                  </Button>
                  <Button
                    variant="ghost"
                    size="iconSm"
                    onClick={() => void softDeleteRecord('resources', res.id)}
                    aria-label="Delete resource"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <a
                href={res.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex items-center gap-1.5 text-[14px] font-semibold text-[var(--text)] hover:underline"
              >
                <span className="truncate">{res.title}</span>
                <ExternalLink className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
              </a>

              <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{res.url}</p>

              {res.description && (
                <p className="mt-2 line-clamp-2 text-[12.5px] text-[var(--text-secondary)]">
                  {res.description}
                </p>
              )}

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                <div className="flex flex-wrap gap-1">
                  {res.tags.slice(0, 3).map((tag) => (
                    <span key={tag} className="text-[11px] text-[var(--text-muted)]">
                      #{tag}
                    </span>
                  ))}
                </div>
                <Select
                  value={res.reading_status}
                  onChange={(e) =>
                    void upsertRecord('resources', {
                      ...res,
                      reading_status: e.target.value as ReadingStatus,
                    })
                  }
                  className="h-6 px-1.5 text-[11px]"
                >
                  <option value="to_read">To Read</option>
                  <option value="reading">Reading</option>
                  <option value="completed">Completed</option>
                </Select>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Save Resource" size="md">
        <form onSubmit={handleSave} className="space-y-3.5">
          <Input
            autoFocus
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
          />
          <Input
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select className="w-full" value={type} onChange={(e) => setType(e.target.value as ResourceType)}>
              {RESOURCE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
            <Select className="w-full" value={folderId} onChange={(e) => setFolderId(e.target.value)}>
              <option value="">No folder</option>
              {resourceFolders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </div>
          <Textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Why is this useful?"
          />
          <Input
            value={tagsRaw}
            onChange={(e) => setTagsRaw(e.target.value)}
            placeholder="Tags (comma-separated, e.g., react, postgres, dsa)"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Resource
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={folderModalOpen} onClose={() => setFolderModalOpen(false)} title="New Resources Folder" size="sm">
        <form onSubmit={handleCreateFolder} className="space-y-3">
          <Input
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="e.g., Systems Engineering"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setFolderModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!newFolderName.trim()}>
              Create
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
