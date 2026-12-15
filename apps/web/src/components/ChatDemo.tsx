'use client';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface DemoReply { tab: string; input: string; html: string; buttons: string[][] }

/** Renders the bot's own HTML subset (<b>, <code>) as React nodes, without injecting markup. */
function render(html: string): ReactNode[] {
  const text = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return html.split(/(<b>[\s\S]*?<\/b>|<code>[\s\S]*?<\/code>)/).map((part, i) => {
    const m = part.match(/^<(b|code)>([\s\S]*)<\/\1>$/);
    if (!m) return text(part);
    return m[1] === 'b' ? <b key={i}>{text(m[2]!)}</b> : <code key={i}>{text(m[2]!)}</code>;
  });
}
const shorten = (s: string) => (s.length > 32 ? `${s.slice(0, 6)}…${s.slice(-6)}` : s);

export function ChatDemo({ replies, captured }: { replies: DemoReply[]; captured: string }) {
  const [at, setAt] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (at + step + replies.length) % replies.length;
    setAt(next);
    tabs.current[next]?.focus();
  };
  return (
    <figure className="demo">
      <div role="tablist" aria-label="Example replies" className="demo-tabs" onKeyDown={onKey}>
        {replies.map((r, i) => (
          <button key={r.tab} ref={(el) => { tabs.current[i] = el; }} role="tab" id={`tab-${i}`} aria-selected={i === at} aria-controls={`reply-${i}`}
            tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)}>{r.tab}</button>
        ))}
      </div>
      <div className="chat">
        {replies.map((r, i) => (
          <div key={r.tab} role="tabpanel" id={`reply-${i}`} aria-labelledby={`tab-${i}`} className={i === at ? 'thread' : 'thread off'} inert={i !== at}>
            <p className="msg me">{shorten(r.input)}</p>
            <div className="msg bot">{render(r.html)}</div>
            <div className="keys" aria-hidden="true">
              {r.buttons.map((row, j) => <div key={j}>{row.map((b) => <span key={b}>{b}</span>)}</div>)}
            </div>
          </div>
        ))}
      </div>
      <figcaption>Example. Real bot replies saved on {captured}.</figcaption>
    </figure>
  );
}
