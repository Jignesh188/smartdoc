'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import './AsciiRipple.css';

interface AsciiRippleProps {
  text: string;
  className?: string;
  radius?: number;
  strength?: number;
}

export function AsciiRipple({
  text,
  className = '',
  radius = 120,
  strength = 10,
}: AsciiRippleProps) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const charsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const rafRef = useRef<number>(0);
  const pointer = useRef({ x: -9999, y: -9999, active: false });
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const update = useCallback(() => {
    const { x, y, active } = pointer.current;
    charsRef.current.forEach((el) => {
      if (!el) return;
      if (!active || reduced) {
        el.style.transform = '';
        el.style.color = '';
        return;
      }
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = cx - x;
      const dy = cy - y;
      const dist = Math.hypot(dx, dy);
      if (dist > radius) {
        el.style.transform = '';
        el.style.color = '';
        return;
      }
      const falloff = Math.pow(1 - dist / radius, 2);
      const wave = Math.sin(dist * 0.08) * falloff * strength;
      const shiftY = -falloff * strength * 0.8 + wave * 0.4;
      const scale = 1 + falloff * 0.08;
      el.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      el.style.color = falloff > 0.35 ? 'var(--accent, #F43E01)' : '';
    });
  }, [radius, strength, reduced]);

  const schedule = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(update);
  }, [update]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const chars = Array.from(text);

  return (
    <span
      ref={containerRef}
      className={`ascii-ripple ${className}`}
      onPointerMove={(e) => {
        pointer.current = { x: e.clientX, y: e.clientY, active: true };
        schedule();
      }}
      onPointerLeave={() => {
        pointer.current.active = false;
        schedule();
      }}
    >
      {chars.map((char, i) => (
        <span
          key={i}
          ref={(el) => {
            charsRef.current[i] = el;
          }}
          className="ascii-ripple__char"
        >
          {char === ' ' ? '\u00A0' : char}
        </span>
      ))}
    </span>
  );
}
