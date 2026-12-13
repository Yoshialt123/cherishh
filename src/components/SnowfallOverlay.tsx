import React from 'react';

interface SnowfallOverlayProps {
  density?: 'festive' | 'gentle';
}

interface FlakeSpec {
  left: string;
  size: number;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
  kind: 'crystal' | 'dot';
}

const FLAKES: FlakeSpec[] = [
  { left: '4%', size: 15, duration: '11s', delay: '-2s', drift: '22px', opacity: 0.72, kind: 'crystal' },
  { left: '9%', size: 7, duration: '9.5s', delay: '-5.5s', drift: '-16px', opacity: 0.55, kind: 'dot' },
  { left: '14%', size: 18, duration: '13.5s', delay: '-8s', drift: '28px', opacity: 0.78, kind: 'crystal' },
  { left: '19%', size: 8, duration: '8.5s', delay: '-1.5s', drift: '-18px', opacity: 0.52, kind: 'dot' },
  { left: '23%', size: 13, duration: '12s', delay: '-6s', drift: '18px', opacity: 0.68, kind: 'crystal' },
  { left: '28%', size: 6, duration: '10s', delay: '-3.2s', drift: '-12px', opacity: 0.5, kind: 'dot' },
  { left: '33%', size: 16, duration: '14s', delay: '-9.4s', drift: '24px', opacity: 0.72, kind: 'crystal' },
  { left: '38%', size: 8, duration: '9s', delay: '-4.1s', drift: '-20px', opacity: 0.56, kind: 'dot' },
  { left: '43%', size: 12, duration: '11.5s', delay: '-7.2s', drift: '16px', opacity: 0.62, kind: 'crystal' },
  { left: '48%', size: 7, duration: '10.5s', delay: '-0.8s', drift: '-14px', opacity: 0.48, kind: 'dot' },
  { left: '53%', size: 17, duration: '13s', delay: '-10.5s', drift: '22px', opacity: 0.74, kind: 'crystal' },
  { left: '58%', size: 6, duration: '8.8s', delay: '-2.7s', drift: '-15px', opacity: 0.5, kind: 'dot' },
  { left: '63%', size: 14, duration: '12.5s', delay: '-5.9s', drift: '20px', opacity: 0.68, kind: 'crystal' },
  { left: '68%', size: 8, duration: '9.8s', delay: '-8.3s', drift: '-18px', opacity: 0.56, kind: 'dot' },
  { left: '73%', size: 19, duration: '14.5s', delay: '-3.6s', drift: '26px', opacity: 0.76, kind: 'crystal' },
  { left: '78%', size: 7, duration: '9.2s', delay: '-6.8s', drift: '-14px', opacity: 0.52, kind: 'dot' },
  { left: '83%', size: 14, duration: '11.8s', delay: '-1.2s', drift: '18px', opacity: 0.7, kind: 'crystal' },
  { left: '88%', size: 9, duration: '10.4s', delay: '-4.9s', drift: '-20px', opacity: 0.58, kind: 'dot' },
  { left: '93%', size: 16, duration: '13.2s', delay: '-7.7s', drift: '22px', opacity: 0.74, kind: 'crystal' },
  { left: '96%', size: 7, duration: '8.6s', delay: '-2.1s', drift: '-16px', opacity: 0.5, kind: 'dot' },
  { left: '12%', size: 11, duration: '15s', delay: '-11s', drift: '-22px', opacity: 0.6, kind: 'crystal' },
  { left: '36%', size: 12, duration: '13.8s', delay: '-4.4s', drift: '-24px', opacity: 0.64, kind: 'crystal' },
  { left: '61%', size: 11, duration: '14.2s', delay: '-9.1s', drift: '-20px', opacity: 0.58, kind: 'crystal' },
  { left: '85%', size: 13, duration: '12.8s', delay: '-6.3s', drift: '-22px', opacity: 0.66, kind: 'crystal' },
];

export const SnowfallOverlay: React.FC<SnowfallOverlayProps> = ({
  density = 'festive',
}) => {
  const activeFlakes =
    density === 'festive' ? FLAKES : FLAKES.filter((_, i) => i % 2 === 0);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] overflow-hidden"
    >
      {activeFlakes.map((flake, idx) => (
        <span
          key={idx}
          className="snowflake-item absolute -top-8 block will-change-transform"
          style={
            {
              left: flake.left,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: density === 'festive' ? flake.opacity : flake.opacity * 0.6,
              animationDuration: flake.duration,
              animationDelay: flake.delay,
              '--snow-drift': flake.drift,
            } as React.CSSProperties
          }
        >
          {flake.kind === 'crystal' ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-full w-full drop-shadow-[0_1px_2px_rgba(45,98,168,0.22)]"
            >
              <path
                d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07M10 4.5l2 2 2-2M10 19.5l2-2 2 2M4.5 10l2 2-2 2M19.5 10l-2 2 2 2"
                stroke="#7daee8"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="12" r="2.2" fill="#ffffff" stroke="#8db9ec" strokeWidth="1" />
            </svg>
          ) : (
            <span className="block h-full w-full rounded-full bg-white/95 shadow-[0_0_6px_rgba(122,172,235,0.45)] ring-1 ring-[#bdd8f8]/70" />
          )}
        </span>
      ))}
    </div>
  );
};
