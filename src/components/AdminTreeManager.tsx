import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  Edit3,
  FolderPlus,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  CHERISH_TREE_SETUP_SQL,
  deleteTreePhoto,
  fetchAllTreeSectionNamesAdmin,
  fetchTreePhotosAdmin,
  formatCalendarDate,
  isTreeSchemaMissingError,
  toggleTreePhotoPublish,
  TreePhotoRow,
  updateTreePhotoMetadata,
  uploadTreePhoto,
} from '../services/gardenApi';

interface AdminTreeManagerProps {
  onNotify: (message: string) => void;
  onStatsChange?: (totalPhotos: number) => void;
}

const ADMIN_PAGE_SIZE = 24;
const UPLOAD_CONCURRENCY = 3;

function isBucketMissingError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg = String((err as { message?: string }).message || '').toLowerCase();
  return (
    msg.includes('bucket') &&
    (msg.includes('not found') || msg.includes('does not exist'))
  );
}

export const AdminTreeManager: React.FC<AdminTreeManagerProps> = ({
  onNotify,
  onStatsChange,
}) => {
  // Schema / connection state
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  // Batch uploader state
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [sectionName, setSectionName] = useState('Our Memories');
  const [titleInput, setTitleInput] = useState('');
  const [captionInput, setCaptionInput] = useState('');
  const [takenDate, setTakenDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [publishOnUpload, setPublishOnUpload] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    done: number;
    total: number;
    failed: number;
    lastError: string | null;
  } | null>(null);

  // Paginated manager state
  const [existingSections, setExistingSections] = useState<string[]>([]);
  const [filterSection, setFilterSection] = useState<string>('__ALL__');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'draft'>(
    'all'
  );
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [photos, setPhotos] = useState<TreePhotoRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Inline edit & 2-step delete
  const [editingPhoto, setEditingPhoto] = useState<TreePhotoRow | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editSection, setEditSection] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editPublished, setEditPublished] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(0);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadSections = useCallback(async () => {
    try {
      const names = await fetchAllTreeSectionNamesAdmin();
      setExistingSections(names);
    } catch {
      // Handled by main list fetch
    }
  }, []);

  const loadPhotos = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const { rows, totalCount: count } = await fetchTreePhotosAdmin({
        sectionName: filterSection,
        status: filterStatus,
        search: searchQuery,
        offset: page * ADMIN_PAGE_SIZE,
        pageSize: ADMIN_PAGE_SIZE,
      });
      setPhotos(rows);
      setTotalCount(count);
      setSchemaMissing(false);
      onStatsChange?.(count);
    } catch (err) {
      if (isTreeSchemaMissingError(err)) {
        setSchemaMissing(true);
      } else {
        setListError(
          err instanceof Error ? err.message : 'Could not load tree photos.'
        );
      }
    } finally {
      setLoadingList(false);
    }
  }, [filterSection, filterStatus, searchQuery, page, onStatsChange]);

  useEffect(() => {
    loadSections();
  }, [loadSections]);

  useEffect(() => {
    loadPhotos();
  }, [loadPhotos]);

  const handleFilesAdded = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const valid = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/')
    );
    if (valid.length === 0) {
      onNotify('Please pick image files (JPG, PNG, WebP, HEIC).');
      return;
    }
    setQueuedFiles((prev) => [...prev, ...valid]);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    handleFilesAdded(e.dataTransfer.files);
  };

  const handleBatchUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (queuedFiles.length === 0 || uploading) return;

    const targetSection = sectionName.trim() || 'Our Memories';
    const total = queuedFiles.length;
    setUploading(true);
    setUploadProgress({ done: 0, total, failed: 0, lastError: null });

    let nextIndex = 0;
    let doneCount = 0;
    let failedCount = 0;
    let firstError: string | null = null;
    let bucketMissing = false;

    const worker = async () => {
      while (true) {
        const idx = nextIndex++;
        if (idx >= queuedFiles.length) break;
        const file = queuedFiles[idx];
        const baseTitle = titleInput.trim();
        const computedTitle = baseTitle
          ? total === 1
            ? baseTitle
            : `${baseTitle} ${idx + 1}`
          : undefined;

        try {
          await uploadTreePhoto({
            file,
            sectionName: targetSection,
            title: computedTitle,
            caption: captionInput.trim() || undefined,
            takenDate: takenDate || undefined,
            isPublished: publishOnUpload,
          });
        } catch (err) {
          failedCount += 1;
          if (isTreeSchemaMissingError(err) || isBucketMissingError(err)) {
            bucketMissing = true;
          }
          if (!firstError) {
            firstError =
              err instanceof Error ? err.message : `Failed uploading ${file.name}`;
          }
        } finally {
          doneCount += 1;
          setUploadProgress({
            done: doneCount,
            total,
            failed: failedCount,
            lastError: firstError,
          });
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(UPLOAD_CONCURRENCY, total) },
      () => worker()
    );
    await Promise.all(workers);

    setUploading(false);

    if (bucketMissing) {
      setSchemaMissing(true);
      onNotify('Run the one-time Cherish Tree SQL setup in Supabase first.');
      return;
    }

    const succeeded = total - failedCount;
    if (succeeded > 0) {
      onNotify(
        `Uploaded ${succeeded} ${succeeded === 1 ? 'photo' : 'photos'} to "${targetSection}" ♡`
      );
      if (failedCount === 0) {
        setQueuedFiles([]);
        setTitleInput('');
        setCaptionInput('');
      }
      setPage(0);
      await Promise.all([loadSections(), loadPhotos()]);
    } else if (firstError) {
      onNotify(firstError);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(CHERISH_TREE_SETUP_SQL);
      setCopiedSql(true);
      onNotify('Cherish Tree SQL copied! Run it in Supabase SQL Editor.');
      window.setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      onNotify('Could not copy automatically — select the SQL block manually.');
    }
  };

  const openEditor = (photo: TreePhotoRow) => {
    setEditingPhoto(photo);
    setEditTitle(photo.title || '');
    setEditCaption(photo.caption || '');
    setEditSection(photo.section_name || 'Our Memories');
    setEditDate(photo.taken_date || '');
    setEditPublished(!!photo.is_published);
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPhoto) return;
    setSavingEdit(true);
    try {
      await updateTreePhotoMetadata({
        id: editingPhoto.id,
        title: editTitle,
        caption: editCaption,
        section_name: editSection,
        taken_date: editDate || undefined,
        is_published: editPublished,
      });
      setEditingPhoto(null);
      onNotify('Updated photo memory ♡');
      await Promise.all([loadSections(), loadPhotos()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update photo.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickTogglePublish = async (photo: TreePhotoRow) => {
    try {
      await toggleTreePhotoPublish(photo.id, !photo.is_published);
      onNotify(
        !photo.is_published
          ? 'Published to The Cherish Tree ♡'
          : 'Moved photo to drafts'
      );
      await loadPhotos();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to change publish status.'
      );
    }
  };

  const handleDeletePhoto = async (photo: TreePhotoRow) => {
    if (confirmDeleteId !== photo.id) {
      setConfirmDeleteId(photo.id);
      return;
    }
    try {
      await deleteTreePhoto(photo.id, photo.storage_path);
      setConfirmDeleteId(null);
      if (editingPhoto?.id === photo.id) {
        setEditingPhoto(null);
      }
      onNotify('Removed photo from The Cherish Tree');
      await Promise.all([loadSections(), loadPhotos()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete photo.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / ADMIN_PAGE_SIZE));

  return (
    <div className="space-y-6">
      {/* ONE-TIME SUPABASE SETUP CARD (SHOWN ONLY IF TABLE OR BUCKET MISSING) */}
      {schemaMissing && (
        <section className="rounded-2xl border border-[#b9d2f5] bg-[#f4f8ff] p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#dceafa] text-[#254d85]">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-normal text-[#254d85]">
                  One-time Cherish Tree Supabase Setup
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#4f6484]">
                  Run this SQL once in your Supabase Dashboard → SQL Editor to
                  create the <code className="font-semibold">cherish_tree_photos</code>{' '}
                  table, indexes for 1,000+ photos, and the{' '}
                  <code className="font-semibold">cherish-tree</code> storage bucket.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2f64ad] px-4 py-2 text-xs font-semibold text-white hover:bg-[#245294]"
              >
                {copiedSql ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied SQL
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy SQL
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  loadSections();
                  loadPhotos();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#c7daf3] bg-white px-4 py-2 text-xs font-semibold text-[#2f64ad] hover:bg-[#eaf2fe]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Connection
              </button>
            </div>
          </div>

          <pre className="mt-4 max-h-60 overflow-auto rounded-xl border border-[#d6e3f5] bg-white p-4 text-[11px] leading-relaxed text-[#2b4263]">
            {CHERISH_TREE_SETUP_SQL}
          </pre>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT: BATCH PHOTO UPLOADER */}
        <section className="rounded-2xl border border-[#dce6f5] bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-normal text-[#254d85]">
                Batch Upload Photos
              </h2>
              <p className="text-xs text-[#647896]">
                Add one or many photos to a section
              </p>
            </div>
          </div>

          <form onSubmit={handleBatchUpload} className="space-y-4">
            {/* Dropzone */}
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
                dragActive
                  ? 'border-[#2f64ad] bg-[#eaf2fe]'
                  : 'border-[#cfe0f6] bg-[#f8fbff] hover:border-[#88b2ea] hover:bg-[#f2f7ff]'
              }`}
            >
              <UploadCloud className="mb-2 h-8 w-8 text-[#3b73c9]" />
              <span className="text-xs font-semibold text-[#254d85]">
                Drop photos here or click to select
              </span>
              <span className="mt-1 text-[11px] text-[#687c99]">
                Pick multiple photos at once for the selected section
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  handleFilesAdded(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>

            {queuedFiles.length > 0 && (
              <div className="flex items-center justify-between rounded-xl border border-[#d6e3f5] bg-[#f4f8ff] px-3.5 py-2.5 text-xs text-[#254d85] tabular-nums">
                <span className="font-semibold">
                  {queuedFiles.length}{' '}
                  {queuedFiles.length === 1 ? 'photo' : 'photos'} queued for
                  upload
                </span>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setQueuedFiles([])}
                  className="text-xs font-semibold text-[#647896] hover:text-[#b9384f] disabled:opacity-50"
                >
                  Clear queue
                </button>
              </div>
            )}

            {/* Section Name + Quick Picks */}
            <div>
              <label
                htmlFor="tree-upload-section"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#394f70]"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[#4b7ec7]" />
                Folded Section Name
              </label>
              <input
                id="tree-upload-section"
                required
                maxLength={80}
                value={sectionName}
                onChange={(e) => setSectionName(e.target.value)}
                placeholder="e.g. Our Memories, December 2026, Beach Trip"
                className="w-full rounded-xl border border-[#d8e4f5] bg-[#f9fbff] px-3.5 py-2.5 text-sm text-[#273449] outline-none focus:border-[#4b7ec7] focus:bg-white"
              />
              {existingSections.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {existingSections.slice(0, 8).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setSectionName(sec)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                        sectionName === sec
                          ? 'border-[#2f64ad] bg-[#eaf2fe] text-[#254d85]'
                          : 'border-[#e3ecf8] bg-[#f8fbff] text-[#5b7192] hover:bg-[#eff5ff]'
                      }`}
                    >
                      {sec}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="tree-upload-title"
                  className="mb-1.5 block text-xs font-semibold text-[#394f70]"
                >
                  Title (optional)
                </label>
                <input
                  id="tree-upload-title"
                  maxLength={120}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Uses filename if blank"
                  className="w-full rounded-xl border border-[#d8e4f5] bg-[#f9fbff] px-3.5 py-2.5 text-xs text-[#273449] outline-none focus:border-[#4b7ec7] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="tree-upload-date"
                  className="mb-1.5 block text-xs font-semibold text-[#394f70]"
                >
                  Memory Date
                </label>
                <input
                  id="tree-upload-date"
                  type="date"
                  value={takenDate}
                  onChange={(e) => setTakenDate(e.target.value)}
                  className="w-full rounded-xl border border-[#d8e4f5] bg-[#f9fbff] px-3.5 py-2.5 text-xs text-[#273449] outline-none focus:border-[#4b7ec7] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="tree-upload-caption"
                className="mb-1.5 block text-xs font-semibold text-[#394f70]"
              >
                Caption (optional)
              </label>
              <textarea
                id="tree-upload-caption"
                rows={2}
                value={captionInput}
                onChange={(e) => setCaptionInput(e.target.value)}
                placeholder="A sweet note for these photos…"
                className="w-full resize-y rounded-xl border border-[#d8e4f5] bg-[#f9fbff] px-3.5 py-2 text-xs leading-relaxed text-[#273449] outline-none focus:border-[#4b7ec7] focus:bg-white"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#4a5e7d]">
              <input
                type="checkbox"
                checked={publishOnUpload}
                onChange={(e) => setPublishOnUpload(e.target.checked)}
                className="h-4 w-4 accent-[#2f64ad]"
              />
              Publish immediately on The Cherish Tree
            </label>

            <button
              type="submit"
              disabled={uploading || queuedFiles.length === 0}
              className="w-full rounded-xl bg-[#2f64ad] py-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#245294] disabled:opacity-50"
            >
              {uploading
                ? `Uploading ${uploadProgress?.done ?? 0} of ${uploadProgress?.total ?? queuedFiles.length}…`
                : `Upload ${queuedFiles.length || ''} ${queuedFiles.length === 1 ? 'Photo' : 'Photos'} to Tree ♡`}
            </button>

            {uploadProgress && (
              <div className="space-y-1.5 rounded-xl border border-[#dce6f5] bg-[#f8fbff] p-3 text-xs">
                <div className="flex items-center justify-between text-[#254d85] tabular-nums">
                  <span className="font-semibold">
                    Progress: {uploadProgress.done} / {uploadProgress.total}
                  </span>
                  {uploadProgress.failed > 0 && (
                    <span className="font-semibold text-[#b9384f]">
                      {uploadProgress.failed} failed
                    </span>
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#e3ecf8]">
                  <div
                    className="h-full bg-[#2f64ad] transition-all duration-200"
                    style={{
                      width: `${Math.round(
                        (uploadProgress.done / Math.max(1, uploadProgress.total)) *
                          100
                      )}%`,
                    }}
                  />
                </div>
                {uploadProgress.lastError && (
                  <p className="text-[11px] text-[#b9384f]">
                    {uploadProgress.lastError}
                  </p>
                )}
              </div>
            )}
          </form>
        </section>

        {/* RIGHT: SCALABLE PAGINATED PHOTO MANAGER (24 PER PAGE) */}
        <section className="rounded-2xl border border-[#dce6f5] bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-normal text-[#254d85]">
                Tree Photo Library
              </h2>
              <p className="text-xs text-[#647896] tabular-nums">
                {totalCount} {totalCount === 1 ? 'photo' : 'photos'} matching
                filters · showing {ADMIN_PAGE_SIZE} per page
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                loadSections();
                loadPhotos();
              }}
              disabled={loadingList}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#dce6f5] bg-[#f8fbff] px-3 py-2 text-xs font-semibold text-[#2f64ad] hover:bg-[#eaf2fe] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>

          {/* Filters */}
          <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-12">
            <div className="relative sm:col-span-5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#788cab]" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, caption, section…"
                className="w-full rounded-xl border border-[#e3ecf8] bg-[#f8fbff] py-2 pl-8 pr-3 text-xs text-[#273449] outline-none focus:border-[#5e90d8] focus:bg-white"
              />
            </div>

            <select
              value={filterSection}
              onChange={(e) => {
                setFilterSection(e.target.value);
                setPage(0);
              }}
              aria-label="Filter by folded section"
              className="rounded-xl border border-[#e3ecf8] bg-[#f8fbff] px-3 py-2 text-xs font-medium text-[#273449] outline-none focus:border-[#5e90d8] sm:col-span-4"
            >
              <option value="__ALL__">All Sections</option>
              {existingSections.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-xl bg-[#eff4fc] p-1 sm:col-span-3">
              {(['all', 'published', 'draft'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setFilterStatus(st);
                    setPage(0);
                  }}
                  className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold capitalize transition-colors ${
                    filterStatus === st
                      ? 'bg-white text-[#254d85] shadow-xs'
                      : 'text-[#5b7192] hover:text-[#254d85]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Inline Edit Panel */}
          {editingPhoto && (
            <form
              onSubmit={handleSaveEdit}
              className="mb-4 rounded-xl border border-[#b9d2f5] bg-[#f4f8ff] p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#254d85]">
                  Edit Photo Details
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingPhoto(null)}
                  className="rounded-md p-1 text-[#5b7192] hover:bg-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  required
                  maxLength={120}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Title"
                  className="rounded-lg border border-[#d8e4f5] bg-white px-3 py-2 text-xs text-[#273449]"
                />
                <input
                  required
                  maxLength={80}
                  value={editSection}
                  onChange={(e) => setEditSection(e.target.value)}
                  placeholder="Section Name"
                  className="rounded-lg border border-[#d8e4f5] bg-white px-3 py-2 text-xs text-[#273449]"
                />
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="rounded-lg border border-[#d8e4f5] bg-white px-3 py-2 text-xs text-[#273449]"
                />
                <label className="flex items-center gap-2 px-1 text-xs font-medium text-[#394f70]">
                  <input
                    type="checkbox"
                    checked={editPublished}
                    onChange={(e) => setEditPublished(e.target.checked)}
                    className="h-4 w-4 accent-[#2f64ad]"
                  />
                  Published
                </label>
              </div>

              <textarea
                rows={2}
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                placeholder="Caption…"
                className="mt-2.5 w-full rounded-lg border border-[#d8e4f5] bg-white px-3 py-2 text-xs text-[#273449]"
              />

              <div className="mt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPhoto(null)}
                  className="rounded-lg border border-[#dce6f5] bg-white px-3 py-1.5 text-xs font-semibold text-[#5b7192]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg bg-[#2f64ad] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#245294] disabled:opacity-50"
                >
                  {savingEdit ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {listError ? (
            <div className="rounded-xl border border-dashed border-[#f0c7d0] bg-[#fff8f9] px-4 py-8 text-center text-xs text-[#9e3148]">
              {listError}
            </div>
          ) : loadingList ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[0, 1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-20 animate-pulse rounded-xl bg-[#f1f6fd]"
                />
              ))}
            </div>
          ) : photos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#dce6f5] px-4 py-12 text-center text-xs text-[#647896]">
              {schemaMissing
                ? 'Run the Cherish Tree SQL above first to start uploading photos.'
                : 'No photos in this filter yet. Upload your first batch on the left ♡'}
            </div>
          ) : (
            <>
              <div className="grid max-h-[620px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {photos.map((photo) => {
                  const confirming = confirmDeleteId === photo.id;
                  const broken = !!brokenImages[photo.id];
                  return (
                    <div
                      key={photo.id}
                      className="flex items-center gap-3 rounded-xl border border-[#e7eef9] bg-[#fcfdff] p-2.5"
                    >
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#eaf2fe]">
                        {broken ? (
                          <div className="grid h-full w-full place-items-center text-[#5b7192]">
                            <ImageIcon className="h-5 w-5 opacity-60" />
                          </div>
                        ) : (
                          <img
                            src={photo.image_url}
                            alt={photo.title || 'Tree memory'}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenImages((p) => ({
                                ...p,
                                [photo.id]: true,
                              }))
                            }
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[#253b5e]">
                          {photo.title || 'Untitled Moment'}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[#5c7496]">
                          {photo.section_name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#6d809c] tabular-nums">
                          <span
                            className={
                              photo.is_published
                                ? 'font-semibold text-[#2d7a4f]'
                                : 'font-semibold text-[#6f7f96]'
                            }
                          >
                            {photo.is_published ? 'Published' : 'Draft'}
                          </span>
                          {' · '}
                          {formatCalendarDate(
                            photo.taken_date || photo.created_at
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleQuickTogglePublish(photo)}
                            title={
                              photo.is_published
                                ? 'Move to draft'
                                : 'Publish photo'
                            }
                            className="grid h-7 w-7 place-items-center rounded-md bg-[#eef4fc] text-[#2f64ad] hover:bg-[#dceafa]"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditor(photo)}
                            title="Edit metadata"
                            className="grid h-7 w-7 place-items-center rounded-md bg-[#eef4fc] text-[#2f64ad] hover:bg-[#dceafa]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeletePhoto(photo)}
                          title={
                            confirming
                              ? 'Click again to delete permanently'
                              : 'Delete photo'
                          }
                          className={`inline-flex h-7 items-center justify-center rounded-md px-1.5 text-[11px] font-semibold transition-colors ${
                            confirming
                              ? 'bg-[#c9344c] text-white'
                              : 'bg-[#fff1f3] text-[#b9384f] hover:bg-[#ffe3e8]'
                          }`}
                        >
                          {confirming ? (
                            'Confirm'
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination Footer */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#ebf1fa] pt-3 text-xs text-[#5d718f] tabular-nums">
                <span>
                  Page {page + 1} of {totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page === 0 || loadingList}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#dce6f5] bg-white px-2.5 py-1.5 font-medium text-[#2f64ad] hover:bg-[#f4f8ff] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page + 1 >= totalPages || loadingList}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#dce6f5] bg-white px-2.5 py-1.5 font-medium text-[#2f64ad] hover:bg-[#f4f8ff] disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
