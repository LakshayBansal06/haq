/**
 * The brand picture: a hospital discharge bill whose total becomes a beam of light, which the policy's wording
 * splits into what the insurer pays and what the family pays. Drawn in the theme's own colours; decorative only.
 */
export function BillLight() {
  // a bill's lines: label widths on the left, amounts on the right
  const rows: [number, number][] = [[96, 36], [74, 28], [110, 40], [66, 24], [88, 32], [58, 20]]
  return (
    <svg className="bill-light" viewBox="0 0 560 460" aria-hidden="true">
      <defs>
        <linearGradient id="bl-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--text)" stopOpacity="0.2" /><stop offset="1" stopColor="var(--text)" stopOpacity="0.03" /></linearGradient>
        <radialGradient id="bl-glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="var(--accent)" stopOpacity="0.32" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></radialGradient>
        <filter id="bl-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      <circle cx="400" cy="230" r="150" fill="url(#bl-glow)" />

      {/* the bill */}
      <g transform="rotate(-7 150 230)">
        <rect x="40" y="58" width="226" height="330" rx="16" fill="var(--panel)" stroke="var(--edge)" strokeOpacity="0.5" />
        <path d="M40 360 l18 14 18-14 18 14 18-14 18 14 18-14 18 14 18-14 18 14 18-14 18 14 18-14 V388 H40Z" fill="var(--bg)" opacity="0.9" />
        <circle cx="74" cy="96" r="15" fill="none" stroke="var(--paid)" strokeWidth="3" />
        <path d="M74 88v16M66 96h16" stroke="var(--paid)" strokeWidth="3" strokeLinecap="round" />
        <rect x="100" y="86" width="120" height="9" rx="4.5" fill="var(--text)" opacity="0.75" />
        <rect x="100" y="102" width="78" height="7" rx="3.5" fill="var(--muted)" opacity="0.6" />
        {rows.map(([label, amount], i) => (
          <g key={i} transform={`translate(0 ${138 + i * 26})`}>
            <rect x="62" y="0" width={label} height="7" rx="3.5" fill="var(--muted)" opacity="0.55" />
            <rect x={206 - amount} y="0" width={amount} height="7" rx="3.5" fill="var(--text)" opacity="0.6" />
          </g>
        ))}
        <path d="M62 302h182" stroke="var(--edge)" strokeDasharray="5 6" />
        <text x="62" y="340" fill="var(--text)" style={{ font: '700 30px var(--display)' }}>₹</text>
        <rect x="92" y="320" width="114" height="16" rx="8" fill="var(--text)" />
      </g>

      {/* the total becomes light */}
      <path className="bl-in" d="M232 312 C 290 300, 318 262, 352 246" fill="none" stroke="var(--text)" strokeWidth="9" strokeLinecap="round" />
      <path d="M232 312 C 290 300, 318 262, 352 246" fill="none" stroke="var(--text)" strokeWidth="18" strokeLinecap="round" opacity="0.18" filter="url(#bl-soft)" />

      {/* the wording splits it */}
      <path className="bl-out" d="M418 222 L 556 150" stroke="var(--paid)" strokeWidth="14" strokeLinecap="round" />
      <path className="bl-out" d="M416 250 L 556 318" stroke="var(--cut)" strokeWidth="9" strokeLinecap="round" />
      <path d="M418 222 L 556 150" stroke="var(--paid)" strokeWidth="28" strokeLinecap="round" opacity="0.2" filter="url(#bl-soft)" />
      <path d="M416 250 L 556 318" stroke="var(--cut)" strokeWidth="22" strokeLinecap="round" opacity="0.2" filter="url(#bl-soft)" />
      <path d="M392 150 L 452 282 L 332 282 Z" fill="url(#bl-glass)" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M392 150 L 404 282" stroke="var(--accent)" strokeOpacity="0.35" strokeWidth="1.5" />
    </svg>
  )
}
