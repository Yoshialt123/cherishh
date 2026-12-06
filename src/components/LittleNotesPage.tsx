import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Music,
  Pause,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  fetchPublishedStickyNotes,
  formatDateTime,
  StickyNoteRow,
} from '../services/gardenApi';

interface LittleNotesPageProps {
  onBack: () => void;
  onNotify: (message: string) => void;
  musicPlaying?: boolean;
  onToggleMusic?: () => void;
  onNoteOpen?: (note: StickyNoteRow | null) => void;
}

const PAPER_THEMES = [
  {
    bg: '#eef5ff',
    border: '#d3e3f8',
    fold: '#cddff7',
    tilt: -1.4,
  },
  {
    bg: '#fff9df',
    border: '#eadfc5',
    fold: '#e5d8b8',
    tilt: 1.2,
  },
  {
    bg: '#fdf0f5',
    border: '#f0d8e3',
    fold: '#ebd0dd',
    tilt: 1.5,
  },
  {
    bg: '#f3f0ff',
    border: '#dfd9f5',
    fold: '#d6cff2',
    tilt: -1.0,
  },
];

const FAV_STORAGE_KEY = 'cherish_fav_little_notes';

export const LittleNotesPage: React.FC<LittleNotesPageProps> = ({
  onBack,
  onNotify,
  musicPlaying,
  onToggleMusic,
  onNoteOpen,
}) => {
  const [notes, setNotes] = useState<StickyNoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [filterMode, setFilterMode] = useState<'all' | 'favorites'>('all');
  const [favorites, setFavorites] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(FAV_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchPublishedStickyNotes();
      setNotes(data);
    } catch {
      setErrorMsg(
        'The little notes couldn’t be reached right now. Please check your connection and try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  const toggleFavorite = (id: string, event?: React.MouseEvent) => {
    event?.stopPropagation();
    setFavorites((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = notes.filter((n) => {
      if (filterMode === 'favorites' && !favorites[n.id]) return false;
      if (!q) return true;
      return (
        (n.title || '').toLowerCase().includes(q) ||
        (n.content || '').toLowerCase().includes(q)
      );
    });
    if (sortOrder === 'oldest') {
      return [...list].reverse();
    }
    return list;
  }, [notes, search, sortOrder, filterMode, favorites]);

  const activeNote =
    activeIndex !== null && filteredNotes[activeIndex]
      ? filteredNotes[activeIndex]
      : null;

  useEffect(() => {
    onNoteOpen?.(activeNote);
  }, [activeNote, onNoteOpen]);

  const activeTheme =
    activeIndex !== null
      ? PAPER_THEMES[activeIndex % PAPER_THEMES.length]
      : PAPER_THEMES[0];

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveIndex(null);
      } else if (e.key === 'ArrowRight') {
        setActiveIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredNotes.length
        );
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + filteredNotes.length) % filteredNotes.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, filteredNotes.length]);

  const handleRandomPick = () => {
    if (!filteredNotes.length) {
      onNotify('No notes match your filter yet ♡');
      return;
    }
    const idx = Math.floor(Math.random() * filteredNotes.length);
    setActiveIndex(idx);
  };

  const handleCopyNote = async (note: StickyNoteRow) => {
    const text = `${note.title || 'Little Note'}\n\n${note.content || ''}`;
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Copied little note to clipboard ♡');
    } catch {
      onNotify('Could not copy automatically.');
    }
  };

  const favCount = useMemo(
    () => notes.filter((n) => favorites[n.id]).length,
    [notes, favorites]
  );

  return (
    <div className="relative min-h-screen w-full px-4 pb-16 pt-8 sm:px-6">
      <main className="mx-auto w-full max-w-5xl">
        {/* Top Return Link */}
        <div className="mb-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#d6e3f5] bg-white px-4 py-2 text-xs font-medium text-[#2f64ad] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#f4f8ff]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to the garden
          </button>

          <div className="flex items-center gap-3">
            <span className="text-xs text-[#647896] tabular-nums">
              {notes.length} {notes.length === 1 ? 'letter' : 'letters'} ·{' '}
              {favCount} saved
            </span>
            {onToggleMusic && (
              <button
                type="button"
                onClick={onToggleMusic}
                aria-label={musicPlaying ? 'Pause song' : 'Play song'}
                aria-pressed={!!musicPlaying}
                className={`grid h-9 w-9 place-items-center rounded-full border shadow-sm transition-transform hover:-translate-y-0.5 ${
                  musicPlaying
                    ? 'border-[#9ec1f3] bg-[#eaf3ff] text-[#245294]'
                    : 'border-[#dce6f5] bg-white text-[#2f64ad]'
                }`}
              >
                {musicPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Music className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Hero Heading */}
        <header className="mb-8 text-center">
          <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-[#4b7ec7]">
            Scrapbook Corner
          </p>
          <h1 className="font-display text-balance text-4xl font-normal text-[#254d85] sm:text-5xl">
            Little Notes ♡
          </h1>
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#5c708d]">
            My letters everyday for you. Each one is created sincerely for you.
          </p>
        </header>

        {/* Controls Bar */}
        <section
          aria-label="Filter little notes"
          className="mb-9 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dce6f5] bg-white/95 p-3 shadow-sm"
        >
          <div className="relative min-w-[210px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#788cab]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search letters or memories…"
              aria-label="Search little notes"
              className="w-full rounded-xl border border-[#e3ecf8] bg-[#f8fbff] py-2 pl-9 pr-3 text-sm text-[#273449] placeholder-[#7d8fa8] outline-none transition-colors focus:border-[#6a9ce0] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-[#eff4fc] p-1">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  filterMode === 'all'
                    ? 'bg-white text-[#254d85] shadow-sm'
                    : 'text-[#5b7192] hover:text-[#254d85]'
                }`}
              >
                All Letters
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('favorites')}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  filterMode === 'favorites'
                    ? 'bg-white text-[#254d85] shadow-sm'
                    : 'text-[#5b7192] hover:text-[#254d85]'
                }`}
              >
                Saved ({favCount})
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))
              }
              className="whitespace-nowrap rounded-xl border border-[#dce6f5] bg-white px-3 py-2 text-xs font-medium text-[#375b8f] transition-colors hover:bg-[#f4f8ff]"
            >
              {sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}
            </button>

            <button
              type="button"
              onClick={handleRandomPick}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2f64ad] px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[#255294]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Surprise Me
            </button>

            <button
              type="button"
              onClick={loadNotes}
              disabled={loading}
              aria-label="Refresh little notes"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#dce6f5] bg-white px-3 py-2 text-xs font-medium text-[#375b8f] transition-colors hover:bg-[#f4f8ff] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </section>

        {/* Loading / Error / Empty / Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((skeleton) => (
              <div
                key={skeleton}
                className="h-56 animate-pulse rounded-md border border-[#e3ecf8] bg-white/80 p-6"
              />
            ))}
          </div>
        ) : errorMsg ? (
          <div className="rounded-2xl border border-dashed border-[#c9daf2] bg-white/90 px-6 py-12 text-center">
            <p className="text-sm text-[#4e6280]">{errorMsg}</p>
            <button
              type="button"
              onClick={loadNotes}
              className="mt-4 rounded-full border border-[#c9daf2] bg-[#f4f8ff] px-5 py-2 text-xs font-semibold text-[#2f64ad] hover:bg-white"
            >
              Try again ♡
            </button>
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#c9daf2] bg-white/90 px-6 py-14 text-center">
            <p className="font-display text-2xl text-[#254d85]">
              {notes.length === 0
                ? 'No little notes here just yet ♡'
                : 'No letters match your search'}
            </p>
            <p className="mt-2 text-xs text-[#647896]">
              {notes.length === 0
                ? 'The garden is waiting for its first message.'
                : 'Try clearing the search or switching back to All Letters.'}
            </p>
          </div>
        ) : (
          <div
            className="grid grid-cols-1 items-start gap-7 sm:grid-cols-2 lg:grid-cols-3"
            aria-live="polite"
          >
            {filteredNotes.map((note, idx) => {
              const theme = PAPER_THEMES[idx % PAPER_THEMES.length];
              const isFav = !!favorites[note.id];

              return (
                <motion.article
                  key={note.id}
                  initial={{ opacity: 0, y: 18, rotate: theme.tilt }}
                  animate={{ opacity: 1, y: 0, rotate: theme.tilt }}
                  whileHover={{ y: -6, rotate: 0, scale: 1.015 }}
                  transition={{
                    duration: 0.35,
                    delay: Math.min(idx * 0.04, 0.3),
                  }}
                  onClick={() => setActiveIndex(idx)}
                  tabIndex={0}
                  role="button"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveIndex(idx);
                    }
                  }}
                  style={{
                    backgroundColor: theme.bg,
                    borderColor: theme.border,
                  }}
                  className="group relative min-h-[215px] cursor-pointer overflow-hidden rounded-sm border px-6 pb-5 pt-8 text-left shadow-[0_12px_24px_rgba(37,77,133,0.1)] transition-shadow hover:shadow-[0_20px_34px_rgba(37,77,133,0.16)] focus-visible:outline-2 focus-visible:outline-[#3b73c9]"
                >
                  {/* Washi tape */}
                  <span
                    aria-hidden="true"
                    className="absolute left-1/2 top-2.5 h-3 w-12 -translate-x-1/2 -rotate-2 border border-white/80 bg-white/65 shadow-xs"
                  />

                  {/* Turned-down corner fold */}
                  <span
                    aria-hidden="true"
                    className="absolute right-0 top-0 h-8 w-8"
                    style={{
                      background: `linear-gradient(135deg, transparent 48%, ${theme.fold} 50%, #ffffff 100%)`,
                      boxShadow: '-2px 2px 3px rgba(37, 77, 133, 0.12)',
                    }}
                  />

                  <h2 className="font-display mb-3 pr-5 text-[22px] font-normal leading-snug text-[#274b7d]">
                    {note.title || 'A little note ♡'}
                  </h2>

                  <p className="line-clamp-5 whitespace-pre-wrap text-[13px] leading-relaxed text-[#4b5d78] [overflow-wrap:anywhere]">
                    {note.content || ''}
                  </p>

                  <div className="mt-5 flex items-center justify-between border-t border-dashed border-[#b6c8e0] pt-3">
                    <time
                      dateTime={note.created_at}
                      className="text-[11px] text-[#6a7e9c] tabular-nums"
                    >
                      Created · {formatDateTime(note.created_at)}
                    </time>

                    <button
                      type="button"
                      onClick={(e) => toggleFavorite(note.id, e)}
                      aria-label={
                        isFav ? 'Remove from saved notes' : 'Save note'
                      }
                      aria-pressed={isFav}
                      className={`grid h-8 w-8 place-items-center rounded-full transition-colors ${
                        isFav
                          ? 'bg-[#e11d48]/10 text-[#d14972]'
                          : 'text-[#7c90ad] hover:bg-white/70 hover:text-[#d14972]'
                      }`}
                    >
                      <Heart
                        className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`}
                      />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}

        <footer className="mt-12 text-center text-xs tracking-wide text-[#6b7f9c]">
          Take your time reading them ♡
        </footer>
      </main>

      {/* Expanded Reader Modal */}
      <AnimatePresence>
        {activeNote && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveIndex(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#142033]/55 p-4"
          >
            <motion.article
              initial={{ opacity: 0, y: 36, scale: 0.92, rotate: -2 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, y: 24, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: activeTheme.bg,
                borderColor: activeTheme.border,
              }}
              className="relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-md border px-7 pb-7 pt-11 shadow-2xl sm:px-9"
            >
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-3 h-3.5 w-16 -translate-x-1/2 -rotate-1 border border-white/80 bg-white/70"
              />

              <button
                type="button"
                onClick={() => setActiveIndex(null)}
                aria-label="Close letter"
                className="absolute right-3.5 top-3.5 grid h-8 w-8 place-items-center rounded-full bg-white/80 text-[#35598a] transition-colors hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>

              <h2 className="font-display mb-4 text-3xl font-normal leading-tight text-[#254d85]">
                {activeNote.title || 'A little note ♡'}
              </h2>

              <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-[#3d4f6b] [overflow-wrap:anywhere]">
                {activeNote.content || ''}
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#b6c8e0] pt-4">
                <time className="text-xs text-[#647896] tabular-nums">
                  Created · {formatDateTime(activeNote.created_at)}
                </time>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopyNote(activeNote)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 text-xs font-medium text-[#2f64ad] hover:bg-white"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleFavorite(activeNote.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      favorites[activeNote.id]
                        ? 'bg-[#e11d48]/10 text-[#c93e68]'
                        : 'bg-white/80 text-[#3c5c8a] hover:bg-white'
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        favorites[activeNote.id] ? 'fill-current' : ''
                      }`}
                    />
                    {favorites[activeNote.id] ? 'Saved' : 'Save'}
                  </button>
                </div>
              </div>

              {filteredNotes.length > 1 && activeIndex !== null && (
                <div className="mt-5 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex(
                        (activeIndex - 1 + filteredNotes.length) %
                          filteredNotes.length
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1.5 text-xs font-medium text-[#2f64ad] hover:bg-white"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </button>
                  <span className="text-xs text-[#647896] tabular-nums">
                    {activeIndex + 1} / {filteredNotes.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex((activeIndex + 1) % filteredNotes.length)
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1.5 text-xs font-medium text-[#2f64ad] hover:bg-white"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </motion.article>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
