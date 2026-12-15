export default function StatusBadge({
  online,
  backend,
  tone,
}: {
  online: boolean | null;
  backend?: string;
  tone: 'grey' | 'white';
}) {
  const state = online === null ? 'checking' : online ? 'online' : 'offline';
  return (
    <span className={`badge badge-${tone} ${state}`}>
      <span className="dot" aria-hidden="true" />
      {online === null ? 'Checking…' : online ? `Online · ${backend ?? ''}` : 'Offline'}
    </span>
  );
}
