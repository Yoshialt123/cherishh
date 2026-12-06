import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sun,
  Sunset,
  Moon,
  Wind,
} from 'lucide-react';
import {
  BouquetSceneController,
  CameraPreset,
  LightingMood,
} from '../scene/BouquetScene';

interface BouquetViewportProps {
  isVisible: boolean;
  onNotify: (message: string) => void;
  onMoodChange?: (mood: LightingMood) => void;
  onBreezeChange?: (enabled: boolean) => void;
  onFlowerOpen?: (name: string, note: string) => void;
  onPaperToggle?: (opened: boolean) => void;
}

const LIGHTING_OPTIONS: {
  id: LightingMood;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'morning', label: 'Morning', Icon: Sun },
  { id: 'golden', label: 'Golden', Icon: Sunset },
  { id: 'moonlight', label: 'Moonlit', Icon: Moon },
];

const CAMERA_OPTIONS: { id: CameraPreset; label: string }[] = [
  { id: 'front', label: 'Bouquet' },
  { id: 'crown', label: 'Crown' },
  { id: 'closeup', label: 'Close-Up' },
];

export const BouquetViewport: React.FC<BouquetViewportProps> = ({
  isVisible,
  onNotify,
  onMoodChange,
  onBreezeChange,
  onFlowerOpen,
  onPaperToggle,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<BouquetSceneController | null>(null);
  const notifyRef = useRef(onNotify);
  notifyRef.current = onNotify;
  const flowerOpenRef = useRef(onFlowerOpen);
  flowerOpenRef.current = onFlowerOpen;
  const paperToggleRef = useRef(onPaperToggle);
  paperToggleRef.current = onPaperToggle;

  const [mood, setMood] = useState<LightingMood>('morning');
  const moodRef = useRef<LightingMood>(mood);
  moodRef.current = mood;

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('front');
  const [breezeOn, setBreezeOn] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [activeFlowerNote, setActiveFlowerNote] = useState<{
    name: string;
    note: string;
    isOpen: boolean;
    tulipId: number;
  } | null>(null);

  const whisperAbortRef = useRef<AbortController | null>(null);
  const lastWhisperByTulipRef = useRef<Record<number, string>>({});
  const whisperErrorNotifiedRef = useRef(false);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const controller = new BouquetSceneController(mount, {
      onFlowerSelect: (name, baseNote, isOpen, tulipId) => {
        whisperAbortRef.current?.abort();
        const abortController = new AbortController();
        whisperAbortRef.current = abortController;

        const previousText = lastWhisperByTulipRef.current[tulipId] || '';
        const immediateNote = previousText || baseNote;

        setActiveFlowerNote({
          name,
          note: immediateNote,
          isOpen,
          tulipId,
        });
        flowerOpenRef.current?.(name, immediateNote);

        fetch('/api/ai/flower-whisper', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortController.signal,
          body: JSON.stringify({
            flowerName: name,
            baseNote,
            previousText,
            lightingMood: moodRef.current,
            isOpen,
          }),
        })
          .then(async (res) => {
            const data = (await res.json().catch(() => ({}))) as {
              note?: string;
              error?: string;
            };
            if (!res.ok || !data.note) {
              throw new Error(
                data.error || `Could not refresh flower wording (${res.status})`
              );
            }
            if (abortController.signal.aborted) return;

            const freshNote = data.note.trim();
            if (!freshNote) return;

            whisperErrorNotifiedRef.current = false;
            lastWhisperByTulipRef.current[tulipId] = freshNote;
            setActiveFlowerNote((prev) =>
              prev && prev.tulipId === tulipId
                ? { ...prev, note: freshNote, isOpen }
                : prev
            );
            if (freshNote !== immediateNote) {
              flowerOpenRef.current?.(name, freshNote);
            }
          })
          .catch((err) => {
            if (abortController.signal.aborted) return;
            if (!whisperErrorNotifiedRef.current) {
              whisperErrorNotifiedRef.current = true;
              const msg =
                err instanceof Error
                  ? err.message
                  : 'Unable to rephrase flower note.';
              notifyRef.current(msg);
            }
          });
      },
      onPaperTouch: (touched) => {
        notifyRef.current(
          touched
            ? 'Wrapping folds opened gently ♡'
            : 'Wrapping folds tucked back ♡'
        );
        paperToggleRef.current?.(touched);
      },
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });

    controllerRef.current = controller;

    return () => {
      whisperAbortRef.current?.abort();
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Trigger a fresh bloom reveal whenever the user opens the envelope
  useEffect(() => {
    if (isVisible && controllerRef.current) {
      controllerRef.current.replayBloom();
    }
  }, [isVisible]);

  // Keyboard shortcut H to toggle controls dock
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() === 'h' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleMoodChange = (nextMood: LightingMood) => {
    setMood(nextMood);
    controllerRef.current?.setMood(nextMood);
    onMoodChange?.(nextMood);
  };

  const handleCameraChange = (preset: CameraPreset) => {
    setCameraPreset(preset);
    controllerRef.current?.setCameraPreset(preset);
  };

  const handleReplayBloom = () => {
    whisperAbortRef.current?.abort();
    setActiveFlowerNote(null);
    controllerRef.current?.replayBloom();
    notifyRef.current('Blooming anew for Cherish ♡');
  };

  const handleToggleBreeze = () => {
    const next = !breezeOn;
    setBreezeOn(next);
    controllerRef.current?.setBreezeEnabled(next);
    onBreezeChange?.(next);
  };

  const isDark = mood === 'moonlight';

  return (
    <div
      id="bouquet"
      className="relative h-[78vh] min-h-[540px] max-h-[840px] w-full overflow-hidden border-b border-[#dde7f6]"
    >
      {/* Isolated WebGL mount container */}
      <div
        ref={canvasMountRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D blue tulip bouquet"
      />

      {/* Context lost fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#f4f8ff] px-6 text-center">
          <h3 className="font-display mb-2 text-2xl text-[#254d85]">
            Restoring 3D Bouquet
          </h3>
          <p className="text-sm text-[#5e718d]">
            Your graphics context is refreshing. One moment, please.
          </p>
        </div>
      )}

      {/* Minimal Top-Left Editorial Title */}
      <header className="pointer-events-none absolute left-5 top-5 z-10 max-w-[70vw] text-left sm:left-8 sm:top-7">
        <h2
          className={`font-display text-balance text-3xl font-normal tracking-tight transition-colors duration-300 sm:text-[42px] sm:leading-tight ${
            isDark ? 'text-[#eef5ff]' : 'text-[#254d85]'
          }`}
        >
          For Cherish ♡
        </h2>
        <p
          className={`mt-1 text-xs tracking-wide transition-colors duration-300 sm:text-sm ${
            isDark ? 'text-[#b7ccee]' : 'text-[#5b6f8c]'
          }`}
        >
          It&apos;s not great but i hope you&apos;ll love it
        </p>
      </header>

      {/* Selected Tulip Note Banner (top-center subtle floating note, dismissible) */}
      <AnimatePresence>
        {activeFlowerNote && (
          <motion.div
            key={`banner-${activeFlowerNote.tulipId}`}
            role="status"
            initial={{ opacity: 0, y: -10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.26, ease: 'easeOut' }}
            className={`absolute left-1/2 top-20 z-20 flex w-[min(430px,90vw)] -translate-x-1/2 items-center gap-3 rounded-xl border px-4 py-2.5 text-left shadow-lg transition-colors sm:top-6 ${
              isDark
                ? 'border-[#334b74] bg-[#162238]/95 text-[#e6efff]'
                : 'border-[#d7e4f7] bg-[#ffffff]/95 text-[#273d5e]'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[11px] font-semibold tracking-wide text-[#4983d6]">
                  {activeFlowerNote.name}
                </p>
                <span className="shrink-0 text-[10px] font-medium tracking-wide opacity-65">
                  {activeFlowerNote.isOpen ? 'Opened ✿' : 'Resting ♡'}
                </span>
              </div>
              <AnimatePresence mode="wait">
                <motion.p
                  key={activeFlowerNote.note}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.24, ease: 'easeOut' }}
                  className="mt-0.5 text-xs leading-snug opacity-90"
                >
                  {activeFlowerNote.note}
                </motion.p>
              </AnimatePresence>
            </div>
            <button
              type="button"
              onClick={() => setActiveFlowerNote(null)}
              aria-label="Dismiss flower note"
              className="shrink-0 rounded-md px-2 py-1 text-xs opacity-70 transition-opacity hover:opacity-100"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Collapsible Bottom Control Dock (Zero Center Occlusion, No backdrop-filter) */}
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
          {/* Lighting Mood Selector */}
          <div
            role="group"
            aria-label="Studio lighting mood"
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
                  onClick={() => handleMoodChange(id)}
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

          {/* Camera Views */}
          <div
            role="group"
            aria-label="Camera angle"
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
                  onClick={() => handleCameraChange(id)}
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

          {/* Bouquet Actions */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleBreeze}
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
              onClick={handleReplayBloom}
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
    </div>
  );
};
