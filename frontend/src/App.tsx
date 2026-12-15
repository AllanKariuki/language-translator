import { useEffect, useState, type KeyboardEvent } from 'react';
import {
  ApiError,
  getHealth,
  getLanguages,
  sendFeedback,
  translate,
  type Health,
  type Languages,
} from './api';
import './App.css';

const FALLBACK_LANGUAGES: Languages = { eng_Latn: 'English', swh_Latn: 'Swahili' };
const MAX_CHARS = 5000;

interface LastTranslation {
  source_text: string;
  source_lang: string;
  target_lang: string;
  translation: string;
}

export default function App() {
  const [languages, setLanguages] = useState<Languages>(FALLBACK_LANGUAGES);
  const [sourceLang, setSourceLang] = useState('eng_Latn');
  const [targetLang, setTargetLang] = useState('swh_Latn');
  const [health, setHealth] = useState<Health | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);

  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [lastTranslation, setLastTranslation] = useState<LastTranslation | null>(null);
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

    getHealth()
      .then((h) => {
        if (!cancelled) {
          setHealth(h);
          setOnline(true);
        }
      })
      .catch(() => {
        if (!cancelled) setOnline(false);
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
    setFeedbackStatus(null);
    setError(null);
  }

  function handleInputChange(value: string) {
    setInput(value);
    setFeedbackStatus(null);
  }

  async function handleRate(rating: 'up' | 'down') {
    if (!lastTranslation || feedbackBusy) return;
    await submitFeedback({ rating });
  }

  async function handleCorrection() {
    const correction = suggestion.trim();
    if (!lastTranslation || !correction || feedbackBusy) return;
    await submitFeedback({ correction });
  }

  async function submitFeedback(extra: { rating?: 'up' | 'down'; correction?: string }) {
    if (!lastTranslation) return;
    setFeedbackBusy(true);
    setFeedbackStatus(null);
    try {
      await sendFeedback({ ...lastTranslation, ...extra });
      setFeedbackStatus('Thanks — feedback saved.');
      if (extra.correction) setSuggestion('');
    } catch (e) {
      setFeedbackStatus(e instanceof ApiError ? e.detail : 'Feedback failed');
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
    <main className="app">
      <header className="header">
        <div>
          <h1>English ⇄ Kiswahili</h1>
          <p className="subtitle">Fine-tuned NLLB-200</p>
        </div>
        <StatusBadge online={online} backend={health?.backend} />
      </header>

      <section className="card">
        <div className="direction">
          <span>
            {sourceName} → {targetName}
          </span>
          <button type="button" className="ghost" onClick={handleSwap} aria-label="Swap languages">
            ⇄
          </button>
        </div>

        <div className="panels">
          <div className="panel">
            <textarea
              aria-label="Text to translate"
              value={input}
              maxLength={MAX_CHARS}
              placeholder="Type or paste text to translate …"
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleInputKeyDown}
            />
            <div className="counter">
              {input.length} / {MAX_CHARS}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="panel-label">Translation</span>
              <button
                type="button"
                className="ghost small"
                onClick={handleCopy}
                disabled={!output}
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="output" aria-label="Translation" aria-live="polite">
              {output || 'Translation will appear here.'}
            </div>
          </div>
        </div>

        <div className="actions">
          <button
            type="button"
            className="primary"
            onClick={handleTranslate}
            disabled={!input.trim() || translating}
          >
            {translating ? 'Translating…' : 'Translate'}
          </button>
        </div>

        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
      </section>

      <section className="card feedback">
        <h2>Feedback</h2>
        <div className="feedback-row">
          <button
            type="button"
            className="ghost"
            aria-label="Good translation"
            disabled={!feedbackEnabled || feedbackBusy}
            onClick={() => handleRate('up')}
          >
            👍
          </button>
          <button
            type="button"
            className="ghost"
            aria-label="Bad translation"
            disabled={!feedbackEnabled || feedbackBusy}
            onClick={() => handleRate('down')}
          >
            👎
          </button>
        </div>
        <textarea
          className="suggestion"
          aria-label="Suggest a better translation"
          placeholder="Suggest a better translation"
          value={suggestion}
          disabled={!feedbackEnabled || feedbackBusy}
          onChange={(e) => setSuggestion(e.target.value)}
        />
        <button
          type="button"
          className="primary"
          disabled={!feedbackEnabled || feedbackBusy || !suggestion.trim()}
          onClick={handleCorrection}
        >
          Submit correction
        </button>
        {feedbackStatus && (
          <div
            className={feedbackStatus.startsWith('Thanks') ? 'feedback-ok' : 'error'}
            role="status"
          >
            {feedbackStatus}
          </div>
        )}
      </section>

      <footer className="footer">
        Ratings and corrections are saved anonymously and may be used to improve the model.
      </footer>
    </main>
  );
}

function StatusBadge({ online, backend }: { online: boolean | null; backend?: string }) {
  if (online === null) {
    return <span className="badge">Checking…</span>;
  }
  return online ? (
    <span className="badge online">Online · {backend ?? ''}</span>
  ) : (
    <span className="badge offline">Offline</span>
  );
}
