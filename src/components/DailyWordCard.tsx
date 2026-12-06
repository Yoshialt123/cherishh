import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Copy, RefreshCw, Sun, X } from 'lucide-react';
import { DailyWordEntry } from '../services/dailyWord';
import { DailyNoteRow, formatCalendarDate } from '../services/gardenApi';

interface DailyWordCardProps {
  entry: DailyWordEntry | null;
  recentNotes: DailyNoteRow[];
  loadingNotes?: boolean;
  onOpenDailyBoard: () => void;
  onRefreshDailyNotes: () => void;
  onReturnToEnvelope: () => void;
  onNotify: (message: string) => void;
}

const MINI_TINTS = [
  { bg: '#eef5ff', border: '#d2e2f8' },
  { bg: '#fdf2f6', border: '#f0d8e4' },
  { bg: '#fff9e4', border: '#eee0be' },
  { bg: '#f2f0ff', border: '#ddd7f5' },
  { bg: '#edf8f1', border: '#cfe8d8' },
  { bg: '#fff3ea', border: '#f2dac8' },
];

export const DailyWordCard: React.FC<DailyWordCardProps> = ({
  entry,
  recentNotes,
  loadingNotes = false,
  onOpenDailyBoard,
  onRefreshDailyNotes,
  onReturnToEnvelope,
  onNotify,
}) => {
  const [selectedNote, setSelectedNote] = useState<DailyNoteRow | null>(null);

  useEffect(() => {
    if (!selectedNote) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedNote(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedNote]);

  const handleCopy = async (note: DailyNoteRow) => {
    const text = `${note.title || 'Daily Note'}\n\n${note.content || ''}`;
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Copied daily note to clipboard ♡');
    } catch {
      onNotify('Could not copy automatically.');
    }
  };

  return (
    <section
      aria-label="Daily Words"
      className="mx-auto w-full max-w-4xl px-4 pb-14 pt-6 text-center"
    >
      <p className="mb-7 text-xs tracking-wide text-[#5f728f]">
        ✧ I can&apos;t give you a bouquet right now, but I hope you like this ♡
      </p>

      {/* Featured Latest Daily Word */}
      {entry ? (
        <article
          aria-live="polite"
          className="relative mx-auto mb-10 max-w-[540px] rounded-2xl border border-[#dce6f5] bg-[#fffefe] px-7 pb-6 pt-8 text-center shadow-[0_10px_28px_rgba(37,77,133,0.08)]"
        >
          <span
            aria-hidden="true"
            className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#fffefe] px-3 text-base text-[#3b73c9]"
          >
            ♡
          </span>

          <p className="mb-2 text-[11px] font-semibold tracking-[0.18em] text-[#5c84bc]">
            Daily Word
          </p>

          <h3 className="font-display mb-2.5 text-2xl font-normal leading-snug text-[#254d85]">
            {entry.title}
          </h3>

          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#4b5c75] [overflow-wrap:anywhere]">
            {entry.content}
          </p>

          {entry.formattedDate && (
            <time className="mt-4 block text-xs text-[#7386a2] tabular-nums">
              {entry.formattedDate}
            </time>
          )}
        </article>
      ) : (
        <div className="mx-auto mb-10 max-w-[540px] rounded-2xl border border-dashed border-[#cfdcf2] bg-white/85 px-6 py-7 text-center">
          <div className="mx-auto mb-2 grid h-9 w-9 place-items-center rounded-xl bg-[#eef4ff] text-[#3b73c9]">
            <Sun className="h-4 w-4" />
          </div>
          <p className="font-display text-xl text-[#254d85]">
            {loadingNotes ? 'Checking today’s daily note…' : 'Daily Notes ♡'}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-[#627591]">
            {loadingNotes
              ? 'Loading words from the garden.'
              : 'No published daily notes are visible to guests yet. Make sure Supabase public read access is enabled on daily_notes.'}
          </p>
          <button
            type="button"
            onClick={onRefreshDailyNotes}
            disabled={loadingNotes}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#d6e3f5] bg-white px-4 py-1.5 text-xs font-medium text-[#2f64ad] hover:bg-[#f4f8ff] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingNotes ? 'animate-spin' : ''}`}
            />
            Refresh daily notes
          </button>
        </div>
      )}

      {/* Daily Notes Collection Preview on index.html */}
      {recentNotes.length > 0 && (
        <div className="mb-10 text-left">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#5c84bc]">
                From the Corkboard
              </p>
              <h3 className="font-display text-2xl font-normal text-[#254d85]">
                Daily Notes ({recentNotes.length})
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRefreshDailyNotes}
                disabled={loadingNotes}
                aria-label="Refresh daily notes"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d6e3f5] bg-white px-3.5 py-1.5 text-xs font-medium text-[#2f64ad] hover:bg-[#f4f8ff] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingNotes ? 'animate-spin' : ''}`}
                />
                Refresh
              </button>

              <button
                type="button"
                onClick={onOpenDailyBoard}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#2f64ad] px-4 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#245294]"
              >
                Open Corkboard
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recentNotes.map((note, idx) => {
              const tint = MINI_TINTS[idx % MINI_TINTS.length];
              const displayDate = note.note_date || note.created_at;

              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setSelectedNote(note)}
                  style={{
                    backgroundColor: tint.bg,
                    borderColor: tint.border,
                  }}
                  className="group flex flex-col justify-between rounded-xl border p-4 text-left shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-md focus-visible:outline-2 focus-visible:outline-[#3b73c9]"
                >
                  <div>
                    <h4 className="font-hand text-lg font-bold leading-snug text-[#2b4978] group-hover:text-[#1f3b66]">
                      {note.title || 'A little daily word ♡'}
                    </h4>
                    <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-[#4f6280] [overflow-wrap:anywhere]">
                      {note.content || ''}
                    </p>
                  </div>

                  <time className="mt-3 block text-[11px] font-medium text-[#6c809e] tabular-nums">
                    {formatCalendarDate(displayDate)}
                  </time>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onReturnToEnvelope}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#d4e1f5] bg-white px-5 py-2.5 text-xs font-medium text-[#2f64ad] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#f4f8ff] focus-visible:outline-2 focus-visible:outline-[#3b73c9]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to the envelope
        </button>

        <button
          type="button"
          onClick={onOpenDailyBoard}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#c6d9f5] bg-[#eef5ff] px-5 py-2.5 text-xs font-medium text-[#254d85] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#e3efff] focus-visible:outline-2 focus-visible:outline-[#3b73c9]"
        >
          <Sun className="h-3.5 w-3.5" />
          View all Daily Words
        </button>
      </div>

      <footer className="mt-6 text-xs tracking-wide text-[#6d809c]">
        Happy Valentine&apos;s Day Myloveydovey♡
      </footer>

      {/* Quick Reader Modal for Daily Notes clicked on index.html */}
      <AnimatePresence>
        {selectedNote && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedNote(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#142033]/55 p-4 text-left"
          >
            <motion.article
              initial={{ opacity: 0, y: 28, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[82vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#d5e3f8] bg-[#fffefe] px-7 pb-7 pt-10 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setSelectedNote(null)}
                aria-label="Close daily note"
                className="absolute right-3.5 top-3.5 grid h-8 w-8 place-items-center rounded-full bg-[#eff4fc] text-[#35598a] hover:bg-[#e2ecfb]"
              >
                <X className="h-4 w-4" />
              </button>

              <p className="mb-1.5 text-[11px] font-semibold tracking-[0.18em] text-[#5c84bc]">
                Daily Word
              </p>

              <h3 className="font-hand mb-3 text-2xl font-bold leading-snug text-[#254d85]">
                {selectedNote.title || 'A little daily word ♡'}
              </h3>

              <p className="font-hand whitespace-pre-wrap text-base leading-relaxed text-[#455a78] [overflow-wrap:anywhere]">
                {selectedNote.content || ''}
              </p>

              <div className="mt-6 flex items-center justify-between border-t border-dashed border-[#c7d7ee] pt-4">
                <time className="text-xs text-[#647896] tabular-nums">
                  {formatCalendarDate(
                    selectedNote.note_date || selectedNote.created_at
                  )}
                </time>
                <button
                  type="button"
                  onClick={() => handleCopy(selectedNote)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#eef4fc] px-3 py-1.5 text-xs font-medium text-[#2f64ad] hover:bg-[#dfebfb]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </div>
            </motion.article>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
