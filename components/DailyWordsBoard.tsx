import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  LayoutGrid,
  Music,
  Pause,
  Pin,
  RefreshCw,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import {
  DailyNoteRow,
  fetchPublishedDailyNotesBatch,
  formatCalendarDate,
  supabase,
} from '../services/gardenApi';

interface DailyWordsBoardProps {
  onBack: () => void;
  onNotify: (message: string) => void;
  musicPlaying?: boolean;
  onToggleMusic?: () => void;
  onDailyWordOpen?: (note: DailyNoteRow | null) => void;
}

const PAGE_SIZE = 20;

const NOTE_STYLES = [
  {
    name: 'blue',
    bg: '#d7ebff',
    pin: 'radial-gradient(circle at 35% 30%, #fff, #91c7ed 40%, #3a75b8)',
    flower: '✿',
  },
  {
    name: 'pink',
    bg: '#ffdbe8',
    pin: 'radial-gradient(circle at 35% 30%, #fff, #ef9bb7 35%, #c95e84 80%)',
    flower: '♡',
  },
  {
    name: 'yellow',
    bg: '#fff1bc',
    pin: 'radial-gradient(circle at 35% 30%, #fff, #f6d477 40%, #d2a43e)',
    flower: '✧',
  },
  {
    name: 'lavender',
    bg: '#e9dfff',
    pin: 'radial-gradient(circle at 35% 30%, #fff, #c5a8f1 40%, #8965bd)',
    flower: '୨୧',
  },
  {
    name: 'mint',
    bg: '#daf3de',
    pin: 'radial-gradient(circle at 35% 30%, #fff, #a7dfb2 40%, #5c9e70)',
    flower: '❀',
  },
  {
    name: 'peach',
    bg: '#ffe2ce',
    pin: 'radial-gradient(circle at 35% 30%, #fff, #f5b28e 40%, #d47d55)',
    flower: '♥',
  },
];

const BASE_ROTATIONS = [-2.0, 1.8, -1.2, 2.2, -2.4, 1.3];
const FAV_STORAGE_KEY = 'cherish_fav_daily_words';

export const DailyWordsBoard: React.FC<DailyWordsBoardProps> = ({
  onBack,
  onNotify,
  musicPlaying,
  onToggleMusic,
  onDailyWordOpen,
}) => {
  const [notes, setNotes] = useState<DailyNoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'corkboard' | 'editorial'>(
    'corkboard'
  );
  const [filterFavs, setFilterFavs] = useState(false);
  const [tiltSeed, setTiltSeed] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const [favorites, setFavorites] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(FAV_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const offsetRef = useRef(0);
  const busyRef = useRef(false);
  const hasMoreRef = useRef(true);

  const loadBatch = useCallback(async (reset = false) => {
    if (busyRef.current) return;
    if (!reset && !hasMoreRef.current) return;

    busyRef.current = true;
    if (reset) {
      offsetRef.current = 0;
      hasMoreRef.current = true;
      setLoading(true);
      setHasMore(true);
    } else {
      setLoadingMore(true);
    }
    setLoadError(null);

    try {
      const batch = await fetchPublishedDailyNotesBatch(
        offsetRef.current,
        PAGE_SIZE
      );
      setNotes((prev) => (reset ? batch : [...prev, ...batch]));
      offsetRef.current += batch.length;
      const more = batch.length === PAGE_SIZE;
      hasMoreRef.current = more;
      setHasMore(more);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to reach Supabase.'
      );
    } finally {
      setLoading(false);
      setLoadingMore(false);
      busyRef.current = false;
    }
  }, []);

  useEffect(() => {
    loadBatch(true);
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      loadBatch(true);
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [loadBatch]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loadError || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadBatch(false);
        }
      },
      { rootMargin: '300px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadError, loading, loadBatch]);

  const toggleFavorite = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavorites((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (filterFavs && !favorites[n.id]) return false;
      if (!q) return true;
      return (
        (n.title || '').toLowerCase().includes(q) ||
        (n.content || '').toLowerCase().includes(q)
      );
    });
  }, [notes, search, filterFavs, favorites]);

  const activeNote =
    activeIndex !== null && filteredNotes[activeIndex]
      ? filteredNotes[activeIndex]
      : null;

  useEffect(() => {
    onDailyWordOpen?.(activeNote);
  }, [activeNote, onDailyWordOpen]);

  const activeStyle =
    activeIndex !== null
      ? NOTE_STYLES[activeIndex % NOTE_STYLES.length]
      : NOTE_STYLES[0];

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

  const handleCopy = async (note: DailyNoteRow) => {
    const text = `${note.title || 'Daily Word'}\n\n${note.content || ''}`;
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Copied daily word to clipboard ♡');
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
      <div className="mx-auto w-full max-w-6xl">
        {/* Top bar */}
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
              {notes.length} pinned · {favCount} saved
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

        {/* Header */}
        <header className="mb-8 text-center">
          <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-[#4b7ec7]">
            A Little Corner of Happiness
          </p>
          <h1 className="font-display text-balance text-4xl font-normal text-[#254d85] sm:text-5xl">
            Daily Words ♡
          </h1>
          <p className="mx-auto mt-2.5 max-w-md text-sm text-[#5c708d]">
            Little words to keep, revisit, and remember. Tap any pinned note to
            read it up close.
          </p>
        </header>

        {/* Controls Strip */}
        <section
          aria-label="Board controls"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dce6f5] bg-white/95 p-3 shadow-sm"
        >
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#788cab]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a daily word…"
              aria-label="Search daily words"
              className="w-full rounded-xl border border-[#e3ecf8] bg-[#f8fbff] py-2 pl-9 pr-3 text-sm text-[#273449] placeholder-[#7d8fa8] outline-none transition-colors focus:border-[#6a9ce0] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-[#eff4fc] p-1">
              <button
                type="button"
                onClick={() => setViewMode('corkboard')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'corkboard'
                    ? 'bg-white text-[#254d85] shadow-sm'
                    : 'text-[#5b7192] hover:text-[#254d85]'
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
                Corkboard
              </button>
              <button
                type="button"
                onClick={() => setViewMode('editorial')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'editorial'
                    ? 'bg-white text-[#254d85] shadow-sm'
                    : 'text-[#5b7192] hover:text-[#254d85]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Clean Grid
              </button>
            </div>

            <button
              type="button"
              onClick={() => setFilterFavs((v) => !v)}
              aria-pressed={filterFavs}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                filterFavs
                  ? 'border-[#f3bfd0] bg-[#fff0f5] text-[#c0436b]'
                  : 'border-[#dce6f5] bg-white text-[#375b8f] hover:bg-[#f4f8ff]'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${filterFavs ? 'fill-current' : ''}`}
              />
              Saved ({favCount})
            </button>

            {viewMode === 'corkboard' && (
              <button
                type="button"
                onClick={() => setTiltSeed((s) => s + 1)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#dce6f5] bg-white px-3 py-2 text-xs font-medium text-[#375b8f] transition-colors hover:bg-[#f4f8ff]"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Tilt Pins
              </button>
            )}

            <button
              type="button"
              onClick={() => loadBatch(true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#dce6f5] bg-white px-3 py-2 text-xs font-medium text-[#375b8f] transition-colors hover:bg-[#f4f8ff] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </section>

        {/* Main Board Container */}
        <section
          className={
            viewMode === 'corkboard'
              ? 'relative min-h-[440px] overflow-hidden rounded-xl border-[10px] border-[#d3a47d] px-5 py-10 shadow-[0_20px_45px_rgba(92,62,42,0.22),inset_0_0_24px_rgba(92,56,34,0.28)] sm:px-9 sm:py-12'
              : 'min-h-[380px] rounded-2xl border border-[#dce6f5] bg-white/75 p-5 sm:p-8'
          }
          style={
            viewMode === 'corkboard'
              ? {
                  backgroundColor: '#b9835c',
                  backgroundImage:
                    'radial-gradient(ellipse at 20% 30%, #d5a77e 0 1px, transparent 2px), radial-gradient(ellipse at 70% 60%, #8d5c3c 0 1px, transparent 2px), radial-gradient(ellipse at 40% 80%, #e0b28c 0 1px, transparent 2px), radial-gradient(ellipse at 85% 15%, #8e5d40 0 1px, transparent 2px), linear-gradient(135deg, #bf8c66, #a7744f)',
                }
              : undefined
          }
        >
          {loading ? (
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((s) => (
                <div
                  key={s}
                  className="h-52 animate-pulse rounded-sm bg-white/40"
                />
              ))}
            </div>
          ) : loadError && notes.length === 0 ? (
            <div className="py-16 text-center">
              <p
                className={`font-hand text-2xl ${
                  viewMode === 'corkboard'
                    ? 'text-[#fff3e9]'
                    : 'text-[#254d85]'
                }`}
              >
                Couldn&apos;t load the daily words right now.
              </p>
              <p
                className={`mt-1.5 text-xs ${
                  viewMode === 'corkboard'
                    ? 'text-[#fff3e9]/85'
                    : 'text-[#5c708d]'
                }`}
              >
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => loadBatch(true)}
                className="mt-4 rounded-full bg-white px-5 py-2 text-xs font-semibold text-[#2f64ad] shadow-sm"
              >
                Try again ♡
              </button>
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="py-16 text-center">
              <p
                className={`font-hand text-2xl ${
                  viewMode === 'corkboard'
                    ? 'text-[#fff3e9]'
                    : 'text-[#254d85]'
                }`}
              >
                {notes.length === 0
                  ? 'No daily words just yet…'
                  : 'No daily words match your filter'}
              </p>
              <p
                className={`mt-2 text-xs ${
                  viewMode === 'corkboard'
                    ? 'text-[#fff3e9]/85'
                    : 'text-[#5c708d]'
                }`}
              >
                {notes.length === 0
                  ? 'Once a Daily Word is published, it will find its place here ♡'
                  : 'Try clearing the search or Saved filter.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-9 sm:grid-cols-2 lg:grid-cols-3">
              {filteredNotes.map((note, idx) => {
                const style = NOTE_STYLES[idx % NOTE_STYLES.length];
                const rotation =
                  viewMode === 'corkboard'
                    ? BASE_ROTATIONS[(idx + tiltSeed) % BASE_ROTATIONS.length]
                    : 0;
                const displayDate = note.note_date || note.created_at;
                const isFav = !!favorites[note.id];

                return (
                  <motion.article
                    key={note.id}
                    initial={{ opacity: 0, y: 18, rotate: rotation }}
                    animate={{ opacity: 1, y: 0, rotate: rotation }}
                    whileHover={{ y: -8, rotate: 0, scale: 1.025 }}
                    transition={{
                      type: 'spring',
                      stiffness: 260,
                      damping: 22,
                    }}
                    onClick={() => setActiveIndex(idx)}
                    tabIndex={0}
                    role="button"
                    aria-label={`Open ${note.title || 'daily word'}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveIndex(idx);
                      }
                    }}
                    style={{ backgroundColor: style.bg }}
                    className="group relative min-h-[215px] cursor-pointer rounded-xs px-6 pb-6 pt-8 text-left shadow-[3px_10px_18px_rgba(45,30,22,0.22)] transition-shadow hover:z-10 hover:shadow-[6px_18px_28px_rgba(45,30,22,0.28)] focus-visible:outline-2 focus-visible:outline-white"
                  >
                    {/* Pushpin & tape on corkboard mode */}
                    {viewMode === 'corkboard' && (
                      <>
                        <span
                          aria-hidden="true"
                          className="absolute -top-2.5 left-1/2 z-20 h-5 w-5 -translate-x-1/2 rounded-full shadow-[1px_3px_5px_rgba(60,38,24,0.45)]"
                          style={{ background: style.pin }}
                        />
                        <span
                          aria-hidden="true"
                          className={`absolute -top-2 left-1/2 z-10 h-5 w-16 -translate-x-1/2 bg-white/55 shadow-xs ${
                            idx % 2 === 0 ? '-rotate-3' : 'rotate-3'
                          }`}
                        />
                      </>
                    )}

                    {/* Ruled subtle paper lines */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-10"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(0deg, transparent, transparent 22px, rgba(50,60,80,0.22) 23px)',
                      }}
                    />

                    {/* Bottom-right corner curl */}
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 right-0 h-0 w-0 border-b-[26px] border-l-[26px] border-b-white/55 border-l-transparent transition-all duration-300 group-hover:border-b-[34px] group-hover:border-l-[34px]"
                    />

                    <h2 className="font-hand relative z-10 mb-2.5 text-[22px] font-bold leading-snug text-[#394860]">
                      {note.title || 'A little daily word ♡'}
                    </h2>

                    <p className="font-hand relative z-10 line-clamp-5 whitespace-pre-wrap text-[16px] leading-relaxed text-[#4f5d73] [overflow-wrap:anywhere]">
                      {note.content || ''}
                    </p>

                    <div className="relative z-10 mt-5 flex items-center justify-between pt-1">
                      <time className="text-[11px] font-medium tracking-wide text-[#6b7b91] tabular-nums">
                        {formatCalendarDate(displayDate)}
                      </time>

                      <div className="flex items-center gap-2 pr-4">
                        <button
                          type="button"
                          onClick={(e) => toggleFavorite(note.id, e)}
                          aria-label={
                            isFav ? 'Remove from saved' : 'Save daily word'
                          }
                          aria-pressed={isFav}
                          className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
                            isFav
                              ? 'bg-[#e11d48]/15 text-[#c93e68]'
                              : 'text-[#6c7c94] hover:bg-white/60 hover:text-[#c93e68]'
                          }`}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              isFav ? 'fill-current' : ''
                            }`}
                          />
                        </button>
                        <span
                          aria-hidden="true"
                          className="text-sm text-[#4a6285]/70"
                        >
                          {style.flower}
                        </span>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}

          {/* Infinite scroll sentinel */}
          <div ref={sentinelRef} className="mt-8 text-center">
            {loadingMore && (
              <span
                className={`text-xs ${
                  viewMode === 'corkboard'
                    ? 'text-[#fff3e9]'
                    : 'text-[#5c708d]'
                }`}
              >
                Pinning more daily words…
              </span>
            )}
            {loadError && notes.length > 0 && (
              <button
                type="button"
                onClick={() => loadBatch(false)}
                className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#2f64ad] shadow-sm"
              >
                Load more ♡
              </button>
            )}
          </div>
        </section>

        <footer className="mt-10 text-center text-xs text-[#6b7f9c]">
          Every little word deserves a place to stay ♡
        </footer>
      </div>

      {/* Enlarged Sticky Note Modal */}
      <AnimatePresence>
        {activeNote && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveIndex(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#142033]/60 p-4"
          >
            <motion.article
              initial={{ opacity: 0, y: 40, scale: 0.85, rotate: -5 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, y: 24, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              onClick={(e) => e.stopPropagation()}
              style={{ backgroundColor: activeStyle.bg }}
              className="relative max-h-[84vh] w-full max-w-lg overflow-y-auto px-8 pb-9 pt-14 shadow-2xl"
            >
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-3 z-20 h-5 w-5 -translate-x-1/2 rounded-full shadow-md"
                style={{ background: activeStyle.pin }}
              />
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-1.5 z-10 h-5 w-20 -translate-x-1/2 -rotate-2 bg-white/60"
              />

              <button
                type="button"
                onClick={() => setActiveIndex(null)}
                aria-label="Close note"
                className="absolute right-3.5 top-3.5 grid h-8 w-8 place-items-center rounded-full bg-white/75 text-[#375178] transition-colors hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>

              <h2 className="font-hand mb-4 text-3xl font-bold leading-snug text-[#32435c]">
                {activeNote.title || 'A little daily word ♡'}
              </h2>

              <p className="font-hand whitespace-pre-wrap text-lg leading-relaxed text-[#47566d] [overflow-wrap:anywhere]">
                {activeNote.content || ''}
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#8ea3bf]/45 pt-4">
                <time className="text-xs font-medium text-[#61728a] tabular-nums">
                  {formatCalendarDate(
                    activeNote.note_date || activeNote.created_at
                  )}
                </time>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopy(activeNote)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/75 px-2.5 py-1.5 text-xs font-medium text-[#2f64ad] hover:bg-white"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(activeNote.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                      favorites[activeNote.id]
                        ? 'bg-[#e11d48]/15 text-[#c93e68]'
                        : 'bg-white/75 text-[#3b5780] hover:bg-white'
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
                    className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1.5 text-xs font-medium text-[#2f64ad] hover:bg-white"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </button>
                  <span className="text-xs text-[#61728a] tabular-nums">
                    {activeIndex + 1} / {filteredNotes.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex((activeIndex + 1) % filteredNotes.length)
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1.5 text-xs font-medium text-[#2f64ad] hover:bg-white"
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
