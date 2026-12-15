// Decorative circular flag; unknown codes get an initial avatar.
export default function Flag({ code, name, size }: { code: string; name: string; size: number }) {
  if (code === 'eng_Latn') {
    return (
      <svg className="flag" width={size} height={size} viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <rect width="60" height="30" fill="#012169" />
        <path d="M0,0 60,30 M60,0 0,30" stroke="#fff" strokeWidth="6" />
        <path d="M0,0 60,30 M60,0 0,30" stroke="#C8102E" strokeWidth="2" />
        <path d="M30,0v30M0,15h60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0v30M0,15h60" stroke="#C8102E" strokeWidth="6" />
      </svg>
    );
  }
  if (code === 'swh_Latn') {
    return (
      <svg className="flag" width={size} height={size} viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <rect width="30" height="20" fill="#006600" />
        <rect width="30" height="14" fill="#ffffff" />
        <rect width="30" height="13" fill="#BB0000" />
        <rect width="30" height="7" fill="#ffffff" />
        <rect width="30" height="6" fill="#000000" />
        <ellipse cx="15" cy="10" rx="3" ry="6" fill="#BB0000" stroke="#000" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <span className="flag flag-initial" style={{ width: size, height: size }} aria-hidden="true">
      {name.charAt(0)}
    </span>
  );
}
