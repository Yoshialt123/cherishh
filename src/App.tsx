import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Music, Pause } from 'lucide-react';
import { EnvelopeIntro } from './components/EnvelopeIntro';
import { BouquetViewport } from './components/BouquetViewport';
import { DailyWordCard } from './components/DailyWordCard';
import { SideMenu } from './components/SideMenu';
import { LittleNotesPage } from './components/LittleNotesPage';
import { DailyWordsBoard } from './components/DailyWordsBoard';
import { CherishTreePage } from './components/CherishTreePage';
import { AdminConsole, GardenRoute } from './components/AdminConsole';
import { DailyWordEntry, fetchLatestDailyWord } from './services/dailyWord';
import {
  DailyNoteRow,
  fetchPublishedDailyNotesBatch,
  StickyNoteRow,
  supabase,
  TreePhotoRow,
} from './services/gardenApi';
import {
  AdaptiveSongEngine,
  GardenLightingMood,
  MusicInteractionContext,
  OpenedGardenView,
  requestAiMusicProfile,
} from './audio/adaptiveSongEngine';

function resolveRoute(pathname: string): GardenRoute {
  const normalized = pathname.toLowerCase();
  if (normalized.includes('little-notes')) return '/little-notes';
  if (
    normalized.includes('sticky-notes') ||
    normalized.includes('daily-notes')
  ) {
    return '/sticky-notes';
  }
  if (normalized.includes('cherish-tree')) return '/cherish-tree';
  if (normalized.includes('admin')) return '/admin';
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<GardenRoute>(() =>
    resolveRoute(window.location.pathname)
  );
  const [hasOpened, setHasOpened] = useState(false);
  const [isOpening, setIsOpening] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Adaptive AI Song state ("wave to earth - love.")
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [lightingMood, setLightingMood] =
    useState<GardenLightingMood>('morning');
  const [breezeOn, setBreezeOn] = useState(true);
  const [interactionContext, setInteractionContext] =
    useState<MusicInteractionContext>({ kind: 'view' });
  const [musicMoodLabel, setMusicMoodLabel] = useState<string | null>(null);

  const [dailyWord, setDailyWord] = useState<DailyWordEntry | null>(null);
  const [dailyNotesList, setDailyNotesList] = useState<DailyNoteRow[]>([]);
  const [dailyNotesLoading, setDailyNotesLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const songEngineRef = useRef<AdaptiveSongEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const aiErrorNotifiedRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  }, []);

  const refreshDailyNotes = useCallback(async () => {
    setDailyNotesLoading(true);
    try {
      const [latest, recent] = await Promise.all([
        fetchLatestDailyWord(),
        fetchPublishedDailyNotesBatch(0, 6).catch(() => [] as DailyNoteRow[]),
      ]);
      setDailyWord(latest);
      setDailyNotesList(recent);
    } finally {
      setDailyNotesLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshDailyNotes();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      refreshDailyNotes();
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [refreshDailyNotes]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveRoute(window.location.pathname));
      setInteractionContext({ kind: 'view' });
      setMenuOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Initialize & dispose Web Audio DSP song engine
  useEffect(() => {
    const engine = new AdaptiveSongEngine();
    songEngineRef.current = engine;
    return () => {
      engine.dispose();
      songEngineRef.current = null;
    };
  }, []);

  // Determine the current opened view for Gemini acoustic direction
  const openedView = useMemo<OpenedGardenView>(() => {
    if (route === '/little-notes') return 'little-notes';
    if (route === '/sticky-notes') return 'sticky-notes';
    if (route === '/cherish-tree') return 'cherish-tree';
    if (route === '/admin') return 'admin';
    return hasOpened ? 'bouquet' : 'envelope';
  }, [route, hasOpened]);

  // Adjust wave to earth - love. via Gemini AI whenever opened content or mood changes
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      requestAiMusicProfile(
        {
          openedView,
          lightingMood,
          breezeOn,
          interaction: interactionContext,
        },
        controller.signal
      )
        .then(({ profile }) => {
          if (controller.signal.aborted) return;
          songEngineRef.current?.applyProfile(profile);
          setMusicMoodLabel(profile.moodLabel);
          aiErrorNotifiedRef.current = false;
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          if (!aiErrorNotifiedRef.current) {
            aiErrorNotifiedRef.current = true;
            const msg =
              err instanceof Error
                ? err.message
                : 'Could not adjust song mood with AI.';
            showToast(msg);
          }
        });
    }, 220);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [openedView, lightingMood, breezeOn, interactionContext, showToast]);

  const navigate = useCallback(
    (nextRoute: GardenRoute) => {
      if (window.location.pathname !== nextRoute) {
        window.history.pushState({}, '', nextRoute);
      }
      if (nextRoute === '/' && route !== '/') {
        setHasOpened(true);
        setIsOpening(false);
        refreshDailyNotes();
      }
      setInteractionContext({ kind: 'view' });
      setRoute(nextRoute);
      setMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [route, refreshDailyNotes]
  );

  const toggleMusic = useCallback(async () => {
    const engine = songEngineRef.current;
    if (!engine) return;

    if (musicPlaying) {
      engine.pause();
      setMusicPlaying(false);
    } else {
      try {
        await engine.play();
        setMusicPlaying(true);
      } catch {
        showToast('Tap anywhere first to start wave to earth - love. ♡');
      }
    }
  }, [musicPlaying, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
    };
  }, []);

  const handleOpenEnvelope = () => {
    if (isOpening || hasOpened) return;
    setIsOpening(true);
    setInteractionContext({
      kind: 'envelope-open',
      title: 'For Cherish Envelope',
    });

    if (!musicPlaying && songEngineRef.current) {
      songEngineRef.current
        .play()
        .then(() => setMusicPlaying(true))
        .catch(() => {});
    }

    openTimerRef.current = window.setTimeout(() => {
      setHasOpened(true);
      setIsOpening(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 850);
  };

  const handleReturnToEnvelope = () => {
    setMenuOpen(false);
    setHasOpened(false);
    setIsOpening(false);
    setInteractionContext({ kind: 'view' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFlowerOpen = useCallback((name: string, note: string) => {
    setInteractionContext({
      kind: 'flower',
      title: name,
      snippet: note,
    });
  }, []);

  const handlePaperToggle = useCallback((opened: boolean) => {
    setInteractionContext({
      kind: 'paper',
      title: opened ? 'Opened Wrapping Folds' : 'Closed Wrapping Folds',
    });
  }, []);

  const handleLittleNoteOpen = useCallback((note: StickyNoteRow | null) => {
    setInteractionContext((prev) => {
      if (!note) {
        return prev.kind === 'note' ? { kind: 'view' } : prev;
      }
      return {
        kind: 'note',
        title: note.title || 'Little Note',
        snippet: (note.content || '').slice(0, 180),
      };
    });
  }, []);

  const handleDailyWordOpen = useCallback((note: DailyNoteRow | null) => {
    setInteractionContext((prev) => {
      if (!note) {
        return prev.kind === 'daily-word' ? { kind: 'view' } : prev;
      }
      return {
        kind: 'daily-word',
        title: note.title || 'Daily Word',
        snippet: (note.content || '').slice(0, 180),
        detail: note.note_date || undefined,
      };
    });
  }, []);

  const handleTreeSectionOpen = useCallback(
    (sectionName: string, count: number) => {
      setInteractionContext({
        kind: 'tree-section',
        title: sectionName,
        detail: `${count} photos`,
      });
    },
    []
  );

  const handleTreePhotoOpen = useCallback((photo: TreePhotoRow | null) => {
    setInteractionContext((prev) => {
      if (!photo) {
        return prev.kind === 'tree-photo' ? { kind: 'view' } : prev;
      }
      return {
        kind: 'tree-photo',
        title: photo.title || 'Cherished Moment',
        snippet: (photo.caption || '').slice(0, 180),
        detail: photo.section_name,
      };
    });
  }, []);

  const musicTooltip = musicMoodLabel
    ? `wave to earth - love. · ${musicMoodLabel}`
    : 'wave to earth - love.';

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden">
      {route === '/little-notes' && (
        <LittleNotesPage
          onBack={() => navigate('/')}
          onNotify={showToast}
          musicPlaying={musicPlaying}
          onToggleMusic={toggleMusic}
          onNoteOpen={handleLittleNoteOpen}
        />
      )}

      {route === '/sticky-notes' && (
        <DailyWordsBoard
          onBack={() => navigate('/')}
          onNotify={showToast}
          musicPlaying={musicPlaying}
          onToggleMusic={toggleMusic}
          onDailyWordOpen={handleDailyWordOpen}
        />
      )}

      {route === '/cherish-tree' && (
        <CherishTreePage
          onBack={() => navigate('/')}
          onOpenAdmin={() => navigate('/admin')}
          onNotify={showToast}
          musicPlaying={musicPlaying}
          onToggleMusic={toggleMusic}
          onMoodChange={setLightingMood}
          onBreezeChange={setBreezeOn}
          onSectionOpen={handleTreeSectionOpen}
          onPhotoOpen={handleTreePhotoOpen}
        />
      )}

      {route === '/admin' && (
        <AdminConsole onNavigate={navigate} onNotify={showToast} />
      )}

      {route === '/' && (
        <>
          {/* Subtle floating botanical accents */}
          {!hasOpened && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-0"
            >
              <span className="decor-float absolute left-[8%] top-[12%] text-2xl text-[#5a91db]/50">
                ♡
              </span>
              <span
                className="decor-float absolute right-[10%] top-[20%] text-2xl text-[#6da1e6]/55"
                style={{ animationDelay: '1s' }}
              >
                ✿
              </span>
              <span
                className="decor-float absolute bottom-[14%] left-[12%] text-xl text-[#80ace8]/55"
                style={{ animationDelay: '2s' }}
              >
                ୨୧
              </span>
              <span
                className="decor-float absolute bottom-[12%] right-[12%] text-2xl text-[#5a91db]/50"
                style={{ animationDelay: '1.5s' }}
              >
                ♡
              </span>
            </div>
          )}

          {/* Top-right Music toggle while Envelope is closed */}
          {!hasOpened && (
            <div className="fixed right-4 top-4 z-30 sm:right-6 sm:top-5">
              <button
                type="button"
                onClick={toggleMusic}
                title={musicTooltip}
                aria-label={
                  musicPlaying
                    ? 'Pause wave to earth - love.'
                    : 'Play wave to earth - love.'
                }
                aria-pressed={musicPlaying}
                className={`grid h-11 w-11 place-items-center rounded-full border shadow-md transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#3b73c9] ${
                  musicPlaying
                    ? 'border-[#9ec1f3] bg-[#eaf3ff] text-[#245294]'
                    : 'border-[#dce6f5] bg-white/95 text-[#2f64ad]'
                }`}
              >
                {musicPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Music className="h-4 w-4" />
                )}
              </button>
            </div>
          )}

          {/* Envelope Intro */}
          {!hasOpened && (
            <EnvelopeIntro isOpening={isOpening} onOpen={handleOpenEnvelope} />
          )}

          {/* Main 3D Blue Bouquet Experience */}
          {hasOpened && (
            <main className="relative z-10 w-full">
              {/* Top-Right Compact Controls (Music + Menu) */}
              <div className="fixed right-4 top-4 z-30 flex items-center gap-2.5 sm:right-6 sm:top-5">
                <button
                  type="button"
                  onClick={toggleMusic}
                  title={musicTooltip}
                  aria-label={
                    musicPlaying
                      ? 'Pause wave to earth - love.'
                      : 'Play wave to earth - love.'
                  }
                  aria-pressed={musicPlaying}
                  className={`grid h-11 w-11 place-items-center rounded-full border shadow-md transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#3b73c9] ${
                    musicPlaying
                      ? 'border-[#9ec1f3] bg-[#eaf3ff] text-[#245294]'
                      : 'border-[#dce6f5] bg-white/95 text-[#2f64ad]'
                  }`}
                >
                  {musicPlaying ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Music className="h-4 w-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  aria-label="Open menu"
                  className="grid h-11 w-11 place-items-center rounded-full border border-[#dce6f5] bg-white/95 text-[#2f64ad] shadow-md transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#3b73c9]"
                >
                  <Menu className="h-4 w-4" />
                </button>
              </div>

              <BouquetViewport
                isVisible={hasOpened}
                onNotify={showToast}
                onMoodChange={setLightingMood}
                onBreezeChange={setBreezeOn}
                onFlowerOpen={handleFlowerOpen}
                onPaperToggle={handlePaperToggle}
              />

              <DailyWordCard
                entry={dailyWord}
                recentNotes={dailyNotesList}
                loadingNotes={dailyNotesLoading}
                onOpenDailyBoard={() => navigate('/sticky-notes')}
                onRefreshDailyNotes={refreshDailyNotes}
                onReturnToEnvelope={handleReturnToEnvelope}
                onNotify={showToast}
              />
            </main>
          )}
        </>
      )}

      {/* Side Menu */}
      <SideMenu
        isOpen={menuOpen}
        currentRoute={route}
        onClose={() => setMenuOpen(false)}
        onNavigate={navigate}
      />

      {/* Toast Notification */}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed bottom-20 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 whitespace-nowrap rounded-full border border-[#d6e3f5] bg-white/95 px-5 py-2.5 text-xs font-medium text-[#2b548f] shadow-lg transition-all duration-300 ${
          toastMessage
            ? 'translate-y-0 opacity-100'
            : 'translate-y-4 opacity-0'
        }`}
      >
        {toastMessage ?? ''}
      </div>
    </div>
  );
}
