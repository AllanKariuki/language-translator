import Flag from './Flag';
import { ArrowRightIcon, CheckIcon, LogoIcon } from './Icons';
import StatusBadge from './StatusBadge';
import type { Health } from './api';

const POINTS = ['Both directions', 'Free to use', 'Improves with your feedback'];
const AVATARS = [
  { cls: 'av-1', text: 'AW' },
  { cls: 'av-2', text: 'JK' },
  { cls: 'av-3', text: 'MN' },
  { cls: 'av-4', text: 'LO' },
];

export default function Landing({ online, health }: { online: boolean | null; health: Health | null }) {
  return (
    <div className="landing">
      <header className="land-header">
        <div className="brand">
          <span className="brand-logo">
            <LogoIcon />
          </span>
          <span className="brand-name">English ⇄ Kiswahili</span>
        </div>
        <StatusBadge online={online} backend={health?.backend} tone="grey" />
      </header>

      <main className="land-main">
        <section className="hero">
          <h1>Translate English and Kiswahili Easily</h1>
          <p className="hero-sub">
            A translator fine-tuned on English–Kiswahili text. Rate translations and suggest fixes
            to help it get better.
          </p>
          <div className="hero-actions">
            <a className="btn-pill btn-dark btn-lg" href="#/translate">
              Start translating
              <ArrowRightIcon />
            </a>
            <a className="btn-pill btn-light btn-lg" href="#/listen">
              Listen
            </a>
          </div>
          <ul className="points">
            {POINTS.map((p) => (
              <li key={p}>
                <CheckIcon />
                {p}
              </li>
            ))}
          </ul>
        </section>

        <section className="illustration" aria-hidden="true">
          <div className="ill-hill" />
          {AVATARS.map((a) => (
            <div key={a.cls} className={`avatar ${a.cls}`}>
              {a.text}
            </div>
          ))}
          <div className="chat">
            <div className="chat-row left">
              <Flag code="eng_Latn" name="English" size={36} />
              <div className="bubble">Good morning, how are you?</div>
            </div>
            <div className="chat-row right">
              <div className="bubble bubble-dark">Habari za asubuhi, ukoje?</div>
              <Flag code="swh_Latn" name="Swahili" size={36} />
            </div>
            <div className="chat-row left">
              <span className="chat-spacer" />
              <div className="bubble">Asante sana!</div>
            </div>
          </div>
          <div className="ill-logo">
            <LogoIcon size={48} />
          </div>
        </section>
      </main>
    </div>
  );
}
