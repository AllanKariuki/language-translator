import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  ApiError,
  getLanguages,
  sendFeedback,
  translate,
  type Health,
  type Languages,
} from './api';
import Flag from './Flag';
import LanguagePicker from './LanguagePicker';
import StatusBadge from './StatusBadge';
import {
  BackIcon,
  ChevronDownIcon,
  CopyIcon,
  SwapIcon,
  ThumbDownIcon,
  ThumbUpIcon,
} from './Icons';

const FALLBACK_LANGUAGES: Languages = { eng_Latn: 'English', swh_Latn: 'Swahili' };
const MAX_CHARS = 5000;

interface LastTranslation {
  source_text: string;
  source_lang: string;
  target_lang: string;
  translation: string;
}

export default function Translator({
  online,
  health,
}: {
  online: boolean | null;
  health: Health | null;
}) {
  const [languages, setLanguages] = useState<Languages>(FALLBACK_LANGUAGES);
  const [sourceLang, setSourceLang] = useState('eng_Latn');
  const [targetLang, setTargetLang] = useState('swh_Latn');
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [lastTranslation, setLastTranslation] = useState<LastTranslation | null>(null);
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rating, setRating] = useState<'up' | 'down' | null>(null);
  const [suggestion, setSuggestion] = useState('');
  const [feedbackStatus, setFeedbackStatus] = useState<string | null>(null);
  const [feedbackBusy, setFeedbackBusy] = useState(false);

  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getLanguages()
      .then((langs) => {
        if (cancelled) return;
        setLanguages(langs);
        const codes = Object.keys(langs);
        if (codes.length >= 2) {
          const src = 'eng_Latn' in langs ? 'eng_Latn' : codes[0];
          const tgt =
            'swh_Latn' in langs && src !== 'swh_Latn'
              ? 'swh_Latn'
              : codes.find((c) => c !== src) ?? src;
          setSourceLang(src);
          setTargetLang(tgt);
        }
      })
      .catch(() => {
        if (!cancelled) setLanguages(FALLBACK_LANGUAGES);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleTranslate() {
    const text = input.trim();
    if (!text || translating) return;
    setTranslating(true);
    setError(null);
    setFeedbackStatus(null);
    setRating(null);
    try {
      const res = await translate(text, sourceLang, targetLang);
      setOutput(res.translation);
      setLastTranslation({
        source_text: text,
        source_lang: sourceLang,
        target_lang: targetLang,
        translation: res.translation,
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.detail : 'Translation failed');
    } finally {
      setTranslating(false);
    }
  }

  function handleSwap() {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    setInput(output);
    setOutput(input);
    setLastTranslation(null);
    setRating(null);
    setFeedbackStatus(null);
    setError(null);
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
      // Picking the other side's language swaps the two (languages only).
      setSourceLang(targetLang);
      setTargetLang(sourceLang);
    } else if (picker === 'from') {
      setSourceLang(code);
    } else {
      setTargetLang(code);
    }
    closePicker();
  }

  function handleInputChange(value: string) {
    setInput(value);
    setFeedbackStatus(null);
  }

  async function handleRate(r: 'up' | 'down') {
    if (!lastTranslation || feedbackBusy) return;
    if (await submitFeedback({ rating: r })) setRating(r);
  }

  async function handleCorrection() {
    const correction = suggestion.trim();
    if (!lastTranslation || !correction || feedbackBusy) return;
    await submitFeedback({ correction });
  }

  async function submitFeedback(extra: {
    rating?: 'up' | 'down';
    correction?: string;
  }): Promise<boolean> {
    if (!lastTranslation) return false;
    setFeedbackBusy(true);
    setFeedbackStatus(null);
    try {
      await sendFeedback({ ...lastTranslation, ...extra });
      setFeedbackStatus('Thanks — feedback saved.');
      if (extra.correction) setSuggestion('');
      return true;
    } catch (e) {
      setFeedbackStatus(e instanceof ApiError ? e.detail : 'Feedback failed');
      return false;
    } finally {
      setFeedbackBusy(false);
    }
  }

  async function handleCopy() {
    if (!output || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard failures
    }
  }

  function handleInputKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleTranslate();
    }
  }

  const sourceName = languages[sourceLang] ?? sourceLang;
  const targetName = languages[targetLang] ?? targetLang;
  const feedbackEnabled = lastTranslation !== null;

  return (
    <div className="translator">
      <header className="tr-header">
        <a className="circle-btn dashed" href="#/" aria-label="Back">
          <BackIcon />
        </a>
        <StatusBadge online={online} backend={health?.backend} tone="white" />
      </header>

      <div className="tr-title">
        <h1>What would you like to translate?</h1>
        <p>Type in English or Kiswahili. Swap the direction any time.</p>
      </div>

      <div className="lang-bar">
        <LangPill
          label="From"
          code={sourceLang}
          name={sourceName}
          onOpen={(el) => openPicker('from', el)}
        />
        <button type="button" className="circle-btn swap" onClick={handleSwap} aria-label="Swap languages">
          <SwapIcon />
        </button>
        <LangPill
          label="To"
          code={targetLang}
          name={targetName}
          onOpen={(el) => openPicker('to', el)}
        />
      </div>

      <div className="io">
        <div className="io-card input-card">
          <span className="io-label">{sourceName}</span>
          <textarea
            aria-label="Text to translate"
            value={input}
            maxLength={MAX_CHARS}
            placeholder="Type or paste text to translate…"
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleInputKeyDown}
          />
          <div className="io-foot">
            <span>Ctrl + Enter to translate</span>
            <span>
              {input.length} / {MAX_CHARS}
            </span>
          </div>
        </div>

        <div className="io-card output-card">
          <div className="io-head">
            <span className="io-label">{targetName}</span>
            <button type="button" className="copy-btn" onClick={handleCopy} disabled={!output}>
              <CopyIcon />
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div
            className={`output${output ? '' : ' empty'}`}
            aria-label="Translation"
            aria-live="polite"
          >
            {output || 'Translation will appear here.'}
          </div>
        </div>
      </div>

      <button
        type="button"
        className="btn-pill btn-dark btn-block"
        onClick={handleTranslate}
        disabled={!input.trim() || translating}
      >
        {translating ? 'Translating…' : 'Translate'}
      </button>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      <section className={`feedback${feedbackEnabled ? '' : ' dim'}`}>
        <span className="feedback-title">How was this translation?</span>
        <button
          type="button"
          className={`circle-btn rate${rating === 'up' ? ' selected' : ''}`}
          aria-label="Good translation"
          aria-pressed={rating === 'up'}
          disabled={!feedbackEnabled || feedbackBusy}
          onClick={() => handleRate('up')}
        >
          <ThumbUpIcon />
        </button>
        <button
          type="button"
          className={`circle-btn rate${rating === 'down' ? ' selected' : ''}`}
          aria-label="Bad translation"
          aria-pressed={rating === 'down'}
          disabled={!feedbackEnabled || feedbackBusy}
          onClick={() => handleRate('down')}
        >
          <ThumbDownIcon />
        </button>
        <input
          className="suggestion"
          aria-label="Suggest a better translation"
          placeholder="Suggest a better translation"
          value={suggestion}
          disabled={!feedbackEnabled || feedbackBusy}
          onChange={(e) => setSuggestion(e.target.value)}
        />
        <button
          type="button"
          className="btn-pill btn-dark"
          disabled={!feedbackEnabled || feedbackBusy || !suggestion.trim()}
          onClick={handleCorrection}
        >
          Submit
        </button>
        {feedbackStatus && (
          <div
            className={feedbackStatus.startsWith('Thanks') ? 'feedback-ok' : 'feedback-err'}
            role="status"
          >
            {feedbackStatus}
          </div>
        )}
      </section>

      <p className="footer">
        Ratings and corrections are saved anonymously and may be used to improve the model.
      </p>

      {picker && (
        <LanguagePicker
          title={picker === 'from' ? 'Translate from' : 'Translate to'}
          languages={languages}
          current={picker === 'from' ? sourceLang : targetLang}
          onPick={handlePick}
          onClose={closePicker}
        />
      )}
    </div>
  );
}

function LangPill({
  label,
  code,
  name,
  onOpen,
}: {
  label: string;
  code: string;
  name: string;
  onOpen: (el: HTMLButtonElement) => void;
}) {
  return (
    <button
      type="button"
      className="lang-pill"
      aria-haspopup="dialog"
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
