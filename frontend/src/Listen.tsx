import { useEffect, useRef, useState } from 'react';
import { getLanguages, listenUrl, type Languages } from './api';
import Flag from './Flag';
import LanguagePicker from './LanguagePicker';
import StatusBadge from './StatusBadge';
import { BackIcon, ChevronDownIcon } from './Icons';
import type { Health } from './api';

const FALLBACK_LANGUAGES: Languages = { eng_Latn: 'English', swh_Latn: 'Swahili' };

interface Phrase {
  id: number;
  source_text: string;
  translation: string;
}

export default function Listen({
  online,
  health,
}: {
  online: boolean | null;
  health: Health | null;
}) {
  const [languages, setLanguages] = useState<Languages>(FALLBACK_LANGUAGES);
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('swh_Latn');
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [showOriginal, setShowOriginal] = useState(false);

  const nextId = useRef(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const cleanupRef = useRef<() => void>(() => {});

  useEffect(() => {
    let cancelled = false;
    getLanguages()
      .then((langs) => {
        if (!cancelled) setLanguages(langs);
      })
      .catch(() => {
        if (!cancelled) setLanguages(FALLBACK_LANGUAGES);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => () => cleanupRef.current(), []);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [phrases]);

  async function start() {
    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError('Microphone access was denied');
      return;
    }

    let ctx: AudioContext | null = null;
    let ws: WebSocket | null = null;
    let closed = false;
    const stop = () => {
      closed = true;
      stream.getTracks().forEach((t) => t.stop());
      void ctx?.close();
      ws?.close();
      cleanupRef.current = () => {};
      setListening(false);
    };
    cleanupRef.current = stop;

    try {
      ws = new WebSocket(listenUrl(sourceLang, targetLang));
      ws.binaryType = 'arraybuffer';
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data as string);
        if (msg.type === 'phrase') {
          setPhrases((p) => [
            ...p,
            { id: nextId.current++, source_text: msg.source_text, translation: msg.translation },
          ]);
        } else if (msg.type === 'error') {
          setError(msg.detail);
        }
      };
      const lost = () => {
        if (closed) return;
        stop();
        setError('Lost connection to the translation server');
      };
      ws.onerror = lost;
      ws.onclose = lost;

      ctx = new AudioContext({ sampleRate: 16000 });
      await ctx.audioWorklet.addModule('/pcm-worklet.js');
      const node = new AudioWorkletNode(ctx, 'pcm-worklet');
      node.port.onmessage = (e) => {
        if (ws?.readyState === WebSocket.OPEN) ws.send(e.data);
      };
      ctx.createMediaStreamSource(stream).connect(node);
      setListening(true);
    } catch {
      stop();
      setError('Could not start listening');
    }
  }

  function openPicker(side: 'from' | 'to', el: HTMLButtonElement) {
    openerRef.current = el;
    setPicker(side);
  }

  function closePicker() {
    setPicker(null);
    openerRef.current?.focus();
  }

  function handlePick(code: string) {
    const other = picker === 'from' ? targetLang : sourceLang;
    if (code === other) {
      // Picking the other side's language swaps the two; Auto can only be a source.
      if (sourceLang === 'auto') {
        setSourceLang(code);
        setTargetLang(Object.keys(languages).find((c) => c !== code) ?? code);
      } else {
        setSourceLang(targetLang);
        setTargetLang(sourceLang);
      }
    } else if (picker === 'from') {
      setSourceLang(code);
    } else {
      setTargetLang(code);
    }
    closePicker();
  }

  const sourceName = sourceLang === 'auto' ? 'Auto-detect' : languages[sourceLang] ?? sourceLang;
  const targetName = languages[targetLang] ?? targetLang;

  return (
    <div className="translator">
      <header className="tr-header">
        <a className="circle-btn dashed" href="#/" aria-label="Back">
          <BackIcon />
        </a>
        <StatusBadge online={online} backend={health?.backend} tone="white" />
      </header>

      <div className="tr-title">
        <h1>Listen and translate</h1>
        <p>Speech near your microphone appears here, translated as you go.</p>
      </div>

      <div className="lang-bar">
        <LangPill
          label="From"
          code={sourceLang}
          name={sourceName}
          disabled={listening}
          onOpen={(el) => openPicker('from', el)}
        />
        <LangPill
          label="To"
          code={targetLang}
          name={targetName}
          disabled={listening}
          onOpen={(el) => openPicker('to', el)}
        />
      </div>

      <div className="listen-controls">
        <button
          type="button"
          className="btn-pill btn-dark btn-block"
          onClick={listening ? cleanupRef.current : start}
        >
          {listening ? 'Stop' : 'Start listening'}
        </button>
        <label className="listen-toggle">
          <input
            type="checkbox"
            checked={showOriginal}
            onChange={(e) => setShowOriginal(e.target.checked)}
          />
          Show original
        </label>
      </div>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      <div className="transcript" ref={listRef} aria-live="polite" aria-label="Transcript">
        {phrases.length === 0 && (
          <p className="transcript-empty">
            {listening ? 'Listening… speak and phrases will appear here.' : 'Nothing yet. Tap Start listening.'}
          </p>
        )}
        {phrases.map((p) => (
          <div key={p.id} className="phrase">
            <div className="phrase-translation">{p.translation || p.source_text}</div>
            {showOriginal && p.translation && <div className="phrase-source">{p.source_text}</div>}
          </div>
        ))}
      </div>

      {picker && (
        <LanguagePicker
          title={picker === 'from' ? 'Listen to' : 'Translate to'}
          languages={languages}
          current={picker === 'from' ? sourceLang : targetLang}
          onPick={handlePick}
          onClose={closePicker}
          extra={
            picker === 'from' ? (
              <button
                type="button"
                className="lang-row"
                onClick={() => {
                  setSourceLang('auto');
                  closePicker();
                }}
              >
                <Flag code="auto" name="Auto-detect" size={44} />
                <span className="lang-name">Auto-detect</span>
              </button>
            ) : undefined
          }
        />
      )}
    </div>
  );
}

function LangPill({
  label,
  code,
  name,
  disabled,
  onOpen,
}: {
  label: string;
  code: string;
  name: string;
  disabled: boolean;
  onOpen: (el: HTMLButtonElement) => void;
}) {
  return (
    <button
      type="button"
      className="lang-pill"
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={(e) => onOpen(e.currentTarget)}
    >
      <Flag code={code} name={name} size={40} />
      <span className="pill-text">
        <span className="pill-label">{label}</span>
        <span className="pill-name">{name}</span>
      </span>
      <ChevronDownIcon />
    </button>
  );
}
