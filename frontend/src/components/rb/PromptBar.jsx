'use client';

import { isValidElement, useCallback, useId, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowDown01Icon,
  Attachment01Icon,
  Cancel01Icon,
  File02Icon,
  PlusSignIcon,
  Tick02Icon
} from '@hugeicons/core-free-icons';
import './PromptBar.css';
import Dictation from './Dictation';

const ARROW_UP = [12, 4, 19, 11, 12.35, 4.35, 12.35, 20, 11.65, 20, 11.65, 4.35, 5, 11];
const SQUARE = [12, 6, 18, 6, 18, 12, 18, 18, 6, 18, 6, 12, 6, 6];
const EASE_IN_OUT = [0.77, 0, 0.175, 1];
const LINE = 22;
const LIGHT_DURATION = 340;

const DEFAULT_SOURCES = [
  {
    key: 'files',
    name: 'Upload PDF',
    description: 'Attach from this device',
    icon: Attachment01Icon,
    attach: true
  }
];
const DEFAULT_COMMANDS = [
  { key: 'summarize', name: '/summarize', description: 'Summarize the key points' },
  { key: 'findings', name: '/findings', description: 'Extract key findings with citations' },
  { key: 'tables', name: '/tables', description: 'Explain tables and numbers' },
  { key: 'figures', name: '/figures', description: 'Describe charts and figures' },
  { key: 'compare', name: '/compare', description: 'Compare sections side by side' }
];
const DEFAULT_MODELS = [];
const DEFAULT_EFFORTS = ['Quick', 'Balanced', 'Deep'];

const mix = (a, b, t) => a + (b - a) * t;
const pathAt = (a, b, t) => {
  let d = '';
  for (let i = 0; i < a.length; i += 2) {
    d += `${i ? 'L' : 'M'}${mix(a[i], b[i], t).toFixed(2)} ${mix(a[i + 1], b[i + 1], t).toFixed(2)}`;
  }
  return `${d}Z`;
};

const parseToken = draft => {
  const m = /(^|\s)([@/])([\w-]*)$/.exec(draft);
  if (!m) return null;
  return { kind: m[2] === '@' ? 'at' : 'slash', query: m[3].toLowerCase(), start: m.index + m[1].length };
};

const renderIcon = (icon, size) =>
  isValidElement(icon) ? icon : <HugeiconsIcon icon={icon} size={size} strokeWidth={1.8} />;

const VERTEX = `#version 300 es
out vec2 uv;
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
uniform float time;
uniform float power;
uniform vec3 accent;
out vec4 fragColor;

float grain(vec2 p) {
  return fract(52.982 * fract(dot(p, vec2(0.06711,0.00584))));
}

void main(){
  float t = time * 0.75;
  float x = uv.x;
  float y = uv.y;
  float edge = pow(abs(x * 2.0 - 1.0), 3.0);
  float z = y / (0.27 + edge * 0.5 + power * 0.10);
  float flute = fract(uv.x * 64.0 + y * (2.9 * x - 1.45)) - 0.5;
  float lens = flute / sqrt(0.35 - flute * flute);
  float a = x * 7.0 + 1.25 * sin(x * 3.2 + t) + 0.15 * lens;
  float v = z * 2.3 - a - 0.95 * sin(1.7 * a - t - z) + sin(t) * 2.2;
  float f = 0.5 + 0.5 * cos(v * 2.0);
  float shine = pow(f, 7.0) * (0.4 + 0.3 * cos(a + 1.6 * t));
  float light = 0.23 + f * 0.72 + shine + 0.085 * lens;
  light *= exp(-z * 1.72) * (1.4 + power * 0.84);
  float bloom = smoothstep(0.64, 2.1, light);
  vec3 c = mix(accent * vec3(0.78,0.28,0.12), accent, smoothstep(0.0,0.6,light));
  c = mix(c, vec3(1.0,0.88,0.82), bloom);
  float alpha = (1.0 - exp(-light * 0.9)) * (1.0 - smoothstep(0.18, 0.79, y));
  alpha *= 1.0 - 0.65 * smoothstep(0.055, 0.25, y);
  alpha += (grain(gl_FragCoord.xy)-0.5) * 0.08 * smoothstep(0.0,0.18,alpha);
  fragColor = vec4(c, clamp(alpha * 0.45,0.0,0.45));
}`;

function SendGlyph({ busy, morphDuration, squash, tilt }) {
  const reduce = useReducedMotion();
  const svgRef = useRef(null);
  const pathRef = useRef(null);
  const dir = useRef(busy ? 1 : -1);
  const t = useMotionValue(busy ? 1 : 0);

  useEffect(() => {
    const target = busy ? 1 : 0;
    dir.current = busy ? 1 : -1;
    if (t.get() === target) return undefined;
    const controls = animate(
      t,
      target,
      reduce ? { duration: 0 } : { duration: morphDuration / 1000, ease: EASE_IN_OUT }
    );
    return () => controls.stop();
  }, [busy, morphDuration, reduce, t]);

  useMotionValueEvent(t, 'change', v => {
    pathRef.current?.setAttribute('d', pathAt(ARROW_UP, SQUARE, v));
    const goo = reduce ? 0 : Math.sin(v * Math.PI);
    const sx = 1 - squash * goo;
    if (svgRef.current) {
      svgRef.current.style.transform = goo ? `rotate(${dir.current * tilt * goo}deg) scale(${sx}, ${1 / sx})` : '';
    }
  });

  return (
    <svg
      ref={svgRef}
      className="prompt-bar__glyph"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path ref={pathRef} d={pathAt(ARROW_UP, SQUARE, t.get())} />
    </svg>
  );
}

export default function PromptBar({
  placeholder = 'Ask anything about your documents…',
  sources = DEFAULT_SOURCES,
  commands = DEFAULT_COMMANDS,
  models = DEFAULT_MODELS,
  defaultModel = '',
  efforts = DEFAULT_EFFORTS,
  defaultEffort = 'Balanced',
  effort,
  onEffortChange,
  value,
  onValueChange,
  voiceContext,
  busy = false,
  disabled = false,
  onSend,
  onStop,
  onAttach,
  inputRef: externalInputRef,
  background = '#FAFAF8',
  color = '#302B28',
  menuBackground = '#FAFAF8',
  sparkColor = '#F43E01',
  sparkBoost = 1,
  width = 760,
  radius = 20,
  maxRows = 6,
  morphDuration = 240,
  squash = 0.12,
  tilt = 8,
  pressScale = 0.95,
  extraLeft,
  className = ''
}) {
  const reduce = useReducedMotion();
  const rootRef = useRef(null);
  const internalInputRef = useRef(null);
  const inputRef = externalInputRef ?? internalInputRef;
  const glowRef = useRef(null);
  const lightRef = useRef(null);
  const charge = useRef(0);
  const rowRefs = useRef([]);
  const lastOpen = useRef(null);
  const latest = useRef({});
  latest.current = { onSend, onStop, onAttach, onEffortChange, onValueChange };

  const [internalDraft, setInternalDraft] = useState('');
  const draft = value !== undefined ? value : internalDraft;
  const setDraft = (next, sourceId) => {
    const resolved = typeof next === 'function' ? next(draft) : next;
    if (value === undefined) setInternalDraft(resolved);
    latest.current.onValueChange?.(resolved, sourceId);
  };

  const [attachments, setAttachments] = useState([]);
  const [modelKey, setModelKey] = useState(defaultModel);
  const [plusOpen, setPlusOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [effortOpen, setEffortOpen] = useState(false);
  const [selection, setEffortIndex] = useState(() => {
    const i = efforts.indexOf(effort ?? defaultEffort);
    return i >= 0 ? i : Math.max(0, Math.floor((efforts.length - 1) / 2));
  });
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (effort !== undefined) {
      const i = efforts.indexOf(effort);
      if (i >= 0) setEffortIndex(i);
    }
  }, [effort, efforts]);

  const model = models.find(m => m.key === modelKey) ?? models[0];
  const menuId = useId();
  const token = dismissed || modelOpen || effortOpen ? null : parseToken(draft);
  const open = plusOpen
    ? 'at'
    : (token?.kind ?? (modelOpen ? 'model' : effortOpen && efforts.length ? 'effort' : null));
  const query = plusOpen ? '' : (token?.query ?? '');
  const list = useMemo(() => {
    if (open === 'at') return sources.filter(s => s.name.toLowerCase().includes(query));
    if (open === 'slash') return commands.filter(c => c.name.replace(/^\//, '').toLowerCase().startsWith(query));
    if (open === 'model') return models;
    return [];
  }, [open, query, sources, commands, models]);
  const cursor = Math.min(active, Math.max(0, list.length - 1));
  const canSend = !disabled && (draft.trim().length > 0 || attachments.length > 0);
  const armed = busy || canSend;
  const effortIndex = Math.min(selection, Math.max(0, efforts.length - 1));
  const level = efforts[effortIndex] ?? '';
  const fraction = effortIndex / Math.max(1, efforts.length - 1);
  const maxed = efforts.length > 1 && effortIndex === efforts.length - 1;

  const [illuminated, setIlluminated] = useState(maxed);
  useEffect(() => {
    if (illuminated === maxed) return;
    if (maxed || reduce) {
      setIlluminated(maxed);
      return;
    }
    const timer = setTimeout(() => setIlluminated(false), LIGHT_DURATION);
    return () => clearTimeout(timer);
  }, [illuminated, maxed, reduce]);

  const focusInput = () => inputRef.current?.focus({ preventScroll: true });
  const closeMenus = useCallback(() => {
    setPlusOpen(false);
    setModelOpen(false);
    setEffortOpen(false);
  }, []);

  useLayoutEffect(() => {
    if (open === 'effort') {
      rootRef.current?.querySelector('[role="slider"]')?.focus({ preventScroll: true });
      return;
    }
    const glow = glowRef.current;
    if (!glow || !open) return;
    const row = rowRefs.current[cursor];
    if (!row) {
      glow.style.opacity = '0';
      return;
    }
    const fresh = lastOpen.current !== open;
    lastOpen.current = open;
    if (fresh) glow.style.transition = 'none';
    const menu = row.parentElement;
    if (menu) {
      if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop;
      if (row.offsetTop + row.offsetHeight > menu.scrollTop + menu.clientHeight)
        menu.scrollTop = row.offsetTop + row.offsetHeight - menu.clientHeight;
    }
    glow.style.top = `${row.offsetTop}px`;
    glow.style.height = `${row.offsetHeight}px`;
    glow.style.opacity = '1';
    if (fresh) {
      void glow.offsetHeight;
      glow.style.transition = '';
    }
  }, [open, cursor, list]);
  useEffect(() => {
    if (!open) lastOpen.current = null;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = e => {
      if (!rootRef.current?.contains(e.target)) {
        closeMenus();
        setDismissed(true);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, closeMenus]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = '0px';
    const max = LINE * maxRows;
    el.style.height = `${Math.max(44, Math.min(el.scrollHeight, max))}px`;
    el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden';
    if (el.closest('.prompt-bar__field')?.querySelector('.voice-controls[data-listening]')) {
      el.scrollTop = el.scrollHeight;
    }
  }, [draft, maxRows, inputRef]);

  useEffect(() => {
    const canvas = lightRef.current;
    if (!canvas || !illuminated) return;
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, antialias: false, depth: false });
    if (!gl) return;
    const still = reduce || sparkBoost <= 0;
    let frame = 0;
    let last = 0;
    let t = 0;
    let energy = 0;
    let visible = false;
    let program = null;
    let time = null;
    let power = null;
    charge.current = still ? 0 : 1;

    const draw = now => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      charge.current *= Math.exp(-3.2 * dt);
      energy += (charge.current - energy) * (1 - Math.exp(-12 * dt));
      t += dt * (0.52 + energy * 0.82);
      gl.uniform1f(time, t);
      gl.uniform1f(power, energy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still) frame = requestAnimationFrame(draw);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && document.visibilityState === 'visible' && program) draw(performance.now());
    };
    const init = () => {
      const next = gl.createProgram();
      if (!next) return;
      const attach = (type, source) => {
        const shader = gl.createShader(type);
        if (!shader) return;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(next, shader);
        gl.deleteShader(shader);
      };
      attach(gl.VERTEX_SHADER, VERTEX);
      attach(gl.FRAGMENT_SHADER, FRAGMENT);
      gl.linkProgram(next);
      if (!gl.getProgramParameter(next, gl.LINK_STATUS)) {
        gl.deleteProgram(next);
        return;
      }
      program = next;
      gl.useProgram(program);
      time = gl.getUniformLocation(program, 'time');
      power = gl.getUniformLocation(program, 'power');
      const rgb = getComputedStyle(canvas).color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      const [r, g, b] = rgb ? rgb.slice(1).map(Number) : [244, 62, 1];
      gl.uniform3f(gl.getUniformLocation(program, 'accent'), r / 255, g / 255, b / 255);
      sync();
    };
    const lost = event => {
      event.preventDefault();
      cancelAnimationFrame(frame);
      program = null;
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const onVisibility = () => sync();
    observer.observe(canvas);
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', init);
    init();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', init);
      cancelAnimationFrame(frame);
      gl.useProgram(null);
      if (program) gl.deleteProgram(program);
    };
  }, [illuminated, reduce, sparkBoost, sparkColor]);

  const setEffort = i => {
    const next = Math.max(0, Math.min(efforts.length - 1, i));
    if (next === effortIndex) return;
    setEffortIndex(next);
    latest.current.onEffortChange?.(efforts[next]);
  };
  const effortFromPointer = e => {
    const rect = e.currentTarget.getBoundingClientRect();
    const k = (e.clientX - rect.left - 14) / Math.max(1, rect.width - 28);
    const position = efforts.length > 1 ? Math.min(1, Math.max(0, k)) : 0;
    e.currentTarget.style.setProperty('--pb-drag', String(position));
    setEffort(Math.round(position * (efforts.length - 1)));
  };
  const onEffortKey = e => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (step) {
      e.preventDefault();
      setEffort(effortIndex + step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setEffort(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setEffort(efforts.length - 1);
    } else if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setDismissed(true);
      setEffortOpen(false);
      focusInput();
    }
  };

  const pick = row => {
    if (open === 'model') {
      setModelKey(row.key);
      setModelOpen(false);
      focusInput();
      return;
    }
    const head = token ? draft.slice(0, token.start) : draft;
    if (row.attach) {
      setDraft(head);
      Promise.resolve(latest.current.onAttach?.()).then(files => {
        if (!files) return;
        setAttachments(a => [...a, ...(Array.isArray(files) ? files : [files])]);
      });
    } else if (open === 'at') {
      setDraft(`${head}In ${row.name}, `, row.key);
    } else {
      const expansion = row.prompt ?? `${row.name} `;
      setDraft(`${head}${expansion}`);
    }
    setPlusOpen(false);
    setDismissed(true);
    focusInput();
  };

  const send = () => {
    if (!canSend || busy) return;
    latest.current.onSend?.(draft.trim(), { attachments, model, effort: level });
    if (value === undefined) setInternalDraft('');
    setAttachments([]);
    setDismissed(false);
    closeMenus();
    focusInput();
  };

  const onKeyDown = e => {
    if (e.nativeEvent.isComposing) return;
    if (open && list.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((cursor + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length);
        return;
      }
      if ((e.key === 'Enter' && !e.shiftKey) || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        pick(list[cursor]);
        return;
      }
    }
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setDismissed(true);
        closeMenus();
      }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const down = e => {
    if (e.button !== 0 || !armed) return;
    setPressed(true);
  };
  const up = () => setPressed(false);

  return (
    <div
      ref={rootRef}
      onBlur={e => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
          closeMenus();
          setDismissed(true);
        }
      }}
      className={`prompt-bar${className ? ` ${className}` : ''}`}
      data-busy={busy ? '' : undefined}
      style={{
        '--pb-bg': background,
        '--pb-ink': color,
        '--pb-menu': menuBackground,
        '--pb-w': `${width}px`,
        '--pb-radius': `${radius}px`,
        '--pb-spark': sparkColor,
        '--pb-accent': maxed ? sparkColor : color,
        '--pb-fade': `${LIGHT_DURATION}ms cubic-bezier(0.32, 0, 0.18, 1)`,
        '--pb-fill':
          'linear-gradient(110deg, #C23101, #F43E01 45%, #ff8152 65%, #F43E01 80%, #C23101)',
        '--pb-press': pressScale
      }}
    >
      {open ? (
        <div
          className="prompt-bar__menu"
          key={open}
          id={menuId}
          role={open === 'effort' ? 'dialog' : list.length ? 'listbox' : 'status'}
          aria-label={
            open === 'at' ? 'Sources' : open === 'slash' ? 'Commands' : open === 'model' ? 'Models' : 'Evidence depth'
          }
          data-kind={open}
        >
          {open === 'effort' ? (
            <>
              <div className="prompt-bar__level">
                <span key={level}>{level} evidence</span>
              </div>
              <div
                className="prompt-bar__effort-track"
                role="slider"
                tabIndex={0}
                aria-label="Evidence depth"
                aria-valuemin={0}
                aria-valuemax={efforts.length - 1}
                aria-valuenow={effortIndex}
                aria-valuetext={level}
                style={{ '--pb-position': `var(--pb-drag, ${fraction})` }}
                onPointerDown={e => {
                  if (e.button !== 0 || !e.isPrimary) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.currentTarget.focus({ preventScroll: true });
                  effortFromPointer(e);
                }}
                onPointerMove={e => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) effortFromPointer(e);
                }}
                onLostPointerCapture={e => e.currentTarget.style.removeProperty('--pb-drag')}
                onKeyDown={onEffortKey}
              >
                <span className="prompt-bar__rail">
                  <span className="prompt-bar__fill">
                    <span className="prompt-bar__tint" data-max={maxed ? '' : undefined} />
                  </span>
                  {efforts.map((label, i) => (
                    <span
                      key={label}
                      className="prompt-bar__tick"
                      data-on={i <= effortIndex ? '' : undefined}
                      style={{ left: (100 * i) / Math.max(1, efforts.length - 1) + '%' }}
                    />
                  ))}
                  <span className="prompt-bar__thumb" />
                </span>
              </div>
            </>
          ) : (
            <>
              <span ref={glowRef} className="prompt-bar__glow" aria-hidden="true" />
              {list.map((row, i) => (
                <button
                  key={row.key}
                  ref={el => {
                    rowRefs.current[i] = el;
                  }}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  id={`${menuId}-${i}`}
                  aria-selected={i === cursor}
                  className="prompt-bar__row"
                  onMouseDown={e => e.preventDefault()}
                  onPointerMove={e => {
                    if (e.pointerType === 'mouse') setActive(i);
                  }}
                  onClick={() => pick(row)}
                >
                  {open === 'at' ? <span className="prompt-bar__row-icon">{renderIcon(row.icon ?? File02Icon, 15)}</span> : null}
                  <span className="prompt-bar__row-name">{row.name}</span>
                  {row.description ? <span className="prompt-bar__row-desc">{row.description}</span> : null}
                  {open === 'model' ? (
                    <>
                      <span className="prompt-bar__row-tag">{row.tag}</span>
                      <span className="prompt-bar__row-check" data-on={row.key === model?.key ? '' : undefined}>
                        <HugeiconsIcon icon={Tick02Icon} size={13} strokeWidth={2.5} />
                      </span>
                    </>
                  ) : null}
                </button>
              ))}
              {list.length === 0 ? <div className="prompt-bar__empty">No matches for “{query}”</div> : null}
            </>
          )}
        </div>
      ) : null}

      <div
        className="prompt-bar__field"
        role="presentation"
        onPointerDown={e => {
          if (e.target === e.currentTarget || e.target === inputRef.current) closeMenus();
        }}
        onClick={e => {
          if (!e.target.closest('button')) focusInput();
        }}
      >
        <canvas
          ref={lightRef}
          width={896}
          height={200}
          className="prompt-bar__light"
          data-on={maxed ? '' : undefined}
          aria-hidden="true"
        />
        {attachments.length > 0 ? (
          <div className="prompt-bar__chips">
            {attachments.map((file, i) => (
              <span key={`${file}-${i}`} className="prompt-bar__chip">
                <HugeiconsIcon icon={File02Icon} size={12} strokeWidth={2} />
                <span className="prompt-bar__chip-name">{file}</span>
                <button
                  type="button"
                  className="prompt-bar__chip-x"
                  aria-label={`Remove ${file}`}
                  onClick={() => {
                    setAttachments(a => a.filter((_, j) => j !== i));
                    focusInput();
                  }}
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={10} strokeWidth={2.5} />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        <textarea
          ref={inputRef}
          className="prompt-bar__input"
          rows={1}
          maxLength={4000}
          value={draft}
          placeholder={placeholder}
          aria-label="Ask a question"
          aria-autocomplete="list"
          aria-controls={open ? menuId : undefined}
          aria-activedescendant={open && list.length ? `${menuId}-${cursor}` : undefined}
          onChange={e => {
            setDraft(e.target.value);
            if (maxed && !reduce && sparkBoost > 0) charge.current = Math.min(1, charge.current + 0.38 * sparkBoost);
            setDismissed(false);
            closeMenus();
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />

        <div className="prompt-bar__bar">
          <button
            type="button"
            className="prompt-bar__tool"
            aria-label="Attach PDF or mention source"
            title="Attach PDF or mention source (@)"
            aria-haspopup="listbox"
            aria-expanded={plusOpen}
            data-on={plusOpen ? '' : undefined}
            onMouseDown={e => e.preventDefault()}
            onClick={() => {
              setDismissed(true);
              setModelOpen(false);
              setEffortOpen(false);
              setActive(0);
              setPlusOpen(v => !v);
              focusInput();
            }}
          >
            <HugeiconsIcon icon={PlusSignIcon} size={18} strokeWidth={2} />
          </button>
          {extraLeft}
          {models.length > 0 ? (
            <button
              type="button"
              className="prompt-bar__pick"
              aria-label="Choose model"
              aria-description={model.name}
              title={model.name}
              aria-haspopup="listbox"
              aria-expanded={modelOpen}
              data-on={modelOpen ? '' : undefined}
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                setDismissed(true);
                setPlusOpen(false);
                setEffortOpen(false);
                setActive(Math.max(0, models.indexOf(model)));
                setModelOpen(v => !v);
                focusInput();
              }}
            >
              <span>{model.name}</span>
              <HugeiconsIcon icon={ArrowDown01Icon} size={14} strokeWidth={2} />
            </button>
          ) : null}
          {efforts.length > 0 ? (
            <button
              type="button"
              className="prompt-bar__pick"
              aria-label="Evidence depth"
              title="Evidence depth"
              aria-description={level}
              data-max={maxed ? '' : undefined}
              aria-haspopup="dialog"
              aria-expanded={effortOpen}
              aria-controls={effortOpen ? menuId : undefined}
              data-on={effortOpen ? '' : undefined}
              onClick={() => {
                setDismissed(true);
                setPlusOpen(false);
                setModelOpen(false);
                setEffortOpen(v => !v);
                if (effortOpen) focusInput();
              }}
            >
              <span>{level}</span>
            </button>
          ) : null}
          <span className="prompt-bar__spacer" />
          <Dictation key={voiceContext} draft={draft} setDraft={setDraft} disabled={disabled || busy} />
          <button
            type="button"
            className="prompt-bar__send"
            disabled={!armed}
            aria-label={busy ? 'Stop generating' : 'Send question'}
            data-armed={armed ? '' : undefined}
            data-pressed={pressed ? '' : undefined}
            onMouseDown={e => e.preventDefault()}
            onPointerDown={down}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerLeave={up}
            onClick={() => {
              if (busy) latest.current.onStop?.();
              else send();
            }}
          >
            <SendGlyph busy={busy} morphDuration={morphDuration} squash={squash} tilt={tilt} />
          </button>
        </div>
      </div>
    </div>
  );
}
