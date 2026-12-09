import { createClient, User } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://jeakihgmptjymojjmcka.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_GAY0mRoneARwI6RcRKT2lg_PtEiItCZ';
export const ADMIN_USER_ID = '7c4ee1d5-fcca-4ca4-873f-1df1d3f7550b';
export const TREE_STORAGE_BUCKET = 'cherish-tree';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export type GardenNoteType = 'daily' | 'sticky';

export interface DailyNoteRow {
  id: string;
  title: string | null;
  content: string | null;
  note_date: string | null;
  is_published: boolean;
  created_at: string;
  updated_at?: string | null;
}

export interface StickyNoteRow {
  id: string;
  title: string | null;
  content: string | null;
  is_published: boolean;
  created_at: string;
  updated_at?: string | null;
}

export interface TreePhotoRow {
  id: string;
  title: string | null;
  caption: string | null;
  section_name: string;
  image_url: string;
  storage_path: string | null;
  taken_date: string | null;
  is_published: boolean;
  created_at: string;
  updated_at?: string | null;
}

export interface TreeSectionSummary {
  sectionName: string;
  count: number;
  latestDate: string | null;
}

export interface DailyWordEntry {
  title: string;
  content: string;
  formattedDate: string;
}

export const CHERISH_TREE_SETUP_SQL = `-- CHERISH TREE: TABLE, INDEXES, STORAGE BUCKET & RLS
CREATE TABLE IF NOT EXISTS public.cherish_tree_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT,
  caption TEXT,
  section_name TEXT NOT NULL DEFAULT 'Our Memories',
  image_url TEXT NOT NULL,
  storage_path TEXT,
  taken_date DATE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cherish_tree_section_date
  ON public.cherish_tree_photos (is_published, section_name, taken_date DESC NULLS LAST, created_at DESC);

ALTER TABLE public.cherish_tree_photos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read published tree photos" ON public.cherish_tree_photos;
CREATE POLICY "Public can read published tree photos"
  ON public.cherish_tree_photos
  FOR SELECT
  TO anon, authenticated
  USING (is_published = TRUE);

DROP POLICY IF EXISTS "Admin can manage tree photos" ON public.cherish_tree_photos;
CREATE POLICY "Admin can manage tree photos"
  ON public.cherish_tree_photos
  FOR ALL
  TO authenticated
  USING (auth.uid() = '${ADMIN_USER_ID}')
  WITH CHECK (auth.uid() = '${ADMIN_USER_ID}');

-- Storage bucket for Cherish Tree photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('${TREE_STORAGE_BUCKET}', '${TREE_STORAGE_BUCKET}', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DROP POLICY IF EXISTS "Public can view cherish tree images" ON storage.objects;
CREATE POLICY "Public can view cherish tree images"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = '${TREE_STORAGE_BUCKET}');

DROP POLICY IF EXISTS "Admin can upload cherish tree images" ON storage.objects;
CREATE POLICY "Admin can upload cherish tree images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = '${TREE_STORAGE_BUCKET}' AND auth.uid() = '${ADMIN_USER_ID}');

DROP POLICY IF EXISTS "Admin can update cherish tree images" ON storage.objects;
CREATE POLICY "Admin can update cherish tree images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = '${TREE_STORAGE_BUCKET}' AND auth.uid() = '${ADMIN_USER_ID}');

DROP POLICY IF EXISTS "Admin can delete cherish tree images" ON storage.objects;
CREATE POLICY "Admin can delete cherish tree images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = '${TREE_STORAGE_BUCKET}' AND auth.uid() = '${ADMIN_USER_ID}');

NOTIFY pgrst, 'reload schema';`;

export function formatCalendarDate(rawDate: string | null | undefined): string {
  if (!rawDate) return '';
  const dateOnly = rawDate.split('T')[0];
  const parts = dateOnly.split('-');
  if (parts.length === 3) {
    const localDate = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2])
    );
    if (!Number.isNaN(localDate.getTime())) {
      return localDate.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  const parsed = new Date(rawDate);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return '';
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return 'Date not available';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Date not available';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

export async function fetchLatestDailyWord(): Promise<DailyWordEntry | null> {
  try {
    const { data, error } = await supabase
      .from('daily_notes')
      .select('title, content, note_date, created_at')
      .eq('is_published', true)
      .order('note_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;

    return {
      title: data.title || 'A little reminder ♡',
      content: data.content || '',
      formattedDate: formatCalendarDate(data.note_date || data.created_at),
    };
  } catch {
    return null;
  }
}

export async function fetchPublishedStickyNotes(): Promise<StickyNoteRow[]> {
  const { data, error } = await supabase
    .from('sticky_notes')
    .select('id, title, content, is_published, created_at')
    .eq('is_published', true)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data as StickyNoteRow[]) ?? [];
}

export async function fetchPublishedDailyNotesBatch(
  offset: number,
  pageSize: number
): Promise<DailyNoteRow[]> {
  const { data, error } = await supabase
    .from('daily_notes')
    .select('id, title, content, note_date, is_published, created_at')
    .eq('is_published', true)
    .order('note_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (error) throw error;
  return (data as DailyNoteRow[]) ?? [];
}

/* ================= CHERISH TREE (SCALABLE 500–1K+ PHOTOS) ================= */

export function isTreeSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    (err.message || '').toLowerCase().includes('cherish_tree_photos')
  );
}

/**
 * Fetches lightweight section metadata (no image URLs) so 1,000+ records
 * group cleanly into folded sections in milliseconds.
 */
export async function fetchPublishedTreeSections(): Promise<{
  sections: TreeSectionSummary[];
  totalCount: number;
}> {
  const PAGE = 1000;
  let offset = 0;
  const map = new Map<string, { count: number; latestDate: string | null }>();
  let totalCount = 0;

  while (true) {
    const { data, error } = await supabase
      .from('cherish_tree_photos')
      .select('section_name, taken_date, created_at')
      .eq('is_published', true)
      .order('taken_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .range(offset, offset + PAGE - 1);

    if (error) throw error;
    const rows = data ?? [];
    for (const row of rows) {
      const sec = (row.section_name || 'Our Memories').trim() || 'Our Memories';
      const candidateDate = row.taken_date || row.created_at || null;
      const existing = map.get(sec);
      if (!existing) {
        map.set(sec, { count: 1, latestDate: candidateDate });
      } else {
        existing.count += 1;
        if (
          candidateDate &&
          (!existing.latestDate || candidateDate > existing.latestDate)
        ) {
          existing.latestDate = candidateDate;
        }
      }
      totalCount += 1;
    }

    if (rows.length < PAGE) break;
    offset += PAGE;
  }

  const sections: TreeSectionSummary[] = Array.from(map.entries())
    .map(([sectionName, info]) => ({
      sectionName,
      count: info.count,
      latestDate: info.latestDate,
    }))
    .sort((a, b) => {
      if (a.latestDate && b.latestDate) {
        return b.latestDate.localeCompare(a.latestDate);
      }
      return a.sectionName.localeCompare(b.sectionName);
    });

  return { sections, totalCount };
}

/**
 * Fetches a small slice of featured published photos to hang on the 3D blue tree.
 */
export async function fetchFeaturedTreePhotos(
  limit = 16
): Promise<TreePhotoRow[]> {
  const { data, error } = await supabase
    .from('cherish_tree_photos')
    .select(
      'id, title, caption, section_name, image_url, storage_path, taken_date, is_published, created_at'
    )
    .eq('is_published', true)
    .order('taken_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data as TreePhotoRow[]) ?? [];
}

/**
 * Progressively fetches up to `maxLimit` (default 1,024) published photos for
 * the instanced 3D Cherish Tree canopy in fast chunks without blocking UI.
 */
export async function fetchTreePhotosForCanopy(
  maxLimit = 1024,
  onProgress?: (accumulated: TreePhotoRow[]) => void,
  signal?: { aborted: boolean }
): Promise<TreePhotoRow[]> {
  const CHUNK_SIZE = 256;
  const accumulated: TreePhotoRow[] = [];
  let offset = 0;

  while (accumulated.length < maxLimit) {
    if (signal?.aborted) break;
    const batchSize = Math.min(CHUNK_SIZE, maxLimit - accumulated.length);
    const { data, error } = await supabase
      .from('cherish_tree_photos')
      .select(
        'id, title, caption, section_name, image_url, storage_path, taken_date, is_published, created_at'
      )
      .eq('is_published', true)
      .order('taken_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + batchSize - 1);

    if (error) throw error;
    const rows = (data as TreePhotoRow[]) ?? [];
    if (rows.length === 0) break;

    accumulated.push(...rows);
    onProgress?.([...accumulated]);

    if (rows.length < batchSize) break;
    offset += rows.length;
  }

  return accumulated;
}

/**
 * Paginated fetch for a single folded section (or search query across sections).
 */
export async function fetchTreePhotosBySection(params: {
  sectionName?: string;
  search?: string;
  offset: number;
  pageSize: number;
}): Promise<TreePhotoRow[]> {
  let query = supabase
    .from('cherish_tree_photos')
    .select(
      'id, title, caption, section_name, image_url, storage_path, taken_date, is_published, created_at'
    )
    .eq('is_published', true);

  if (params.sectionName) {
    query = query.eq('section_name', params.sectionName);
  }

  if (params.search && params.search.trim()) {
    const q = params.search.trim().replace(/[%_]/g, '');
    query = query.or(
      `title.ilike.%${q}%,caption.ilike.%${q}%,section_name.ilike.%${q}%`
    );
  }

  const { data, error } = await query
    .order('taken_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(params.offset, params.offset + params.pageSize - 1);

  if (error) throw error;
  return (data as TreePhotoRow[]) ?? [];
}

/**
 * Client-side Canvas image optimization (resizes large camera photos to max 1440px
 * and compresses to WebP/JPEG so 1,000+ photos load rapidly and fit storage cleanly).
 */
export async function optimizePhotoForUpload(
  file: File,
  maxDimension = 1440,
  quality = 0.84
): Promise<{ blob: Blob; ext: string; mimeType: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`${file.name} is not an image file.`);
  }

  // Keep already-small images under 180KB as-is if standard format
  if (
    file.size <= 180 * 1024 &&
    (file.type === 'image/jpeg' || file.type === 'image/webp')
  ) {
    return {
      blob: file,
      ext: file.type === 'image/webp' ? 'webp' : 'jpg',
      mimeType: file.type,
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode ${file.name}`));
      el.src = objectUrl;
    });

    const scale = Math.min(
      1,
      maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
    );
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: file, ext: 'jpg', mimeType: file.type };
    }
    ctx.drawImage(img, 0, 0, width, height);

    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality)
    );
    if (webpBlob && webpBlob.type === 'image/webp') {
      return { blob: webpBlob, ext: 'webp', mimeType: 'image/webp' };
    }

    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );
    if (jpegBlob) {
      return { blob: jpegBlob, ext: 'jpg', mimeType: 'image/jpeg' };
    }

    return { blob: file, ext: 'jpg', mimeType: file.type };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadTreePhoto(params: {
  file: File;
  sectionName: string;
  title?: string;
  caption?: string;
  takenDate?: string;
  isPublished: boolean;
}): Promise<TreePhotoRow> {
  const { blob, ext, mimeType } = await optimizePhotoForUpload(params.file);
  const safeSectionSlug = (params.sectionName || 'memories')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'memories';

  const uniqueId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  const storagePath = `${safeSectionSlug}/${Date.now()}-${uniqueId}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(TREE_STORAGE_BUCKET)
    .upload(storagePath, blob, {
      contentType: mimeType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data: publicUrlData } = supabase.storage
    .from(TREE_STORAGE_BUCKET)
    .getPublicUrl(storagePath);

  const cleanBaseName = params.file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
  const { data: inserted, error: insertError } = await supabase
    .from('cherish_tree_photos')
    .insert({
      title: params.title?.trim() || cleanBaseName || 'A Cherished Moment ♡',
      caption: params.caption?.trim() || null,
      section_name: params.sectionName.trim() || 'Our Memories',
      image_url: publicUrlData.publicUrl,
      storage_path: storagePath,
      taken_date: params.takenDate || new Date().toISOString().slice(0, 10),
      is_published: params.isPublished,
    })
    .select('*')
    .single();

  if (insertError) {
    await supabase.storage.from(TREE_STORAGE_BUCKET).remove([storagePath]).catch(() => {});
    throw insertError;
  }

  return inserted as TreePhotoRow;
}

export async function fetchTreePhotosAdmin(params: {
  sectionName?: string;
  status?: 'all' | 'published' | 'draft';
  search?: string;
  offset: number;
  pageSize: number;
}): Promise<{ rows: TreePhotoRow[]; totalCount: number }> {
  let query = supabase
    .from('cherish_tree_photos')
    .select('*', { count: 'exact' });

  if (params.sectionName && params.sectionName !== '__ALL__') {
    query = query.eq('section_name', params.sectionName);
  }
  if (params.status === 'published') {
    query = query.eq('is_published', true);
  } else if (params.status === 'draft') {
    query = query.eq('is_published', false);
  }
  if (params.search && params.search.trim()) {
    const q = params.search.trim().replace(/[%_]/g, '');
    query = query.or(
      `title.ilike.%${q}%,caption.ilike.%${q}%,section_name.ilike.%${q}%`
    );
  }

  const { data, count, error } = await query
    .order('taken_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .range(params.offset, params.offset + params.pageSize - 1);

  if (error) throw error;
  return {
    rows: (data as TreePhotoRow[]) ?? [],
    totalCount: count ?? 0,
  };
}

export async function fetchAllTreeSectionNamesAdmin(): Promise<string[]> {
  const { data, error } = await supabase
    .from('cherish_tree_photos')
    .select('section_name')
    .limit(1000);

  if (error) throw error;
  const set = new Set<string>();
  for (const row of data ?? []) {
    if (row.section_name) set.add(row.section_name);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export async function updateTreePhotoMetadata(params: {
  id: string;
  title: string;
  caption: string;
  section_name: string;
  taken_date?: string;
  is_published: boolean;
}): Promise<void> {
  const { error } = await supabase
    .from('cherish_tree_photos')
    .update({
      title: params.title.trim() || null,
      caption: params.caption.trim() || null,
      section_name: params.section_name.trim() || 'Our Memories',
      taken_date: params.taken_date || null,
      is_published: params.is_published,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.id);

  if (error) throw error;
}

export async function toggleTreePhotoPublish(
  id: string,
  nextPublished: boolean
): Promise<void> {
  const { error } = await supabase
    .from('cherish_tree_photos')
    .update({
      is_published: nextPublished,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) throw error;
}

export async function deleteTreePhoto(
  id: string,
  storagePath?: string | null
): Promise<void> {
  const { error } = await supabase
    .from('cherish_tree_photos')
    .delete()
    .eq('id', id);
  if (error) throw error;

  if (storagePath) {
    await supabase.storage
      .from(TREE_STORAGE_BUCKET)
      .remove([storagePath])
      .catch(() => {});
  }
}

/* ================= ADMIN OPERATIONS (NOTES) ================= */

export async function getAdminSession(): Promise<User | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user ?? null;
  if (!user) return null;
  if (user.id !== ADMIN_USER_ID) {
    await supabase.auth.signOut();
    return null;
  }
  return user;
}

export async function signInGardenAdmin(
  email: string,
  password: string
): Promise<User> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  const user = data.user;
  if (!user || user.id !== ADMIN_USER_ID) {
    await supabase.auth.signOut();
    throw new Error('This account is not the authorized garden admin.');
  }
  return user;
}

export async function signOutGardenAdmin(): Promise<void> {
  await supabase.auth.signOut();
}

export async function fetchAllNotesAdmin(): Promise<{
  daily: DailyNoteRow[];
  sticky: StickyNoteRow[];
}> {
  const [dailyRes, stickyRes] = await Promise.all([
    supabase
      .from('daily_notes')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('sticky_notes')
      .select('*')
      .order('created_at', { ascending: false }),
  ]);

  if (dailyRes.error) throw dailyRes.error;
  if (stickyRes.error) throw stickyRes.error;

  return {
    daily: (dailyRes.data as DailyNoteRow[]) ?? [],
    sticky: (stickyRes.data as StickyNoteRow[]) ?? [],
  };
}

export async function saveGardenEntry(params: {
  type: GardenNoteType;
  id?: string | null;
  title: string;
  content: string;
  is_published: boolean;
  note_date?: string;
}): Promise<void> {
  const table = params.type === 'daily' ? 'daily_notes' : 'sticky_notes';
  const payload: Record<string, unknown> = {
    title: params.title,
    content: params.content,
    is_published: params.is_published,
    updated_at: new Date().toISOString(),
  };

  if (params.type === 'daily') {
    payload.note_date =
      params.note_date || new Date().toISOString().slice(0, 10);
  }

  const query = params.id
    ? supabase.from(table).update(payload).eq('id', params.id)
    : supabase.from(table).insert(payload);

  const { error } = await query;
  if (error) throw error;
}

export async function toggleGardenPublish(
  type: GardenNoteType,
  id: string,
  nextPublished: boolean
): Promise<void> {
  const table = type === 'daily' ? 'daily_notes' : 'sticky_notes';
  const { error } = await supabase
    .from(table)
    .update({
      is_published: nextPublished,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) throw error;
}

export async function deleteGardenEntry(
  type: GardenNoteType,
  id: string
): Promise<void> {
  const table = type === 'daily' ? 'daily_notes' : 'sticky_notes';
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw error;
}
