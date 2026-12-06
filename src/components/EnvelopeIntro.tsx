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
      aria-label="Gift envelope"
      className={`relative z-10 flex min-h-screen w-full flex-col items-center justify-center px-6 py-12 text-center transition-all duration-700 ${
        isOpening ? 'pointer-events-none scale-95 opacity-90' : 'opacity-100'
      }`}
    >
      <h1 className="font-display text-balance mb-3 text-4xl font-normal tracking-tight text-[#254d85] sm:text-5xl md:text-[54px] md:leading-[1.12]">
        A little gift
        <br />
        for you ♡
      </h1>
      <p className="mb-9 text-sm tracking-wide text-[#5e718d]">
        I hope you appreciate this
      </p>

      <div
        role="button"
        tabIndex={0}
        aria-label="Open gift envelope for Cherish"
        onClick={onOpen}
        onKeyDown={handleKeyDown}
        className={`envelope-scene envelope-card group relative mx-auto h-[210px] w-[min(320px,82vw)] cursor-pointer select-none transition-transform duration-300 hover:-translate-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b73c9] ${
          isOpening ? 'is-open' : ''
        }`}
        style={{
          filter: 'drop-shadow(0 18px 28px rgba(45, 98, 168, 0.16))',
        }}
      >
        {/* Envelope back */}
        <div className="absolute inset-0 rounded-lg bg-[#d5e5fb] border border-[#b9d2f5]" />

        {/* Inner letter */}
        <div className="envelope-letter absolute bottom-[6%] left-[8%] z-20 flex h-[80%] w-[84%] flex-col items-center justify-start rounded-md border border-[#e6edf8] bg-[#fffefe] px-4 pt-6 shadow-sm">
          <span className="font-display text-xl italic text-[#2f64ad]">
            For Cherish ♡
          </span>
          <span className="mt-1.5 text-[11px] tracking-wide text-[#7285a1]">
            A blue bouquet, just for you
          </span>
        </div>

        {/* Envelope pocket front */}
        <div
          className="absolute inset-0 z-30 rounded-lg bg-[#eaf2fe] border border-[#cde0fa]"
          style={{
            clipPath: 'polygon(0 0, 50% 57%, 100% 0, 100% 100%, 0 100%)',
          }}
        />

        {/* Envelope flap */}
        <div
          className="envelope-flap absolute inset-0 z-40 rounded-t-lg bg-[#c5dbf8]"
          style={{
            clipPath: 'polygon(0 0, 100% 0, 50% 60%)',
          }}
        />

        {/* Wax seal */}
        <div
          className={`absolute left-1/2 top-[48%] z-50 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#3b73c9] text-lg text-white shadow-md transition-opacity duration-300 ${
            isOpening ? 'opacity-0' : 'opacity-100'
          }`}
        >
          ♡
        </div>
      </div>

      <p className="mt-7 text-xs font-medium tracking-[0.2em] text-[#5e718d]">
        TAP TO OPEN ♡
      </p>
    </section>
  );
};
