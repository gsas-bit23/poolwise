'use client';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { gsap } from 'gsap';
import type { Line } from '../lib/rich.ts';
import { FAILSAFE_MS, loadGsap, motionOn, watch } from './motion.ts';
import { Dots, Rich, shorten } from './Rich.tsx';

export interface DemoReply { tab: string; input: string; lines: Line[]; buttons: string[][] }

const HOLD_SECONDS = 7;

/** Plays one example like a live chat: message, typing dots, words streaming in, buttons popping up. */
function chatTimeline(g: typeof gsap, panel: HTMLElement): gsap.core.Timeline {
  const one = (s: string) => panel.querySelector<HTMLElement>(s)!;
  const bot = one('.bot');
  const words = [...panel.querySelectorAll<HTMLElement>('.w')];
  // Measured once up front, so playback never reads layout.
  const height = bot.offsetHeight;
  const top = bot.getBoundingClientRect().top;
  const bottoms = words.map((w) => w.getBoundingClientRect().bottom - top + 10);
  const at = { word: 0 };
  let shown = 0;
  let open = 40;
  const type = () => {
    const upTo = Math.min(words.length, Math.ceil(at.word));
    while (shown < upTo) words[shown++]!.style.opacity = '1';
    const target = shown >= words.length ? height : bottoms[Math.max(0, shown - 1)]!;
    open += (target - open) * 0.3;
    bot.style.clipPath = `inset(0 0 ${Math.max(0, height - open).toFixed(1)}px 0 round 14px 14px 14px 4px)`;
  };
  const pop = { opacity: 1, y: 0, scale: 1 };
  return g.timeline({ paused: true })
    .set(one('.dots'), { display: 'flex' }, 0).set(words, { opacity: 0 }, 0).set(bot, { opacity: 0 }, 0)
    .fromTo(one('.me'), { opacity: 0, y: 16, scale: 0.8 }, { ...pop, duration: 0.45, ease: 'back.out(1.8)' }, 0.2)
    .fromTo(one('.dots'), { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2)' }, 0.75)
    .to(one('.dots'), { opacity: 0, duration: 0.12 }, 1.55)
    .set(one('.dots'), { display: 'none' }, 1.67)
    .set(bot, { opacity: 1 }, 1.6)
    .to(at, { word: words.length, duration: g.utils.clamp(1.6, 3.2, words.length / 40), ease: 'none', onUpdate: type }, 1.6)
    .set(bot, { clearProps: 'clipPath' })
    .fromTo(panel.querySelectorAll('.keys span'), { opacity: 0, y: 10, scale: 0.85 }, { ...pop, duration: 0.4, stagger: 0.07, ease: 'back.out(2)' }, '<');
}

export function ChatDemo({ replies, captured }: { replies: DemoReply[]; captured: string }) {
  const [at, setAt] = useState(0);
  const [auto, setAuto] = useState(true);
  const [g, setG] = useState<typeof gsap | null>(null);
  const root = useRef<HTMLElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const autoRef = useRef(auto);
  const skipIntro = useRef(false);
  const visible = useRef(false);
  const busy = useRef(false);
  const sync = useRef(() => {});

  useEffect(() => {
    if (!motionOn()) return;
    let gone = false;
    const unwatch = watch(root.current!, 0.15, (v) => { visible.current = v; sync.current(); });
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const off = () => { if (query.matches) setG(null); };
    query.addEventListener('change', off);
    loadGsap().then((lib) => {
      if (gone || !motionOn()) return;
      skipIntro.current = performance.now() > FAILSAFE_MS;
      setG(() => lib);
    }).catch(() => document.documentElement.classList.remove('motion'));
    return () => { gone = true; unwatch(); query.removeEventListener('change', off); };
  }, []);

  useEffect(() => { autoRef.current = auto; sync.current(); }, [auto]);

  // Layout effect: the next example is put into its starting state before the browser paints it.
  useLayoutEffect(() => {
    if (!g) return;
    const ctx = g.context(() => {
      const tl = chatTimeline(g, root.current!.querySelector<HTMLElement>(`#reply-${at}`)!);
      const bar = g.fromTo(tabs.current[at]!.querySelector('.bar-fill'), { scaleX: 0 }, { scaleX: 1, duration: HOLD_SECONDS, ease: 'none', paused: true, onComplete: () => setAt((at + 1) % replies.length) });
      if (skipIntro.current) { tl.progress(1); skipIntro.current = false; }
      sync.current = () => {
        tl.paused(!visible.current);
        bar.paused(!visible.current || busy.current || !autoRef.current || tl.progress() < 1);
      };
      tl.eventCallback('onComplete', () => sync.current());
      sync.current();
    }, root.current!);
    return () => { sync.current = () => {}; ctx.revert(); };
  }, [g, at, replies.length]);

  const hold = (v: boolean) => { busy.current = v; sync.current(); };
  const pick = (i: number) => { setAuto(false); setAt(i); };
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (at + step + replies.length) % replies.length;
    pick(next);
    tabs.current[next]?.focus();
  };
  return (
    <figure className="demo" ref={root} data-stage={g ? 'live' : 'idle'} data-auto={auto || undefined}
      onPointerEnter={() => hold(true)} onPointerLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>
      <div className="demo-top">
        <div role="tablist" aria-label="Example replies" className="demo-tabs" onKeyDown={onKey}>
          {replies.map((r, i) => (
            <button key={r.tab} ref={(el) => { tabs.current[i] = el; }} role="tab" id={`tab-${i}`} aria-selected={i === at} aria-controls={`reply-${i}`}
              tabIndex={i === at ? 0 : -1} onClick={() => pick(i)}>{r.tab}<span className="bar-fill" aria-hidden="true" /></button>
          ))}
        </div>
        {g && (
          <button className="demo-pause" onClick={() => setAuto(!auto)} aria-label={auto ? 'Stop changing examples' : 'Play all examples'}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path fill="currentColor" d={auto ? 'M2 1h3.5v12H2zM8.5 1H12v12H8.5z' : 'M2.5 1 13 7 2.5 13z'} /></svg>
          </button>
        )}
      </div>
      <div className="chat">
        {replies.map((r, i) => (
          <div key={r.tab} role="tabpanel" id={`reply-${i}`} aria-labelledby={`tab-${i}`} className={i === at ? 'thread' : 'thread off'} inert={i !== at}>
            <p className="msg me">{shorten(r.input)}</p>
            <div className="reply"><Dots /><div className="msg bot"><Rich lines={r.lines} words /></div></div>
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
