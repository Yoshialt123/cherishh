import { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Music, Pause } from 'lucide-react';
import { EnvelopeIntro } from './components/EnvelopeIntro';
import { BouquetViewport } from './components/BouquetViewport';
import { DailyWordCard } from './components/DailyWordCard';
import { SideMenu } from './components/SideMenu';
import { LittleNotesPage } from './components/LittleNotesPage';
import { DailyWordsBoard } from './components/DailyWordsBoard';
import { AdminConsole, GardenRoute } from './components/AdminConsole';
import { DailyWordEntry, fetchLatestDailyWord } from './services/dailyWord';
import {
  DailyNoteRow,
  fetchPublishedDailyNotesBatch,
  supabase,
} from './services/gardenApi';

const CHIME_NOTES = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46];

function resolveRoute(pathname: string): GardenRoute {
  const normalized = pathname.toLowerCase();
  if (normalized.includes('little-notes')) return '/little-notes';
  if (
    normalized.includes('sticky-notes') ||
    normalized.includes('daily-notes')
  ) {
    return '/sticky-notes';
  }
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
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [dailyWord, setDailyWord] = useState<DailyWordEntry | null>(null);
  const [dailyNotesList, setDailyNotesList] = useState<DailyNoteRow[]>([]);
  const [dailyNotesLoading, setDailyNotesLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const musicTimerRef = useRef<number | null>(null);
  const noteIdxRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const openTimerRef = useRef<number | null>(null);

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
      setMenuOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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
      setRoute(nextRoute);
      setMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [route, refreshDailyNotes]
  );

  const playChime = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;

    const freq = CHIME_NOTES[noteIdxRef.current % CHIME_NOTES.length];
    noteIdxRef.current += 1;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(now + 1.15);
  }, []);

  const toggleMusic = async () => {
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        showToast('Your browser does not support audio playback. ♡');
        return;
      }
      audioCtxRef.current = new AudioCtx();
    }

    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume();
    }

    if (musicPlaying) {
      if (musicTimerRef.current) {
        window.clearInterval(musicTimerRef.current);
        musicTimerRef.current = null;
      }
      setMusicPlaying(false);
    } else {
      setMusicPlaying(true);
      playChime();
      musicTimerRef.current = window.setInterval(playChime, 1300);
    }
  };

  useEffect(() => {
    return () => {
      if (musicTimerRef.current) window.clearInterval(musicTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const handleOpenEnvelope = () => {
    if (isOpening || hasOpened) return;
    setIsOpening(true);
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleComingSoon = (name: string) => {
    setMenuOpen(false);
    showToast(`${name} is coming soon! ♡`);
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden">
      {route === '/little-notes' && (
        <LittleNotesPage onBack={() => navigate('/')} onNotify={showToast} />
      )}

      {route === '/sticky-notes' && (
        <DailyWordsBoard onBack={() => navigate('/')} onNotify={showToast} />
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
                  aria-label={musicPlaying ? 'Pause music' : 'Play music'}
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

              <BouquetViewport isVisible={hasOpened} onNotify={showToast} />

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
        onComingSoon={handleComingSoon}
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
