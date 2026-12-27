import { useLayoutEffect, useRef, useState } from 'react';
import VoicePill from './VoicePill';

const errors = {
  'not-allowed': 'Allow microphone access in your browser to dictate.',
  'service-not-allowed': 'Speech recognition is blocked in this browser.',
  'audio-capture': 'Check that your microphone is connected and available.',
  'no-speech': 'No speech detected. Try speaking again.',
  'network': 'Speech recognition could not connect. Check your connection.',
  'language-not-supported': 'Speech recognition is unavailable for your browser language.'
};

export default function Dictation({ draft, setDraft, disabled }) {
  const current = useRef(null);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState('');

  // Ignore late browser events after editing, sending or changing chats.
  useLayoutEffect(() => () => {
    const session = current.current;
    current.current = null;
    session?.engine.abort();
  }, []);

  useLayoutEffect(() => {
    const session = current.current;
    if (session && (disabled || session.text !== draft)) {
      current.current = null;
      session.engine.abort();
      setActive(false);
    }
    setMessage('');
  }, [draft, disabled]);

  function start() {
    if (current.current) return false;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition || !window.isSecureContext) {
      setMessage('Voice typing needs a supported browser on HTTPS. On Windows, click the input and press Win + H.');
      return false;
    }
    if (draft.length >= 4000) {
      setMessage('Shorten the message before dictating.');
      return false;
    }
    setMessage('');
    try {
      const engine = new Recognition();
      const session = { engine, text: draft, original: draft };
      engine.lang = navigator.language;
      engine.continuous = true;
      engine.interimResults = true;
      engine.onresult = event => {
        if (current.current !== session) return;
        // Results include previous final phrases and revisions of interim phrases.
        const speech = Array.from(event.results, result => result[0].transcript.trim()).join(' ').trim();
        const text = draft + (speech && draft && !/\s$/.test(draft) ? ' ' : '') + speech;
        session.text = text.slice(0, 4000);
        setDraft(session.text);
        if (text.length >= 4000) stop({ reason: 'limit' });
      };
      engine.onend = engine.onerror = event => {
        if (current.current !== session) return;
        current.current = null;
        setActive(false);
        if (event.error) setMessage(errors[event.error] || 'Voice typing stopped. Try again.');
      };
      current.current = session;
      engine.start();
      setActive(true);
      return true;
    } catch {
      current.current = null;
      setMessage('Could not start voice typing. Check microphone permissions.');
      return false;
    }
  }

  function stop({ reason }) {
    const session = current.current;
    if (!session || session.stopping) return;
    session.stopping = true;
    if (['cancel', 'escape', 'limit'].includes(reason)) {
      current.current = null;
      session.engine.abort();
      setActive(false);
      if (reason !== 'limit') setDraft(session.original);
    } else {
      session.engine.stop();
    }
  }

  return (
    <>
      {message && <span role="status" className="dictation-message">{message}</span>}
      <VoicePill active={active} disabled={disabled} onStart={start} onStop={stop} />
    </>
  );
}
