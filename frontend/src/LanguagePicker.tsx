import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import Flag from './Flag';
import { CheckCircleIcon, CloseIcon, SearchIcon } from './Icons';
import type { Languages } from './api';

export const COMING_SOON = ['Kikuyu', 'Dholuo', 'Kikamba', 'Luganda', 'Somali'];

interface Props {
  title: string;
  languages: Languages;
  current: string;
  onPick: (code: string) => void;
  onClose: () => void;
  extra?: ReactNode;
}

export default function LanguagePicker({ title, languages, current, onPick, onClose, extra }: Props) {
  const titleId = useId();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = (name: string) => !q || name.toLowerCase().includes(q);
  const rows = Object.entries(languages).filter(([, name]) => matches(name));
  const soon = COMING_SOON.filter(matches);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
  }

  return (
    <div
      className="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
      >
        <div className="picker-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="circle-btn dashed picker-close" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        <label className="search">
          <SearchIcon />
          <input
            autoFocus
            aria-label="Search languages"
            placeholder="Search languages"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>

        <h3 className="picker-section">Recently used</h3>
        <div className="lang-row lang-row-current">
          <Flag code={current} name={languages[current] ?? current} size={44} />
          <span className="lang-name">{languages[current] ?? current}</span>
          <CheckCircleIcon filled onDark />
        </div>

        <h3 className="picker-section">All languages</h3>
        <div className="lang-list">
          {extra}
          {rows.map(([code, name]) => (
            <button key={code} type="button" className="lang-row" onClick={() => onPick(code)}>
              <Flag code={code} name={name} size={44} />
              <span className="lang-name">{name}</span>
              <CheckCircleIcon filled={code === current} />
            </button>
          ))}
          {rows.length === 0 && <p className="picker-empty">No languages found.</p>}
        </div>

        {soon.length > 0 && (
          <div className="lang-list">
            <h3 className="picker-section muted">Coming soon</h3>
            {soon.map((name) => (
              <div key={name} className="lang-row soon">
                <span className="flag flag-initial" style={{ width: 44, height: 44 }} aria-hidden="true">
                  {name.charAt(0)}
                </span>
                <span className="lang-name">{name}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
