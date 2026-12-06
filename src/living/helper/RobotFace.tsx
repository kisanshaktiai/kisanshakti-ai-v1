/**
 * The helper's face: a small, friendly robot with a sprout for an antenna. Plain SVG in theme
 * colours, so each tenant's palette carries over. Static (no looping animation); the mouth opens
 * while the helper is talking.
 */
export function RobotFace({ size = 32, talking = false, className }: { size?: number; talking?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      {/* sprout antenna */}
      <path d="M24 14 V7" stroke="hsl(var(--primary))" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M24 9 C20.5 9 18.5 6.6 18.3 3.6 C21.6 3.6 23.7 5.6 24 9 Z" fill="hsl(var(--success))" />
      <path d="M24 8 C27.5 8 29.6 5.4 29.8 2.4 C26.4 2.4 24.3 4.6 24 8 Z" fill="hsl(var(--success))" />
      {/* ears */}
      <rect x="4.5" y="22" width="5" height="10" rx="2.5" fill="hsl(var(--primary) / 0.75)" />
      <rect x="38.5" y="22" width="5" height="10" rx="2.5" fill="hsl(var(--primary) / 0.75)" />
      {/* head */}
      <rect x="8" y="13.5" width="32" height="28" rx="11" fill="hsl(var(--primary))" />
      {/* face screen */}
      <rect x="12" y="18.5" width="24" height="17" rx="7.5" fill="hsl(var(--card))" />
      {/* eyes */}
      <circle cx="19" cy="25.5" r="2.4" fill="hsl(var(--foreground))" />
      <circle cx="29" cy="25.5" r="2.4" fill="hsl(var(--foreground))" />
      <circle cx="19.8" cy="24.7" r="0.8" fill="hsl(var(--card))" />
      <circle cx="29.8" cy="24.7" r="0.8" fill="hsl(var(--card))" />
      {/* cheeks */}
      <circle cx="15.6" cy="30" r="1.6" fill="hsl(var(--accent) / 0.55)" />
      <circle cx="32.4" cy="30" r="1.6" fill="hsl(var(--accent) / 0.55)" />
      {/* mouth */}
      {talking
        ? <ellipse cx="24" cy="31" rx="2.6" ry="2" fill="hsl(var(--foreground))" />
        : <path d="M20.5 30.2 Q24 33.2 27.5 30.2" fill="none" stroke="hsl(var(--foreground))" strokeWidth="1.8" strokeLinecap="round" />}
    </svg>
  );
}
