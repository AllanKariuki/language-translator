import { useEffect, useState } from 'react';
import { getHealth, type Health } from './api';
import Landing from './Landing';
import Translator from './Translator';
import './App.css';

const isTranslateRoute = () => window.location.hash === '#/translate';

export default function App() {
  const [translateView, setTranslateView] = useState(isTranslateRoute);
  const [health, setHealth] = useState<Health | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    const onHash = () => setTranslateView(isTranslateRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    let cancelled = false;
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

  return translateView ? (
    <Translator online={online} health={health} />
  ) : (
    <Landing online={online} health={health} />
  );
}
