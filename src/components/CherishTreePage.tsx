import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FolderClosed,
  FolderOpen,
  Image as ImageIcon,
  Lock,
  Moon,
  Music,
  Pause,
  RefreshCw,
  RotateCcw,
  Search,
  Sun,
  Sunset,
  Wind,
  X,
} from 'lucide-react';
import {
  CherishTreeSceneController,
  TreeCameraPreset,
  TreeLightingMood,
} from '../scene/CherishTreeScene';
import {
  fetchPublishedTreeSections,
  fetchTreePhotosBySection,
  fetchTreePhotosForCanopy,
  formatCalendarDate,
  isTreeSchemaMissingError,
  supabase,
  TreePhotoRow,
  TreeSectionSummary,
} from '../services/gardenApi';

interface CherishTreePageProps {
  onBack: () => void;
  onOpenAdmin: () => void;
  onNotify: (message: string) => void;
  musicPlaying?: boolean;
  onToggleMusic?: () => void;
  onMoodChange?: (mood: TreeLightingMood) => void;
  onBreezeChange?: (enabled: boolean) => void;
  onSectionOpen?: (sectionName: string, count: number) => void;
  onPhotoOpen?: (photo: TreePhotoRow | null) => void;
}

const SECTION_PAGE_SIZE = 36;

const LIGHTING_OPTIONS: {
  id: TreeLightingMood;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'morning', label: 'Morning', Icon: Sun },
  { id: 'golden', label: 'Golden', Icon: Sunset },
  { id: 'moonlight', label: 'Moonlit', Icon: Moon },
];

const CAMERA_OPTIONS: { id: TreeCameraPreset; label: string }[] = [
  { id: 'full', label: 'Full Tree' },
  { id: 'canopy', label: 'Canopy' },
  { id: 'charms', label: 'Memories' },
];

interface SectionBucketState {
  open: boolean;
  items: TreePhotoRow[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  loadedOnce: boolean;
  error: string | null;
}

export const CherishTreePage: React.FC<CherishTreePageProps> = ({
  onBack,
  onOpenAdmin,
  onNotify,
  musicPlaying,
  onToggleMusic,
  onMoodChange,
  onBreezeChange,
  onSectionOpen,
  onPhotoOpen,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<CherishTreeSceneController | null>(null);
  const notifyRef = useRef(onNotify);
  notifyRef.current = onNotify;

  // 3D Scene controls
  const [mood, setMood] = useState<TreeLightingMood>('morning');
  const [cameraPreset, setCameraPreset] = useState<TreeCameraPreset>('full');
  const [breezeOn, setBreezeOn] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  // Scalable Folded Sections & 3D Canopy Photos state (up to 1,024 hanging memories)
  const [sections, setSections] = useState<TreeSectionSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [canopyPhotos, setCanopyPhotos] = useState<TreePhotoRow[]>([]);
  const canopyPhotosRef = useRef<TreePhotoRow[]>([]);
  const canopyAbortRef = useRef<{ aborted: boolean } | null>(null);
  const [loadingSections, setLoadingSections] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [sectionBuckets, setSectionBuckets] = useState<
    Record<string, SectionBucketState>
  >({});

  // Search mode (paginated server-side query across all sections)
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TreePhotoRow[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchHasMore, setSearchHasMore] = useState(false);

  // Broken image tracker for clean fallback UI
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Lightbox viewer
  const [lightboxState, setLightboxState] = useState<{
    items: TreePhotoRow[];
    index: number;
  } | null>(null);

  // Mount Three.js 3D Blue Cherish Tree once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const controller = new CherishTreeSceneController(mount, {
      onPhotoSelect: (photo, charmIndex) => {
        if (photo) {
          const allTreePhotos = canopyPhotosRef.current;
          if (allTreePhotos.length > 0) {
            const safeIndex = Math.min(
              Math.max(0, charmIndex),
              allTreePhotos.length - 1
            );
            setLightboxState({ items: allTreePhotos, index: safeIndex });
          } else {
            setLightboxState({ items: [photo], index: 0 });
          }
        } else {
          notifyRef.current(
            'A memory charm awaits — upload photos in Garden Admin ♡'
          );
        }
      },
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });

    controllerRef.current = controller;

    return () => {
      if (canopyAbortRef.current) {
        canopyAbortRef.current.aborted = true;
      }
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Keyboard shortcut H to toggle 3D HUD dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if (
        e.key.toLowerCase() === 'h' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Bind up to 1,024 photos progressively onto the 3D tree hanging Polaroids
  useEffect(() => {
    canopyPhotosRef.current = canopyPhotos;
    controllerRef.current?.setPhotos(canopyPhotos);
  }, [canopyPhotos]);

  const loadSectionPage = useCallback(
    async (sectionName: string, reset: boolean) => {
      let currentOffset = 0;
      setSectionBuckets((prev) => {
        const cur = prev[sectionName] ?? {
          open: true,
          items: [],
          loading: false,
          loadingMore: false,
          hasMore: true,
          loadedOnce: false,
          error: null,
        };
        currentOffset = reset ? 0 : cur.items.length;
        return {
          ...prev,
          [sectionName]: {
            ...cur,
            open: true,
            loading: reset,
            loadingMore: !reset,
            error: null,
          },
        };
      });

      try {
        const batch = await fetchTreePhotosBySection({
          sectionName,
          offset: currentOffset,
          pageSize: SECTION_PAGE_SIZE,
        });

        setSectionBuckets((prev) => {
          const cur = prev[sectionName];
          const nextItems = reset ? batch : [...(cur?.items || []), ...batch];
          return {
            ...prev,
            [sectionName]: {
              open: cur ? cur.open : true,
              items: nextItems,
              loading: false,
              loadingMore: false,
              hasMore: batch.length === SECTION_PAGE_SIZE,
              loadedOnce: true,
              error: null,
            },
          };
        });
      } catch (err) {
        setSectionBuckets((prev) => {
          const cur = prev[sectionName];
          return {
            ...prev,
            [sectionName]: {
              ...(cur || {
                open: true,
                items: [],
                hasMore: false,
                loadedOnce: true,
              }),
              loading: false,
              loadingMore: false,
              error:
                err instanceof Error
                  ? err.message
                  : 'Unable to load this section.',
            },
          };
        });
      }
    },
    []
  );

  const loadTreeIndex = useCallback(async () => {
    setLoadingSections(true);
    setSchemaMissing(false);
    setLoadError(null);

    if (canopyAbortRef.current) {
      canopyAbortRef.current.aborted = true;
    }
    const abortToken = { aborted: false };
    canopyAbortRef.current = abortToken;

    try {
      const summary = await fetchPublishedTreeSections();
      if (abortToken.aborted) return;

      setSections(summary.sections);
      setTotalCount(summary.totalCount);

      // Keep all sections folded by default for 500–1k+ scalability,
      // except auto-expand the first section when total photos <= 36 for instant preview.
      const nextBuckets: Record<string, SectionBucketState> = {};
      summary.sections.forEach((sec, idx) => {
        const autoOpen = idx === 0 && summary.totalCount <= 36;
        nextBuckets[sec.sectionName] = {
          open: autoOpen,
          items: [],
          loading: false,
          loadingMore: false,
          hasMore: sec.count > SECTION_PAGE_SIZE,
          loadedOnce: false,
          error: null,
        };
      });
      setSectionBuckets(nextBuckets);

      if (summary.sections.length > 0 && summary.totalCount <= 36) {
        loadSectionPage(summary.sections[0].sectionName, true);
      }

      // Stream up to 1,024 photos progressively onto the 3D tree canopy
      fetchTreePhotosForCanopy(
        1024,
        (batch) => {
          if (!abortToken.aborted) {
            setCanopyPhotos(batch);
          }
        },
        abortToken
      )
        .then((finalList) => {
          if (!abortToken.aborted) {
            setCanopyPhotos(finalList);
          }
        })
        .catch(() => {
          // Keep any already streamed tree photos intact
        });
    } catch (err) {
      if (isTreeSchemaMissingError(err)) {
        setSchemaMissing(true);
      } else {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load Cherish Tree memories.'
        );
      }
    } finally {
      setLoadingSections(false);
    }
  }, [loadSectionPage]);

  useEffect(() => {
    loadTreeIndex();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      loadTreeIndex();
    });
    return () => subscription.unsubscribe();
  }, [loadTreeIndex]);

  // Debounced search query
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const runSearch = useCallback(async (q: string, reset: boolean) => {
    if (!q) {
      setSearchResults([]);
      setSearchHasMore(false);
      return;
    }
    setSearchLoading(true);
    try {
      const offset = reset ? 0 : searchResults.length;
      const batch = await fetchTreePhotosBySection({
        search: q,
        offset,
        pageSize: SECTION_PAGE_SIZE,
      });
      setSearchResults((prev) => (reset ? batch : [...prev, ...batch]));
      setSearchHasMore(batch.length === SECTION_PAGE_SIZE);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearchLoading(false);
    }
  }, [onNotify, searchResults.length]);

  useEffect(() => {
    if (searchQuery) {
      runSearch(searchQuery, true);
    } else {
      setSearchResults([]);
      setSearchHasMore(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  const toggleSection = (sectionName: string) => {
    const bucket = sectionBuckets[sectionName];
    const nextOpen = !(bucket?.open ?? false);

    setSectionBuckets((prev) => ({
      ...prev,
      [sectionName]: {
        ...(prev[sectionName] ?? {
          items: [],
          loading: false,
          loadingMore: false,
          hasMore: true,
          loadedOnce: false,
          error: null,
        }),
        open: nextOpen,
      },
    }));

    if (nextOpen) {
      const secMeta = sections.find((s) => s.sectionName === sectionName);
      onSectionOpen?.(sectionName, secMeta?.count ?? 0);
      if (!bucket?.loadedOnce && !bucket?.loading) {
        loadSectionPage(sectionName, true);
      }
    }
  };

  const foldAllSections = () => {
    setSectionBuckets((prev) => {
      const next: Record<string, SectionBucketState> = {};
      for (const [key, val] of Object.entries(prev)) {
        next[key] = { ...val, open: false };
      }
      return next;
    });
  };

  const jumpToSection = (sectionName: string) => {
    const bucket = sectionBuckets[sectionName];
    if (!bucket?.open) {
      toggleSection(sectionName);
    }
    window.setTimeout(() => {
      const el = document.getElementById(
        `tree-sec-${encodeURIComponent(sectionName)}`
      );
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Lightbox keyboard navigation
  useEffect(() => {
    if (!lightboxState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxState(null);
      } else if (e.key === 'ArrowRight' && lightboxState.items.length > 1) {
        setLightboxState((prev) =>
          prev
            ? { ...prev, index: (prev.index + 1) % prev.items.length }
            : null
        );
      } else if (e.key === 'ArrowLeft' && lightboxState.items.length > 1) {
        setLightboxState((prev) =>
          prev
            ? {
                ...prev,
                index:
                  (prev.index - 1 + prev.items.length) % prev.items.length,
              }
            : null
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxState]);

  const activeLightboxPhoto = useMemo(() => {
    if (!lightboxState) return null;
    return lightboxState.items[lightboxState.index] ?? null;
  }, [lightboxState]);

  useEffect(() => {
    onPhotoOpen?.(activeLightboxPhoto);
  }, [activeLightboxPhoto, onPhotoOpen]);

  const isDark = mood === 'moonlight';

  return (
    <div className="relative min-h-screen w-full bg-[#f5f8fd] pb-16">
      {/* 3D BLUE CHERISH TREE VIEWPORT */}
      <section className="relative h-[74vh] min-h-[520px] max-h-[820px] w-full overflow-hidden border-b border-[#d9e5f6]">
        <div
          ref={canvasMountRef}
          className="h-full w-full cursor-grab active:cursor-grabbing"
          aria-label="The Cherish Tree"
        />

        {contextLost && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#f4f8ff] px-6 text-center">
            <h2 className="font-display mb-2 text-2xl text-[#254d85]">
              Restoring Cherish Tree
            </h2>
            <p className="text-sm text-[#5e718d]">
              Refreshing the tree view…
            </p>
          </div>
        )}

        {/* Top-Left Minimal Editorial Title */}
        <header className="pointer-events-none absolute left-4 top-4 z-10 max-w-[65vw] text-left sm:left-7 sm:top-6">
          <h1
            className={`font-display text-balance text-3xl font-normal tracking-tight transition-colors duration-300 sm:text-4xl ${
              isDark ? 'text-[#eef5ff]' : 'text-[#254d85]'
            }`}
          >
            The Cherish Tree ♡
          </h1>
          <p
            className={`mt-1 text-xs transition-colors duration-300 sm:text-sm ${
              isDark ? 'text-[#b7ccee]' : 'text-[#5b6f8c]'
            }`}
          >
            Little moments hanging among blue blossoms ♡
          </p>
        </header>

        {/* Top-Right Compact Nav */}
        <div className="absolute right-4 top-4 z-20 flex items-center gap-2 sm:right-6 sm:top-6">
          {onToggleMusic && (
            <button
              type="button"
              onClick={onToggleMusic}
              aria-label={musicPlaying ? 'Pause song' : 'Play song'}
              aria-pressed={!!musicPlaying}
              className={`grid h-9 w-9 place-items-center rounded-full border shadow-sm transition-transform hover:-translate-y-0.5 ${
                musicPlaying
                  ? 'border-[#9ec1f3] bg-[#eaf3ff] text-[#245294]'
                  : 'border-[#d6e3f5] bg-white/95 text-[#2f64ad] hover:bg-[#f4f8ff]'
              }`}
            >
              {musicPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Music className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#d6e3f5] bg-white/95 px-3.5 py-2 text-xs font-medium text-[#2f64ad] shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-[#f4f8ff]"
          >
            <Lock className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Upload Photos</span>
          </button>

          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#d6e3f5] bg-white/95 px-3.5 py-2 text-xs font-medium text-[#2f64ad] shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-[#f4f8ff]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Bouquet
          </button>
        </div>

        {/* Collapsible Bottom Control Dock (Zero backdrop-filter) */}
        <div
          className={`pointer-events-none absolute bottom-4 left-1/2 z-20 flex w-[min(860px,94vw)] -translate-x-1/2 flex-col items-center transition-transform duration-300 ease-out ${
            dockCollapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
          }`}
        >
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            aria-expanded={!dockCollapsed}
            className={`pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1 text-[11px] font-medium shadow-sm transition-colors ${
              isDark
                ? 'border-[#30476d] bg-[#162238]/95 text-[#d7e6ff] hover:bg-[#1e2f4d]'
                : 'border-[#d8e4f5] bg-[#ffffff]/95 text-[#3b5c8a] hover:bg-[#f4f8ff]'
            }`}
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Show Controls
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Hide Controls
              </>
            )}
          </button>

          <div
            className={`pointer-events-auto flex w-full flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-[0_12px_32px_rgba(20,38,70,0.14)] transition-colors duration-300 ${
              isDark
                ? 'border-[#2f456b] bg-[#152137]/95 text-[#e6efff]'
                : 'border-[#dce6f5] bg-[#ffffff]/95 text-[#2a4267]'
            }`}
          >
            <div
              role="group"
              aria-label="Tree lighting mood"
              className={`flex items-center gap-1 rounded-xl p-1 ${
                isDark ? 'bg-[#0f1829]' : 'bg-[#eff4fc]'
              }`}
            >
              {LIGHTING_OPTIONS.map(({ id, label, Icon }) => {
                const active = mood === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setMood(id);
                      controllerRef.current?.setMood(id);
                      onMoodChange?.(id);
                    }}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? isDark
                          ? 'bg-[#2a4a7f] text-white shadow-sm'
                          : 'bg-white text-[#244c85] shadow-sm'
                        : isDark
                          ? 'text-[#9ab2d9] hover:text-white'
                          : 'text-[#5b7192] hover:text-[#244c85]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Tree camera angle"
              className={`flex items-center gap-1 rounded-xl p-1 ${
                isDark ? 'bg-[#0f1829]' : 'bg-[#eff4fc]'
              }`}
            >
              {CAMERA_OPTIONS.map(({ id, label }) => {
                const active = cameraPreset === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setCameraPreset(id);
                      controllerRef.current?.setCameraPreset(id);
                    }}
                    className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? isDark
                          ? 'bg-[#2a4a7f] text-white shadow-sm'
                          : 'bg-white text-[#244c85] shadow-sm'
                        : isDark
                          ? 'text-[#9ab2d9] hover:text-white'
                          : 'text-[#5b7192] hover:text-[#244c85]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !breezeOn;
                  setBreezeOn(next);
                  controllerRef.current?.setBreezeEnabled(next);
                  onBreezeChange?.(next);
                }}
                aria-pressed={breezeOn}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  breezeOn
                    ? isDark
                      ? 'border-[#4a74b8] bg-[#213a66] text-[#e8f2ff]'
                      : 'border-[#bcd3f5] bg-[#eef5ff] text-[#26528f]'
                    : isDark
                      ? 'border-[#2f456b] bg-transparent text-[#8fa8cf] hover:text-white'
                      : 'border-[#dce6f5] bg-transparent text-[#677d9c] hover:text-[#26528f]'
                }`}
              >
                <Wind className="h-3.5 w-3.5 shrink-0" />
                <span>Breeze</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  controllerRef.current?.replayBloom();
                  onNotify('Blue blossoms blooming for Cherish ♡');
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                  isDark
                    ? 'border-[#334b74] bg-[#1b2b47] text-[#dcebff] hover:bg-[#24395e]'
                    : 'border-[#d6e3f5] bg-white text-[#29538f] hover:bg-[#f2f7ff]'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>Bloom</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SCALABLE FOLDED-SECTION MEMORY ARCHIVE (500–1K+ IMAGES READY) */}
      <main className="mx-auto w-full max-w-6xl px-4 pt-10 sm:px-6">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.2em] text-[#4b7ec7]">
              Memory Archive
            </p>
            <h2 className="font-display mt-1 text-3xl font-normal text-[#254d85] sm:text-4xl">
              Branches of Our Moments
            </h2>
            <p className="mt-1.5 text-xs text-[#5d718f] tabular-nums">
              {totalCount} {totalCount === 1 ? 'photo' : 'photos'} organized into{' '}
              {sections.length} folded{' '}
              {sections.length === 1 ? 'section' : 'sections'}
              {canopyPhotos.length > 0
                ? ` · ${canopyPhotos.length} hanging on the 3D tree`
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {sections.length > 0 && !searchQuery && (
              <button
                type="button"
                onClick={foldAllSections}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#dce6f5] bg-white px-3.5 py-2 text-xs font-medium text-[#375b8f] hover:bg-[#f4f8ff]"
              >
                <FolderClosed className="h-3.5 w-3.5" />
                Fold All
              </button>
            )}
            <button
              type="button"
              onClick={loadTreeIndex}
              disabled={loadingSections}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#dce6f5] bg-white px-3.5 py-2 text-xs font-medium text-[#375b8f] hover:bg-[#f4f8ff] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingSections ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </header>

        {/* Search + Quick Section Jump Bar */}
        <section
          aria-label="Search and section navigation"
          className="mb-6 space-y-3 rounded-2xl border border-[#dce6f5] bg-white p-3.5 shadow-xs"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#788cab]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search photos by title, caption, or section…"
              aria-label="Search Cherish Tree photos"
              className="w-full rounded-xl border border-[#e3ecf8] bg-[#f8fbff] py-2.5 pl-9 pr-3 text-sm text-[#273449] placeholder-[#7d8fa8] outline-none transition-colors focus:border-[#5e90d8] focus:bg-white"
            />
          </div>

          {!searchQuery && sections.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="mr-1 text-[11px] font-medium text-[#6b7f9c]">
                Jump to:
              </span>
              {sections.map((sec) => (
                <button
                  key={sec.sectionName}
                  type="button"
                  onClick={() => jumpToSection(sec.sectionName)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e3ecf8] bg-[#f7faff] px-2.5 py-1 text-xs font-medium text-[#2f5b99] transition-colors hover:border-[#bdd3f2] hover:bg-[#eaf2fe]"
                >
                  <span>{sec.sectionName}</span>
                  <span className="text-[11px] text-[#6d809c] tabular-nums">
                    ({sec.count})
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* States: Schema Missing / Loading / Error / Empty / Search / Folded Sections */}
        {loadingSections ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl border border-[#e3ecf8] bg-white"
              />
            ))}
          </div>
        ) : schemaMissing ? (
          <div className="rounded-2xl border border-dashed border-[#c7daf3] bg-white p-8 text-center">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-[#eaf2fe] text-[#2f64ad]">
              <ImageIcon className="h-6 w-6" />
            </div>
            <h3 className="font-display text-2xl text-[#254d85]">
              Ready to plant your first photo memories
            </h3>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#5c708d]">
              Open <strong>Garden Admin → Cherish Tree</strong> to create the
              photo storage table in Supabase and upload batches of memories.
            </p>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#2f64ad] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#245294]"
            >
              <Lock className="h-3.5 w-3.5" />
              Open Garden Admin
            </button>
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-dashed border-[#f0c7d0] bg-white p-8 text-center">
            <p className="text-sm text-[#9e3148]">{loadError}</p>
            <button
              type="button"
              onClick={loadTreeIndex}
              className="mt-4 rounded-full border border-[#d6e3f5] bg-[#f4f8ff] px-5 py-2 text-xs font-semibold text-[#2f64ad]"
            >
              Try again
            </button>
          </div>
        ) : searchQuery ? (
          <section className="rounded-2xl border border-[#dce6f5] bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-2xl text-[#254d85]">
                Search results for &ldquo;{searchQuery}&rdquo;
              </h3>
              <span className="text-xs text-[#647896] tabular-nums">
                {searchResults.length} shown
              </span>
            </div>

            {searchLoading && searchResults.length === 0 ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {[0, 1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="aspect-[4/3] animate-pulse rounded-xl bg-[#edf3fc]"
                  />
                ))}
              </div>
            ) : searchResults.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#647896]">
                No photos matched &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {searchResults.map((photo, idx) => (
                    <PhotoGridTile
                      key={photo.id}
                      photo={photo}
                      broken={!!failedImages[photo.id]}
                      onError={() =>
                        setFailedImages((p) => ({ ...p, [photo.id]: true }))
                      }
                      onClick={() =>
                        setLightboxState({ items: searchResults, index: idx })
                      }
                    />
                  ))}
                </div>
                {searchHasMore && (
                  <div className="mt-6 text-center">
                    <button
                      type="button"
                      disabled={searchLoading}
                      onClick={() => runSearch(searchQuery, false)}
                      className="rounded-full border border-[#d6e3f5] bg-[#f4f8ff] px-5 py-2 text-xs font-semibold text-[#2f64ad] hover:bg-white"
                    >
                      {searchLoading ? 'Loading…' : 'Load more matches'}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        ) : sections.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#c7daf3] bg-white p-10 text-center">
            <h3 className="font-display text-2xl text-[#254d85]">
              No photo memories planted yet ♡
            </h3>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#5c708d]">
              Upload photos from <strong>Garden Admin → Cherish Tree</strong> to
              hang them on the branches and organize them into sections below.
            </p>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#2f64ad] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#245294]"
            >
              <Lock className="h-3.5 w-3.5" />
              Upload Photos in Admin
            </button>
          </div>
        ) : (
          /* FOLDED SECTION ACCORDIONS */
          <div className="space-y-4">
            {sections.map((sec) => {
              const bucket = sectionBuckets[sec.sectionName] ?? {
                open: false,
                items: [],
                loading: false,
                loadingMore: false,
                hasMore: true,
                loadedOnce: false,
                error: null,
              };

              return (
                <section
                  key={sec.sectionName}
                  id={`tree-sec-${encodeURIComponent(sec.sectionName)}`}
                  className="overflow-hidden rounded-2xl border border-[#dce6f5] bg-white shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleSection(sec.sectionName)}
                    aria-expanded={bucket.open}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#f7faff]"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors ${
                          bucket.open
                            ? 'bg-[#2f64ad] text-white'
                            : 'bg-[#eaf2fe] text-[#2f64ad]'
                        }`}
                      >
                        {bucket.open ? (
                          <FolderOpen className="h-5 w-5" />
                        ) : (
                          <FolderClosed className="h-5 w-5" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <h3 className="font-display truncate text-2xl font-normal text-[#254d85]">
                          {sec.sectionName}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#647896] tabular-nums">
                          {sec.count} {sec.count === 1 ? 'photo' : 'photos'}
                          {sec.latestDate
                            ? ` · Latest ${formatCalendarDate(sec.latestDate)}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 text-xs font-medium text-[#3b66a6]">
                      <span className="hidden sm:inline">
                        {bucket.open ? 'Fold' : 'Open section'}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-200 ${
                          bucket.open ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {bucket.open && (
                    <div className="border-t border-[#ebf1fa] px-5 pb-6 pt-5">
                      {bucket.loading ? (
                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                          {Array.from({
                            length: Math.min(8, sec.count),
                          }).map((_, idx) => (
                            <div
                              key={idx}
                              className="aspect-[4/3] animate-pulse rounded-xl bg-[#edf3fc]"
                            />
                          ))}
                        </div>
                      ) : bucket.error ? (
                        <div className="py-6 text-center">
                          <p className="text-xs text-[#9e3148]">
                            {bucket.error}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              loadSectionPage(sec.sectionName, true)
                            }
                            className="mt-3 rounded-full border border-[#d6e3f5] px-4 py-1.5 text-xs font-semibold text-[#2f64ad]"
                          >
                            Retry
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                            {bucket.items.map((photo, idx) => (
                              <PhotoGridTile
                                key={photo.id}
                                photo={photo}
                                broken={!!failedImages[photo.id]}
                                onError={() =>
                                  setFailedImages((p) => ({
                                    ...p,
                                    [photo.id]: true,
                                  }))
                                }
                                onClick={() =>
                                  setLightboxState({
                                    items: bucket.items,
                                    index: idx,
                                  })
                                }
                              />
                            ))}
                          </div>

                          {bucket.hasMore && (
                            <div className="mt-6 flex items-center justify-center">
                              <button
                                type="button"
                                disabled={bucket.loadingMore}
                                onClick={() =>
                                  loadSectionPage(sec.sectionName, false)
                                }
                                className="inline-flex items-center gap-2 rounded-full border border-[#d6e3f5] bg-[#f4f8ff] px-5 py-2 text-xs font-semibold text-[#2f64ad] transition-colors hover:bg-white disabled:opacity-50 tabular-nums"
                              >
                                {bucket.loadingMore
                                  ? 'Loading more photos…'
                                  : `Load more (${bucket.items.length} of ${sec.count})`}
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* FULLSCREEN PHOTO LIGHTBOX */}
      <AnimatePresence>
        {activeLightboxPhoto && lightboxState && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxState(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1a2b]/85 p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#2c4368] bg-[#fcfdff] shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setLightboxState(null)}
                aria-label="Close photo viewer"
                className="absolute right-3.5 top-3.5 z-20 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-[#254d85] shadow-md hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="relative flex max-h-[65vh] min-h-[260px] items-center justify-center bg-[#eef4fc]">
                {failedImages[activeLightboxPhoto.id] ? (
                  <div className="flex flex-col items-center justify-center p-10 text-center text-[#5c708d]">
                    <ImageIcon className="mb-2 h-10 w-10 opacity-60" />
                    <p className="text-sm font-medium">
                      {activeLightboxPhoto.title || 'Cherished Memory'}
                    </p>
                  </div>
                ) : (
                  <img
                    src={activeLightboxPhoto.image_url}
                    alt={activeLightboxPhoto.title || 'Cherished memory'}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((p) => ({
                        ...p,
                        [activeLightboxPhoto.id]: true,
                      }))
                    }
                    className="max-h-[65vh] w-full object-contain"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-[#5c84bc]">
                    {activeLightboxPhoto.section_name}
                    {activeLightboxPhoto.taken_date ||
                    activeLightboxPhoto.created_at
                      ? ` · ${formatCalendarDate(
                          activeLightboxPhoto.taken_date ||
                            activeLightboxPhoto.created_at
                        )}`
                      : ''}
                  </p>
                  <h3 className="font-display mt-1 text-2xl font-normal text-[#254d85]">
                    {activeLightboxPhoto.title || 'A Cherished Moment ♡'}
                  </h3>
                  {activeLightboxPhoto.caption && (
                    <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#4b5c75]">
                      {activeLightboxPhoto.caption}
                    </p>
                  )}
                </div>

                {lightboxState.items.length > 1 && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxState((prev) =>
                          prev
                            ? {
                                ...prev,
                                index:
                                  (prev.index - 1 + prev.items.length) %
                                  prev.items.length,
                              }
                            : null
                        )
                      }
                      aria-label="Previous photo"
                      className="grid h-9 w-9 place-items-center rounded-full border border-[#d6e3f5] bg-white text-[#2f64ad] hover:bg-[#f4f8ff]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-xs text-[#647896] tabular-nums">
                      {lightboxState.index + 1} / {lightboxState.items.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxState((prev) =>
                          prev
                            ? {
                                ...prev,
                                index: (prev.index + 1) % prev.items.length,
                              }
                            : null
                        )
                      }
                      aria-label="Next photo"
                      className="grid h-9 w-9 place-items-center rounded-full border border-[#d6e3f5] bg-white text-[#2f64ad] hover:bg-[#f4f8ff]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface PhotoGridTileProps {
  photo: TreePhotoRow;
  broken: boolean;
  onError: () => void;
  onClick: () => void;
}

const PhotoGridTile: React.FC<PhotoGridTileProps> = ({
  photo,
  broken,
  onError,
  onClick,
}) => {
  const displayDate = photo.taken_date || photo.created_at;
  return (
    <button
      type="button"
      onClick={onClick}
      className="group overflow-hidden rounded-xl border border-[#e3ecf8] bg-[#f8fbff] text-left transition-all duration-200 hover:-translate-y-1 hover:border-[#bdd3f2] hover:shadow-md focus-visible:outline-2 focus-visible:outline-[#3b73c9] [content-visibility:auto] [contain-intrinsic-size:220px]"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#eaf2fe]">
        {broken ? (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#e7f0fd] to-[#d6e6fb] px-3 text-center text-[#3d649e]">
            <ImageIcon className="mb-1.5 h-6 w-6 opacity-70" />
            <span className="line-clamp-1 text-[11px] font-medium">
              {photo.title || 'Cherished Memory'}
            </span>
          </div>
        ) : (
          <img
            src={photo.image_url}
            alt={photo.title || 'Cherished memory'}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={onError}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
      </div>

      <div className="px-3 py-2.5">
        <p className="truncate text-xs font-semibold text-[#253b5e]">
          {photo.title || 'A Cherished Moment ♡'}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-[#6d809c] tabular-nums">
          {formatCalendarDate(displayDate)}
        </p>
      </div>
    </button>
  );
};
