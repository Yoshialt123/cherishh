import React from 'react';

interface EnvelopeIntroProps {
  isOpening: boolean;
  onOpen: () => void;
}

export const EnvelopeIntro: React.FC<EnvelopeIntroProps> = ({
  isOpening,
  onOpen,
}) => {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen();
    }
  };

  return (
    <section
      aria-label="Christmas gift envelope"
      className={`relative z-10 flex min-h-screen w-full flex-col items-center justify-center px-6 py-12 text-center transition-all duration-700 ${
        isOpening ? 'pointer-events-none scale-95 opacity-90' : 'opacity-100'
      }`}
    >
      {/* Subtle evergreen pine & holly ornament */}
      <div aria-hidden="true" className="mb-3 flex items-center justify-center gap-3">
        <svg viewBox="0 0 120 34" className="h-8 w-28" fill="none">
          <path
            d="M12 20c14-9 29-12 48-12s34 3 48 12"
            stroke="#3d6e57"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            d="M24 14l-6-7m12 5l-4-8m14 6l-1-8m48 8l6-7m-12 5l4-8m-14 6l1-8"
            stroke="#4c8369"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.75"
          />
          <path
            d="M60 4l2.2 4.8 5.2.6-3.9 3.6 1 5.2-4.5-2.6-4.5 2.6 1-5.2-3.9-3.6 5.2-.6L60 4z"
            fill="#d9ad54"
            opacity="0.92"
          />
          <circle cx="43" cy="11" r="2.6" fill="#c2414f" />
          <circle cx="77" cy="11" r="2.6" fill="#c2414f" />
          <circle cx="60" cy="24" r="1.8" fill="#7aaae8" opacity="0.8" />
        </svg>
      </div>

      <h1 className="font-display text-balance mb-3 text-4xl font-normal tracking-tight text-[#23487d] sm:text-5xl md:text-[54px] md:leading-[1.12]">
        A Christmas gift
        <br />
        for you ❄
      </h1>
      <p className="mb-9 text-sm tracking-wide text-[#576d8c]">
        Wrapped in winter snow, made just for you ♡
      </p>

      <div
        role="button"
        tabIndex={0}
        aria-label="Open Christmas gift envelope for Cherish"
        onClick={onOpen}
        onKeyDown={handleKeyDown}
        className={`envelope-scene envelope-card group relative mx-auto h-[214px] w-[min(328px,84vw)] cursor-pointer select-none transition-transform duration-300 hover:-translate-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b73c9] ${
          isOpening ? 'is-open' : ''
        }`}
        style={{
          filter: 'drop-shadow(0 20px 30px rgba(36, 77, 133, 0.18))',
        }}
      >
        {/* Envelope back */}
        <div className="absolute inset-0 rounded-lg border border-[#b4cff2] bg-[#d4e5fb]" />

        {/* Inner Christmas card */}
        <div className="envelope-letter absolute bottom-[6%] left-[8%] z-20 flex h-[82%] w-[84%] flex-col items-center justify-start rounded-md border border-[#e3ecf9] bg-[#fffefe] px-4 pt-5 shadow-sm">
          <span className="text-[11px] font-medium tracking-[0.18em] text-[#b93c4d]">
            ❄ MERRY CHRISTMAS ❄
          </span>
          <span className="font-display mt-1 text-xl italic text-[#2b5ea6]">
            For Cherish ♡
          </span>
          <span className="mt-1 text-[11px] tracking-wide text-[#6b7f9c]">
            A winter blue bouquet, just for you
          </span>
        </div>

        {/* Envelope pocket front */}
        <div
          className="absolute inset-0 z-30 rounded-lg border border-[#cde0fa] bg-gradient-to-b from-[#eef5ff] to-[#e4effe]"
          style={{
            clipPath: 'polygon(0 0, 50% 57%, 100% 0, 100% 100%, 0 100%)',
          }}
        >
          {/* Subtle winter-crimson & champagne-gold gift ribbon along bottom */}
          <div className="absolute inset-x-0 bottom-5 h-3.5 bg-[#be3f4f]/90 shadow-xs" />
          <div className="absolute inset-x-0 bottom-[26px] h-[1.5px] bg-[#e2c27a]/85" />
          <div className="absolute inset-x-0 bottom-[20px] h-[1.5px] bg-[#e2c27a]/85" />
        </div>

        {/* Envelope flap */}
        <div
          className="envelope-flap absolute inset-0 z-40 rounded-t-lg bg-gradient-to-b from-[#c2daf8] to-[#cfe3fc]"
          style={{
            clipPath: 'polygon(0 0, 100% 0, 50% 60%)',
          }}
        />

        {/* Holly sprig beside seal */}
        <svg
          aria-hidden="true"
          viewBox="0 0 64 40"
          className={`pointer-events-none absolute left-1/2 top-[48%] z-40 h-9 w-14 translate-x-2 -translate-y-7 transition-opacity duration-300 ${
            isOpening ? 'opacity-0' : 'opacity-100'
          }`}
          fill="none"
        >
          <path
            d="M8 28c6-11 16-16 26-14-4 9-13 15-26 14z"
            fill="#3e7558"
            stroke="#2c5942"
            strokeWidth="1"
          />
          <path
            d="M16 26c11-6 21-4 29 3-8 6-19 5-29-3z"
            fill="#4b8967"
            stroke="#2c5942"
            strokeWidth="1"
          />
          <circle cx="13" cy="24" r="3.4" fill="#c43848" />
          <circle cx="19" cy="27" r="3.1" fill="#d94959" />
          <circle cx="17" cy="21" r="2.9" fill="#a82c3b" />
        </svg>

        {/* Festive cranberry wax seal with snowflake crest */}
        <div
          className={`absolute left-1/2 top-[48%] z-50 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-[#e3c278] bg-gradient-to-br from-[#cf4656] to-[#9e2736] text-lg text-[#fff8ee] shadow-[0_6px_14px_rgba(148,34,48,0.35)] transition-opacity duration-300 ${
            isOpening ? 'opacity-0' : 'opacity-100'
          }`}
        >
          ❄
        </div>
      </div>

      <p className="mt-7 text-xs font-medium tracking-[0.2em] text-[#556d8e]">
        TAP TO UNWRAP ❄
      </p>
    </section>
  );
};
