'use client';

import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import './BlurHighlight.css';

interface BlurHighlightProps {
  children: ReactNode;
  className?: string;
  inline?: boolean;
  delay?: number;
}

export function BlurHighlight({
  children,
  className = '',
  inline = false,
  delay = 0,
}: BlurHighlightProps) {
  const reduce = useReducedMotion();

  if (inline) {
    return (
      <span className={`blur-hl__phrase ${className}`}>
        <span className="blur-hl__text">{children}</span>
      </span>
    );
  }

  return (
    <motion.div
      className={`blur-hl ${className}`}
      initial={reduce ? false : { opacity: 0, y: 8, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: reduce ? 0 : 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
