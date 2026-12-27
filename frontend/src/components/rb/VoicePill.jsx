import { useEffect, useRef } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon, Mic01Icon } from '@hugeicons/core-free-icons';
import './VoicePill.css';

export default function VoicePill({ active, disabled, onStart, onStop }) {
  const press = useRef(null);
  const finish = reason => {
    press.current = null;
    onStop({ reason });
  };

  useEffect(() => {
    if (!active) return;
    const escape = event => {
      if (event.key === 'Escape') finish('escape');
    };
    const blur = () => finish('blur');
    const visibility = () => { if (document.hidden) blur(); };
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [active, onStop]);

  const label = active ? 'Stop dictation' : 'Dictate';
  return (
    <div className="voice-controls" data-listening={active || undefined}>
      {active && (
        <>
          <button type="button" aria-label="Cancel dictation" onClick={() => finish('cancel')}>
            <HugeiconsIcon icon={Cancel01Icon} size={18} />
          </button>
          <div className="voice-wave" aria-hidden="true">
            {Array.from({ length: 120 }, (_, i) => (
              <i key={i} style={{ animationDelay: `-${(i * 0.073) % 1.6}s` }} />
            ))}
          </div>
        </>
      )}
      <button
        key="microphone"
        type="button"
        disabled={disabled}
        title={label}
        aria-label={label}
        aria-pressed={active}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          if (!active && !onStart()) return;
          press.current = { x: event.clientX, time: performance.now(), stopping: active };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          const hold = press.current;
          if (event.isPrimary && hold && !hold.stopping && hold.x - event.clientX >= 64) finish('cancel');
        }}
        onPointerUp={event => {
          if (!event.isPrimary) return;
          const hold = press.current;
          press.current = null;
          if (hold && (hold.stopping || performance.now() - hold.time >= 300)) finish('release');
        }}
        onPointerCancel={() => finish('cancel')}
        onClick={event => {
          if (event.detail === 0 && !event.nativeEvent.pointerType) {
            if (active) finish('key');
            else onStart();
          }
        }}
      >
        {active ? <span className="voice-stop" /> : <HugeiconsIcon icon={Mic01Icon} size={20} strokeWidth={1.8} />}
      </button>
    </div>
  );
}
