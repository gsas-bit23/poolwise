/** A waterline that dips and comes up as a tick. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0A6C95" />
      <path d="M0 17h8l5.5 6L24 10.5V17h8v7a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8z" fill="#37B6DC" />
      <path d="M3 17h5l5.5 6L24.5 9.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
