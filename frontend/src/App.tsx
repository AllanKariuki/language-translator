import { useEffect, useState } from 'react';
import { getHealth, type Health } from './api';
import Landing from './Landing';
import Listen from './Listen';
import Translator from './Translator';
import './App.css';

const getRoute = () => window.location.hash;

export default function App() {
  const [route, setRoute] = useState(getRoute);
  const [health, setHealth] = useState<Health | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(getRoute());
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

  if (route === '#/translate') return <Translator online={online} health={health} />;
  if (route === '#/listen') return <Listen online={online} health={health} />;
  return <Landing online={online} health={health} />;
}
