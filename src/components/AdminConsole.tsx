import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Flower2,
  Heart,
  Home,
  Image as ImageIcon,
  LogOut,
  Plus,
  Search,
  Send,
  Sun,
  Trash2,
  Trees,
} from 'lucide-react';
import { AdminTreeManager } from './AdminTreeManager';
import {
  DailyNoteRow,
  deleteGardenEntry,
  fetchAllNotesAdmin,
  fetchTreePhotosAdmin,
  formatCalendarDate,
  formatDateTime,
  GardenNoteType,
  getAdminSession,
  saveGardenEntry,
  signInGardenAdmin,
  signOutGardenAdmin,
  StickyNoteRow,
  toggleGardenPublish,
} from '../services/gardenApi';

export type GardenRoute =
  | '/'
  | '/little-notes'
  | '/sticky-notes'
  | '/cherish-tree'
  | '/admin';

interface AdminConsoleProps {
  onNavigate: (route: GardenRoute) => void;
  onNotify: (message: string) => void;
}

type AdminTab = 'overview' | 'daily' | 'sticky' | 'tree';

interface CombinedEntry {
  id: string;
  type: GardenNoteType;
  title: string | null;
  content: string | null;
  note_date?: string | null;
  is_published: boolean;
  created_at: string;
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  onNavigate,
  onNotify,
}) => {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Workspace state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [dailyNotes, setDailyNotes] = useState<DailyNoteRow[]>([]);
  const [stickyNotes, setStickyNotes] = useState<StickyNoteRow[]>([]);
  const [treePhotoCount, setTreePhotoCount] = useState<number>(0);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  // List filter & inline delete confirmation
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>(
    'all'
  );
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryTitle, setEntryTitle] = useState('');
  const [entryContent, setEntryContent] = useState('');
  const [entryDate, setEntryDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [isPublished, setIsPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formFeedback, setFormFeedback] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const refreshData = useCallback(async () => {
    setDataLoading(true);
    setDataError(null);
    try {
      const [{ daily, sticky }, treeRes] = await Promise.all([
        fetchAllNotesAdmin(),
        fetchTreePhotosAdmin({ offset: 0, pageSize: 1 }).catch(() => ({
          rows: [],
          totalCount: 0,
        })),
      ]);
      setDailyNotes(daily);
      setStickyNotes(sticky);
      setTreePhotoCount(treeRes.totalCount);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Unable to load garden entries.'
      );
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getAdminSession()
      .then((sessionUser) => {
        if (!active) return;
        setUser(sessionUser);
        if (sessionUser) {
          refreshData();
        }
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [refreshData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError(null);
    try {
      const signedInUser = await signInGardenAdmin(email.trim(), password);
      setUser(signedInUser);
      setPassword('');
      await refreshData();
      onNotify('Welcome back to the garden ♡');
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : 'Unable to sign in right now.'
      );
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOutGardenAdmin();
    setUser(null);
    setDailyNotes([]);
    setStickyNotes([]);
    onNotify('Signed out of Garden Admin');
  };

  const resetForm = (nextTab?: AdminTab) => {
    setEditingId(null);
    setEntryTitle('');
    setEntryContent('');
    setEntryDate(new Date().toISOString().slice(0, 10));
    setIsPublished(true);
    setFormFeedback(null);
    if (nextTab) setActiveTab(nextTab);
  };

  const openEditorForEntry = (entry: CombinedEntry) => {
    setActiveTab(entry.type);
    setEditingId(entry.id);
    setEntryTitle(entry.title || '');
    setEntryContent(entry.content || '');
    setIsPublished(!!entry.is_published);
    setEntryDate(entry.note_date || new Date().toISOString().slice(0, 10));
    setFormFeedback(null);
    setConfirmDeleteKey(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab !== 'daily' && activeTab !== 'sticky') return;
    setSaving(true);
    setFormFeedback(null);

    try {
      await saveGardenEntry({
        type: activeTab,
        id: editingId,
        title: entryTitle.trim(),
        content: entryContent.trim(),
        is_published: isPublished,
        note_date: activeTab === 'daily' ? entryDate : undefined,
      });
      onNotify(editingId ? 'Updated entry ♡' : 'Saved to the garden ♡');
      resetForm();
      setFormFeedback({ text: 'Saved to the garden ♡' });
      await refreshData();
    } catch (err) {
      setFormFeedback({
        text: err instanceof Error ? err.message : 'Could not save entry.',
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (entry: CombinedEntry) => {
    try {
      await toggleGardenPublish(entry.type, entry.id, !entry.is_published);
      onNotify(
        !entry.is_published
          ? 'Published to Cherish’s garden ♡'
          : 'Moved back to drafts'
      );
      await refreshData();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not update publish status.'
      );
    }
  };

  const handleDelete = async (entry: CombinedEntry) => {
    const key = `${entry.type}:${entry.id}`;
    if (confirmDeleteKey !== key) {
      setConfirmDeleteKey(key);
      return;
    }
    try {
      await deleteGardenEntry(entry.type, entry.id);
      setConfirmDeleteKey(null);
      if (editingId === entry.id) {
        resetForm();
      }
      onNotify('Removed entry from the garden');
      await refreshData();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not delete entry.'
      );
    }
  };

  const stats = useMemo(() => {
    const all = [...dailyNotes, ...stickyNotes];
    const published = all.filter((x) => x.is_published).length;
    return {
      sticky: stickyNotes.length,
      daily: dailyNotes.length,
      published,
      drafts: all.length - published,
    };
  }, [dailyNotes, stickyNotes]);

  const recentEntries = useMemo<CombinedEntry[]>(() => {
    const combined: CombinedEntry[] = [
      ...dailyNotes.map((d) => ({ ...d, type: 'daily' as const })),
      ...stickyNotes.map((s) => ({ ...s, type: 'sticky' as const })),
    ];
    return combined
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      .slice(0, 6);
  }, [dailyNotes, stickyNotes]);

  const activeList = useMemo<CombinedEntry[]>(() => {
    const source: CombinedEntry[] =
      activeTab === 'daily'
        ? dailyNotes.map((d) => ({ ...d, type: 'daily' as const }))
        : stickyNotes.map((s) => ({ ...s, type: 'sticky' as const }));

    const q = searchQuery.trim().toLowerCase();
    return source.filter((item) => {
      if (statusFilter === 'published' && !item.is_published) return false;
      if (statusFilter === 'draft' && item.is_published) return false;
      if (!q) return true;
      return (
        (item.title || '').toLowerCase().includes(q) ||
        (item.content || '').toLowerCase().includes(q)
      );
    });
  }, [activeTab, dailyNotes, stickyNotes, searchQuery, statusFilter]);

  if (checkingAuth) {
    return (
      <div className="grid min-h-screen place-items-center px-6 text-center">
        <p className="text-sm text-[#5c708d]">Checking garden session…</p>
      </div>
    );
  }

  /* ================= LOGIN GATE ================= */
  if (!user) {
    return (
      <div className="relative flex min-h-screen w-full items-center justify-center px-5 py-10">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="fixed left-5 top-5 inline-flex items-center gap-2 rounded-full border border-[#d6e3f5] bg-white px-4 py-2 text-xs font-medium text-[#2f64ad] shadow-sm transition-all hover:-translate-y-0.5 hover:bg-[#f4f8ff]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to garden
        </button>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-[440px] rounded-3xl border border-[#dce6f5] bg-white p-8 text-center shadow-[0_20px_50px_rgba(37,77,133,0.12)] sm:p-10"
        >
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-[#eaf2fe] text-[#2f64ad] shadow-xs">
            <Flower2 className="h-8 w-8" />
          </div>

          <p className="text-[11px] font-semibold tracking-[0.2em] text-[#4b7ec7]">
            A Little Garden · Private Area
          </p>
          <h1 className="font-display mt-2 text-4xl font-normal text-[#254d85]">
            Welcome back ♡
          </h1>
          <p className="mt-2 text-sm text-[#5f728f]">
            Sign in to tend to Cherish&apos;s little garden.
          </p>

          <form onSubmit={handleLogin} className="mt-7 space-y-4 text-left">
            <div>
              <label
                htmlFor="admin-email"
                className="mb-1.5 block text-xs font-semibold text-[#394f70]"
              >
                Email address
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#d8e4f5] bg-[#f9fbff] px-3.5 py-3 text-sm text-[#273449] outline-none transition-colors focus:border-[#4b7ec7] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-semibold text-[#394f70]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  className="w-full rounded-xl border border-[#d8e4f5] bg-[#f9fbff] py-3 pl-3.5 pr-10 text-sm text-[#273449] outline-none transition-colors focus:border-[#4b7ec7] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[#6b7f9c] hover:text-[#254d85]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="mt-2 w-full rounded-xl bg-[#2f64ad] py-3 text-sm font-semibold text-white shadow-md transition-colors hover:bg-[#245294] disabled:opacity-60"
            >
              {loginLoading ? 'Opening the garden…' : 'Enter the garden ♡'}
            </button>

            {loginError && (
              <p
                role="alert"
                className="pt-1 text-center text-xs font-medium text-[#b9384f]"
              >
                {loginError}
              </p>
            )}
          </form>

          <p className="mt-5 text-xs text-[#6e819d]">
            Only the authorized garden admin can sign in here.
          </p>
        </motion.div>
      </div>
    );
  }

  /* ================= AUTHENTICATED ADMIN CONSOLE ================= */
  return (
    <div className="flex min-h-screen w-full flex-col bg-[#f5f8fd] md:flex-row">
      {/* Sidebar */}
      <aside className="flex w-full shrink-0 flex-col border-b border-[#dce6f5] bg-white px-4 py-4 md:w-[252px] md:border-b-0 md:border-r md:px-4 md:py-6">
        <div className="flex items-center justify-between gap-3 px-2 pb-4 md:pb-7">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#eaf2fe] text-[#2f64ad]">
              <Flower2 className="h-5 w-5" />
            </div>
            <div>
              <strong className="font-display block text-xl font-normal text-[#254d85]">
                Cherish
              </strong>
              <small className="block text-[10px] font-medium tracking-wider text-[#6e819d]">
                The Little Garden
              </small>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="inline-flex items-center gap-1 rounded-lg border border-[#dce6f5] px-2.5 py-1.5 text-xs font-medium text-[#3b5c8a] md:hidden"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>

        <p className="hidden px-3 pb-2 text-[11px] font-semibold tracking-wider text-[#7c90ad] md:block">
          Workspace
        </p>

        <nav className="flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:pb-0">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`inline-flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
              activeTab === 'overview'
                ? 'bg-[#eaf2fe] text-[#254d85]'
                : 'text-[#5b708f] hover:bg-[#f4f8ff] hover:text-[#254d85]'
            }`}
          >
            <Home className="h-4 w-4 shrink-0" />
            Overview
          </button>

          <button
            type="button"
            onClick={() => resetForm('daily')}
            className={`inline-flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
              activeTab === 'daily'
                ? 'bg-[#eaf2fe] text-[#254d85]'
                : 'text-[#5b708f] hover:bg-[#f4f8ff] hover:text-[#254d85]'
            }`}
          >
            <Sun className="h-4 w-4 shrink-0" />
            Daily Notes
          </button>

          <button
            type="button"
            onClick={() => resetForm('sticky')}
            className={`inline-flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
              activeTab === 'sticky'
                ? 'bg-[#eaf2fe] text-[#254d85]'
                : 'text-[#5b708f] hover:bg-[#f4f8ff] hover:text-[#254d85]'
            }`}
          >
            <Heart className="h-4 w-4 shrink-0" />
            Little Notes
          </button>

          <button
            type="button"
            onClick={() => resetForm('tree')}
            className={`inline-flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
              activeTab === 'tree'
                ? 'bg-[#eaf2fe] text-[#254d85]'
                : 'text-[#5b708f] hover:bg-[#f4f8ff] hover:text-[#254d85]'
            }`}
          >
            <Trees className="h-4 w-4 shrink-0" />
            Cherish Tree
          </button>
        </nav>

        <p className="mt-6 hidden px-3 pb-2 text-[11px] font-semibold tracking-wider text-[#7c90ad] md:block">
          Public Pages
        </p>

        <div className="hidden flex-col gap-1 md:flex">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#5b708f] hover:bg-[#f4f8ff] hover:text-[#254d85]"
          >
            <Flower2 className="h-3.5 w-3.5" />
            3D Bouquet
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/little-notes')}
            className="inline-flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#5b708f] hover:bg-[#f4f8ff] hover:text-[#254d85]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Little Notes Page
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/sticky-notes')}
            className="inline-flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#5b708f] hover:bg-[#f4f8ff] hover:text-[#254d85]"
          >
            <Sun className="h-3.5 w-3.5" />
            Daily Words Board
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/cherish-tree')}
            className="inline-flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#5b708f] hover:bg-[#f4f8ff] hover:text-[#254d85]"
          >
            <Trees className="h-3.5 w-3.5" />
            The Cherish Tree
          </button>
        </div>

        <div className="mt-auto hidden border-t border-[#e7eef9] pt-4 md:block">
          <p className="mb-3 truncate px-2 text-[11px] text-[#6a7e9c]">
            {user.email}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#dce6f5] bg-white px-3 py-2.5 text-xs font-semibold text-[#334f78] transition-colors hover:bg-[#f4f8ff]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
        {/* Top Bar */}
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#5c78a3]">
              Your Private Corner
            </p>
            <h1 className="font-display text-3xl font-normal text-[#254d85] sm:text-4xl">
              {activeTab === 'overview'
                ? 'A lovely day to create ♡'
                : activeTab === 'tree'
                  ? 'The Cherish Tree Photos'
                  : activeTab === 'daily'
                    ? editingId
                      ? 'Edit Daily Note ♡'
                      : 'Daily Notes'
                    : editingId
                      ? 'Edit Little Note ♡'
                      : 'Little Notes'}
            </h1>
            <p className="mt-1 text-xs text-[#647896]">
              {activeTab === 'overview'
                ? 'A little space to care for the notes and photos you keep for Cherish.'
                : activeTab === 'tree'
                  ? 'Upload and organize photo memories for The Cherish Tree.'
                  : activeTab === 'daily'
                    ? 'A thought for each day — featured on the bouquet card & Daily Words board.'
                    : 'Letters and little things to keep close on the Little Notes page.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                onNavigate(activeTab === 'tree' ? '/cherish-tree' : '/')
              }
              className="whitespace-nowrap rounded-xl border border-[#dce6f5] bg-white px-3.5 py-2 text-xs font-semibold text-[#2f64ad] hover:bg-[#f4f8ff]"
            >
              {activeTab === 'tree' ? 'View Cherish Tree' : 'View Garden'}
            </button>
            <div
              title={user.email || 'Admin'}
              className="grid h-10 w-10 place-items-center rounded-full bg-[#dceafa] text-sm font-bold text-[#254d85]"
            >
              {(user.email?.[0] || 'Y').toUpperCase()}
            </div>
          </div>
        </header>

        {dataError && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-[#f5c8d2] bg-[#fff3f5] px-4 py-3 text-xs text-[#9e3148]"
          >
            {dataError}
          </div>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* KPI Strip */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <div className="flex items-center gap-3.5 rounded-2xl border border-[#dce6f5] bg-white p-4 shadow-xs">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#fdf0f5] text-[#c25b80]">
                  <Heart className="h-5 w-5" />
                </div>
                <div>
                  <span className="block text-xs text-[#647896]">
                    Little Notes
                  </span>
                  <strong className="font-display text-2xl font-normal text-[#254d85] tabular-nums">
                    {dataLoading ? '—' : stats.sticky}
                  </strong>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl border border-[#dce6f5] bg-white p-4 shadow-xs">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#eaf2fe] text-[#2f64ad]">
                  <Sun className="h-5 w-5" />
                </div>
                <div>
                  <span className="block text-xs text-[#647896]">
                    Daily Notes
                  </span>
                  <strong className="font-display text-2xl font-normal text-[#254d85] tabular-nums">
                    {dataLoading ? '—' : stats.daily}
                  </strong>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl border border-[#dce6f5] bg-white p-4 shadow-xs">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#e7f4fb] text-[#286fa3]">
                  <ImageIcon className="h-5 w-5" />
                </div>
                <div>
                  <span className="block text-xs text-[#647896]">
                    Tree Photos
                  </span>
                  <strong className="font-display text-2xl font-normal text-[#254d85] tabular-nums">
                    {dataLoading ? '—' : treePhotoCount}
                  </strong>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl border border-[#dce6f5] bg-white p-4 shadow-xs">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#eaf7ef] text-[#2d7a4f]">
                  <Send className="h-5 w-5" />
                </div>
                <div>
                  <span className="block text-xs text-[#647896]">
                    Published
                  </span>
                  <strong className="font-display text-2xl font-normal text-[#254d85] tabular-nums">
                    {dataLoading ? '—' : stats.published}
                  </strong>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl border border-[#dce6f5] bg-white p-4 shadow-xs">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f1f4f9] text-[#556987]">
                  <Edit3 className="h-5 w-5" />
                </div>
                <div>
                  <span className="block text-xs text-[#647896]">Drafts</span>
                  <strong className="font-display text-2xl font-normal text-[#254d85] tabular-nums">
                    {dataLoading ? '—' : stats.drafts}
                  </strong>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Recently Added */}
              <section className="rounded-2xl border border-[#dce6f5] bg-white p-5 shadow-xs lg:col-span-7">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-2xl font-normal text-[#254d85]">
                      Recently added
                    </h2>
                    <p className="text-xs text-[#647896]">
                      Your newest garden entries
                    </p>
                  </div>
                </div>

                {recentEntries.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#dce6f5] px-4 py-10 text-center text-xs text-[#647896]">
                    {dataLoading
                      ? 'Loading your little garden…'
                      : 'Your garden is waiting for its first little note ♡'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {recentEntries.map((item) => {
                      const delKey = `${item.type}:${item.id}`;
                      const confirming = confirmDeleteKey === delKey;
                      return (
                        <div
                          key={delKey}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e7eef9] bg-[#fcfdff] px-4 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-[#253b5e]">
                              {item.title || 'Untitled'}
                            </p>
                            <p className="mt-0.5 text-xs text-[#647896] tabular-nums">
                              {item.type === 'daily'
                                ? 'Daily Note'
                                : 'Little Note'}{' '}
                              ·{' '}
                              <span
                                className={
                                  item.is_published
                                    ? 'font-medium text-[#2d7a4f]'
                                    : 'font-medium text-[#6f7f96]'
                                }
                              >
                                {item.is_published ? 'Published' : 'Draft'}
                              </span>{' '}
                              · {formatDateTime(item.created_at)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditorForEntry(item)}
                              className="rounded-lg bg-[#eef4fc] px-2.5 py-1.5 text-xs font-semibold text-[#2f64ad] hover:bg-[#dfebfb]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                confirming
                                  ? 'bg-[#c9344c] text-white'
                                  : 'bg-[#fff1f3] text-[#b9384f] hover:bg-[#ffe3e8]'
                              }`}
                            >
                              {confirming ? 'Confirm?' : 'Delete'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Quick Actions & Gentle Reminder */}
              <section className="flex flex-col justify-between rounded-2xl border border-[#dce6f5] bg-white p-5 shadow-xs lg:col-span-5">
                <div>
                  <h2 className="font-display text-2xl font-normal text-[#254d85]">
                    A gentle reminder
                  </h2>
                  <p className="text-xs text-[#647896]">
                    Keep this space lovely
                  </p>

                  <div className="mt-4 rounded-xl border border-[#e3ecf8] bg-[#f7faff] p-5">
                    <h3 className="font-display text-xl font-normal text-[#254d85]">
                      Little things matter ♡
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#4f6280]">
                      Write something kind, save it as a draft, and publish it
                      whenever you&apos;re ready. Published Daily Notes appear on
                      both the 3D Bouquet card and the Daily Words corkboard.
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => resetForm('daily')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2f64ad] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#245294]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Daily Note
                  </button>
                  <button
                    type="button"
                    onClick={() => resetForm('sticky')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#d6e3f5] bg-[#f4f8ff] px-3 py-2.5 text-xs font-semibold text-[#2f64ad] hover:bg-[#eaf2fe]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Little Note
                  </button>
                  <button
                    type="button"
                    onClick={() => resetForm('tree')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#d6e3f5] bg-[#f4f8ff] px-3 py-2.5 text-xs font-semibold text-[#2f64ad] hover:bg-[#eaf2fe]"
                  >
                    <Trees className="h-3.5 w-3.5" />
                    Tree Photos
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* CHERISH TREE PHOTO UPLOADER & MANAGER */}
        {activeTab === 'tree' && (
          <AdminTreeManager
            onNotify={onNotify}
            onStatsChange={setTreePhotoCount}
          />
        )}

        {/* EDITOR TAB (DAILY / STICKY) */}
        {(activeTab === 'daily' || activeTab === 'sticky') && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Entries List */}
            <section className="rounded-2xl border border-[#dce6f5] bg-white p-5 shadow-xs lg:col-span-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-normal text-[#254d85]">
                    {activeTab === 'daily' ? 'Daily Notes' : 'Little Notes'}
                  </h2>
                  <p className="text-xs text-[#647896] tabular-nums">
                    {activeList.length} entries shown
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => resetForm()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#eaf2fe] px-3.5 py-2 text-xs font-semibold text-[#2f64ad] hover:bg-[#dceafa]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Entry
                </button>
              </div>

              {/* Search & Status Filter */}
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <div className="relative min-w-[160px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#788cab]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter entries…"
                    className="w-full rounded-xl border border-[#e3ecf8] bg-[#f8fbff] py-2 pl-8 pr-3 text-xs text-[#273449] outline-none focus:border-[#5e90d8] focus:bg-white"
                  />
                </div>

                <div className="flex items-center gap-1 rounded-xl bg-[#eff4fc] p-1">
                  {(['all', 'published', 'draft'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                        statusFilter === st
                          ? 'bg-white text-[#254d85] shadow-xs'
                          : 'text-[#5b7192] hover:text-[#254d85]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {activeList.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#dce6f5] px-4 py-12 text-center text-xs text-[#647896]">
                  Nothing here yet. Create the first one ♡
                </div>
              ) : (
                <div className="max-h-[600px] space-y-2.5 overflow-y-auto pr-1">
                  {activeList.map((item) => {
                    const delKey = `${item.type}:${item.id}`;
                    const confirming = confirmDeleteKey === delKey;
                    const isEditingThis = editingId === item.id;

                    return (
                      <div
                        key={delKey}
                        className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                          isEditingThis
                            ? 'border-[#7faae8] bg-[#f2f7ff]'
                            : 'border-[#e7eef9] bg-[#fcfdff]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[#253b5e]">
                            {item.title || 'Untitled'}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-xs text-[#647896]">
                            {item.content || ''}
                          </p>
                          <p className="mt-1.5 text-[11px] text-[#6d809c] tabular-nums">
                            <span
                              className={
                                item.is_published
                                  ? 'font-semibold text-[#2d7a4f]'
                                  : 'font-semibold text-[#6f7f96]'
                              }
                            >
                              {item.is_published ? 'Published' : 'Draft'}
                            </span>{' '}
                            ·{' '}
                            {item.type === 'daily' && item.note_date
                              ? formatCalendarDate(item.note_date)
                              : formatDateTime(item.created_at)}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(item)}
                            title={
                              item.is_published
                                ? 'Unpublish (move to draft)'
                                : 'Publish'
                            }
                            className="grid h-8 w-8 place-items-center rounded-lg bg-[#eef4fc] text-[#2f64ad] hover:bg-[#dceafa]"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditorForEntry(item)}
                            title="Edit entry"
                            className="grid h-8 w-8 place-items-center rounded-lg bg-[#eef4fc] text-[#2f64ad] hover:bg-[#dceafa]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            title={
                              confirming
                                ? 'Click again to confirm delete'
                                : 'Delete entry'
                            }
                            className={`inline-flex h-8 items-center justify-center rounded-lg px-2 text-xs font-semibold transition-colors ${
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
              )}
            </section>

            {/* Editor Form + Live Preview */}
            <section className="space-y-5 lg:col-span-6">
              <div className="rounded-2xl border border-[#dce6f5] bg-white p-5 shadow-xs">
                <div className="mb-4">
                  <h2 className="font-display text-2xl font-normal text-[#254d85]">
                    {editingId ? 'Edit entry' : 'Create an entry'}
                  </h2>
                  <p className="text-xs text-[#647896]">
                    Every little note has a place.
                  </p>
                </div>

                <form onSubmit={handleSave} className="space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="entry-title"
                        className="text-xs font-semibold text-[#394f70]"
                      >
                        Title
                      </label>
                      <span className="text-[11px] text-[#7a8ca8] tabular-nums">
                        {entryTitle.length}/120
                      </span>
                    </div>
                    <input
                      id="entry-title"
                      maxLength={120}
                      required
                      value={entryTitle}
                      onChange={(e) => setEntryTitle(e.target.value)}
                      placeholder="A little thought…"
                      className="w-full rounded-xl border border-[#d8e4f5] bg-[#f9fbff] px-3.5 py-2.5 text-sm text-[#273449] outline-none focus:border-[#4b7ec7] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="entry-content"
                      className="mb-1.5 block text-xs font-semibold text-[#394f70]"
                    >
                      Message
                    </label>
                    <textarea
                      id="entry-content"
                      required
                      rows={5}
                      value={entryContent}
                      onChange={(e) => setEntryContent(e.target.value)}
                      placeholder="Write something kind…"
                      className="w-full resize-y rounded-xl border border-[#d8e4f5] bg-[#f9fbff] px-3.5 py-2.5 text-sm leading-relaxed text-[#273449] outline-none focus:border-[#4b7ec7] focus:bg-white"
                    />
                  </div>

                  {activeTab === 'daily' && (
                    <div>
                      <label
                        htmlFor="entry-date"
                        className="mb-1.5 block text-xs font-semibold text-[#394f70]"
                      >
                        Date
                      </label>
                      <input
                        id="entry-date"
                        type="date"
                        value={entryDate}
                        onChange={(e) => setEntryDate(e.target.value)}
                        className="w-full rounded-xl border border-[#d8e4f5] bg-[#f9fbff] px-3.5 py-2.5 text-sm text-[#273449] outline-none focus:border-[#4b7ec7] focus:bg-white"
                      />
                    </div>
                  )}

                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#4a5e7d]">
                    <input
                      type="checkbox"
                      checked={isPublished}
                      onChange={(e) => setIsPublished(e.target.checked)}
                      className="h-4 w-4 accent-[#2f64ad]"
                    />
                    Publish this entry on the website
                  </label>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-xl bg-[#2f64ad] py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#245294] disabled:opacity-60"
                    >
                      {saving
                        ? 'Saving…'
                        : editingId
                          ? 'Update entry ♡'
                          : 'Save entry ♡'}
                    </button>

                    <button
                      type="button"
                      onClick={() => resetForm()}
                      className="rounded-xl border border-[#dce6f5] bg-white py-2.5 text-xs font-semibold text-[#37527a] hover:bg-[#f4f8ff]"
                    >
                      Clear
                    </button>
                  </div>

                  {formFeedback && (
                    <p
                      role="status"
                      className={`text-xs font-medium ${
                        formFeedback.isError
                          ? 'text-[#b9384f]'
                          : 'text-[#2f64ad]'
                      }`}
                    >
                      {formFeedback.text}
                    </p>
                  )}
                </form>
              </div>

              {/* Live Preview Card */}
              <div className="rounded-2xl border border-[#dce6f5] bg-white p-5 shadow-xs">
                <p className="mb-3 text-[11px] font-semibold tracking-wider text-[#647896]">
                  Live Stationery Preview
                </p>
                <div className="rounded-xl border border-[#d7e5f8] bg-[#f3f8ff] p-5">
                  <h3 className="font-display text-xl font-normal text-[#254d85]">
                    {entryTitle.trim() || 'Your title will appear here ♡'}
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#455a78] [overflow-wrap:anywhere]">
                    {entryContent.trim() ||
                      'Write your message above to preview how it reads on Cherish’s stationery card.'}
                  </p>
                  <p className="mt-3 text-[11px] text-[#6d809c] tabular-nums">
                    {activeTab === 'daily'
                      ? formatCalendarDate(entryDate)
                      : 'Will appear in Little Notes'}
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
