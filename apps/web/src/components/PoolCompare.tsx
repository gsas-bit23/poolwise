'use client';
import { useEffect, useRef, useState } from 'react';
import type { gsap } from 'gsap';
import { loadGsap, motionOn, watch } from './motion.ts';

export interface Side { address: string; symbol: string; dex: string; pair: string; shownUsd: number; cashUsd: number; cashSymbol: string; wallets24h: number; score: number }

const money = (n: number): string => {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e4) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n).toLocaleString('en-US')}`;
};
const whole = (n: number): string => Math.round(n).toLocaleString('en-US');

function Basin({ side, trap }: { side: Side; trap?: boolean }) {
  const empty = 100 - (side.cashUsd / side.shownUsd) * 100;
  return (
    <article className={trap ? 'basin trap' : 'basin'} data-reveal="">
      <h3>{trap ? 'The copycat' : 'The listed coin'}</h3>
      <p className="where">{side.dex}, {side.pair}, <code>{side.address.slice(0, 4)}…{side.address.slice(-4)}</code></p>
      <div className="tank" role="img" aria-label={`${money(side.cashUsd)} of the ${money(side.shownUsd)} shown is ${side.cashSymbol}`}>
        <div className="pool">
          <div className="water" style={{ transform: `translateY(min(${empty.toFixed(4)}%, calc(100% - 3px)))` }}><i className="wave anim" /></div>
        </div>
        <span className="shown"><strong>{money(side.shownUsd)}</strong> shown on charts</span>
        <span className="cash"><strong className="num">{money(side.cashUsd)}</strong> <span>is real {side.cashSymbol}</span></span>
      </div>
      <dl>
        <div><dt>Wallets trading in 24h</dt><dd className="num">{whole(side.wallets24h)}</dd></div>
        <div><dt>Poolwise score</dt><dd><span className="score">{side.score}/100</span></dd></div>
      </dl>
    </article>
  );
}

/** Both pools start the way charts show them. Then the copycat drains to the cash it really holds. The server sends the final state. */
export function PoolCompare({ real, copycat }: { real: Side; copycat: Side }) {
  const root = useRef<HTMLDivElement>(null);
  const replay = useRef(() => {});
  const [playable, setPlayable] = useState(false);

  useEffect(() => {
    if (!motionOn()) return;
    let gone = false;
    let clean = () => {};
    loadGsap().then((g) => {
      const el = root.current;
      if (gone || !el || !motionOn()) return;
      const ctx = g.context(() => {
        // One timeline per pool. On phones the pools are stacked, and each waits until it is on screen.
        const lines = [real, copycat].map((side, i) => {
          const part = (q: string) => el.children[i]!.querySelector(q)!;
          const tl = g.timeline({ paused: true, defaults: { ease: 'power2.out' } });
          const count = (node: Element, from: number, to: number, print: (n: number) => string, vars: gsap.TweenVars, at: number) => {
            const v = { n: from };
            tl.fromTo(v, { n: from }, { n: to, ...vars, onUpdate: () => {
              const text = print(v.n);
              if (node.textContent !== text) node.textContent = text;
            } }, at);
          };
          const trap = side === copycat;
          const level = 100 - (side.cashUsd / side.shownUsd) * 100;
          const start = trap ? 1.1 : 0;
          // Level and number share one ease, so the water always matches the amount printed on it.
          const move = trap ? { duration: 2.8, ease: 'power2.inOut' } : { duration: 1.5, ease: 'power3.out' };
          const end = start + move.duration;

          tl.fromTo(part('.water'), { y: 0, yPercent: trap ? 0 : 100 }, { yPercent: level, ...move }, start);
          count(part('.cash strong'), trap ? side.shownUsd : 0, side.cashUsd, money, move, start);
          count(part('dl .num'), 0, side.wallets24h, whole, { duration: 1.6 }, 0.1);
          if (trap) {
            tl.fromTo(part('.water'), { y: 0 }, { y: -3, duration: 0.2 }, end - 0.2);
            tl.fromTo(part('.wave'), { scaleY: 1 }, { scaleY: 0, duration: 0.9 }, end - 0.9);
            tl.fromTo(part('.cash'), { color: '#08283a' }, { color: '#c9252d', duration: 0.4 }, end - 0.5);
          }
          // The words appear only once the number is the real one.
          tl.fromTo(part('.cash span'), { opacity: 0 }, { opacity: 1, duration: 0.4 }, end);
          tl.fromTo(part('.score'), { opacity: 0, scale: 1.3, rotation: -12 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.45, ease: 'back.out(1.6)' }, end + 0.1);
          return tl.progress(1).progress(0);
        });
        const stops = lines.map((tl, i) => watch(el.children[i]!.querySelector('.tank')!, 0.6, (v) => { if (v) tl.play(); else tl.pause(); }));
        replay.current = () => lines.forEach((tl) => tl.restart());
        clean = () => { stops.forEach((stop) => stop()); ctx.revert(); };
      }, el);
      setPlayable(true);
    }).catch(() => {});
    return () => { gone = true; clean(); };
  }, [real, copycat]);

  return (
    <>
      <div className="basins" ref={root} data-loop=""><Basin side={real} /><Basin side={copycat} trap /></div>
      <button className="again" onClick={() => replay.current()} disabled={!playable}>Play again</button>
    </>
  );
}
