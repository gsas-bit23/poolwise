import { Fragment, type CSSProperties, type ReactNode } from 'react';
import type { Line, Seg } from '../lib/rich.ts';

const wrap = (s: Seg, inner: ReactNode): ReactNode => (s.as === 'b' ? <b>{inner}</b> : s.as === 'code' ? <code>{inner}</code> : inner);

/** Prints a bot reply. `words` adds a span per word, so the example chat can type it out. */
export function Rich({ lines, words }: { lines: Line[]; words?: boolean }) {
  return lines.map((line, i) => (
    <span key={i} className={line.length ? 'ln' : 'ln gap'} style={{ '--i': i } as CSSProperties}>
      {line.map((s, j) => (
        <Fragment key={j}>
          {wrap(s, words ? s.s.split(/(\s+)/).map((w, k) => (w.trim() ? <span key={k} className="w">{w}</span> : w)) : s.s)}
        </Fragment>
      ))}
      {'\n'}
    </span>
  ));
}

export const shorten = (s: string): string => (s.length > 32 ? `${s.slice(0, 6)}…${s.slice(-6)}` : s);

export const Dots = () => <span className="dots" aria-hidden="true"><i /><i /><i /></span>;
