import { useEffect, useRef, useState } from 'react';

/** Short human verdict next to the number, so the score is never color alone. */
function verdict(score: number): { text: string; color: string; track: string } {
  if (score >= 80) return { text: 'Protected', color: '#0E9F6E', track: '#D7F2E6' };
  if (score >= 50) return { text: 'Check before sending', color: '#D98A0B', track: '#FBEBD7' };
  return { text: 'At risk', color: '#C2412D', track: '#F6DCD4' };
}

/**
 * Privacy score ring (0-100): spring-animated arc plus a counting number and a word verdict.
 * Under prefers-reduced-motion the value snaps instantly with no animation.
 */
export function ScoreRing({
  score,
  size = 96,
  label = 'Privacy score',
}: {
  score: number;
  size?: number;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const [shown, setShown] = useState(clamped);
  const shownRef = useRef(clamped);
  const v = verdict(clamped);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shownRef.current = clamped;
      setShown(clamped);
      return;
    }
    // Critically damped spring towards the target (~ stiffness 300, damping 28 feel).
    let raf = 0;
    let velocity = 0;
    let current = shownRef.current;
    const stiffness = 170;
    const damping = 26;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const force = (clamped - current) * stiffness - velocity * damping;
      velocity += force * dt;
      current += velocity * dt;
      if (Math.abs(clamped - current) < 0.05 && Math.abs(velocity) < 0.05) {
        current = clamped;
        velocity = 0;
      }
      shownRef.current = current;
      setShown(Math.round(current));
      if (current !== clamped || velocity !== 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [clamped]);

  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = shown / 100;

  return (
    <div className="inline-flex flex-col items-center gap-1" role="img" aria-label={`${label}: ${clamped} out of 100. ${v.text}.`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={v.track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={v.color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text
          x="50%"
          y="50%"
          dy="0.35em"
          textAnchor="middle"
          fill="#16181D"
          fontSize={size * 0.24}
          fontWeight={600}
          fontFamily="'JetBrains Mono', ui-monospace, monospace"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {shown}
        </text>
      </svg>
      <span className="font-mono text-xs font-medium tabular-nums text-inkwell-soft">{v.text}</span>
    </div>
  );
}
