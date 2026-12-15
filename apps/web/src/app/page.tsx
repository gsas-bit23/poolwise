import Link from 'next/link';
import type { CSSProperties } from 'react';
import { BotButton } from '../components/BotButton.tsx';
import { ChatDemo } from '../components/ChatDemo.tsx';
import { Motion } from '../components/Motion.tsx';
import { PoolCompare } from '../components/PoolCompare.tsx';
import { TryIt } from '../components/TryIt.tsx';
import examples from '../data/examples.json';
import { parseRich } from '../lib/rich.ts';
import { BOT_URL } from '../site.ts';

const captured = new Date(examples.capturedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const times = Math.round(examples.compare.copycat.shownUsd / examples.compare.real.shownUsd);

const replies = examples.replies.map(({ html, ...r }) => ({ ...r, lines: parseRich(html) }));

const FEATURES = [
  { title: 'One pick, one reason', body: 'You get the best pool for your coin, with the liquidity and trading behind the choice.' },
  { title: 'Traps called out', body: 'Hollow, thin, bot-traded or mispriced pools are flagged, with the number that gave them away.' },
  { title: 'Your wallet, your keys', body: 'Buttons open Jupiter or Phantom with the coin filled in. You approve every trade yourself.' },
];

/** Words rise into place with CSS alone, so the headline does not wait for scripts. */
const Rise = ({ text, from }: { text: string; from: number }) => (
  <span>{text.split(' ').map((w, i) => <span key={w} className="rise"><span style={{ '--i': from + i } as CSSProperties}>{w}</span>{' '}</span>)}</span>
);

export default function Home() {
  return (
    <main id="main">
      <Motion />
      <section className="hero" data-loop="">
        <div className="sea" aria-hidden="true"><div className="light"><i className="anim" /><i className="anim" /></div></div>
        <div className="wrap hero-grid">
          <div className="pitch">
            <h1><Rise text="Find the right pool." from={0} /><Rise text="Skip the traps." from={4} /></h1>
            <p className="enter" style={{ '--i': 5 } as CSSProperties}>Send a Solana coin. Poolwise checks its busiest pools and tells you which one to use, in plain words.</p>
            <div className="cta-row enter" style={{ '--i': 6 } as CSSProperties}>
              {BOT_URL ? <><BotButton /><a className="cta cta-line" href="#try">Try it here</a></> : <><a className="cta" href="#try">Try it now</a><BotButton quiet /></>}
            </div>
            <p className="fine enter" style={{ '--i': 7 } as CSSProperties}>Free. It never asks for keys or seed phrases.</p>
          </div>
          <ChatDemo replies={replies} captured={captured} />
        </div>
      </section>
      <div className="tiles" aria-hidden="true" />

      <section id="try" className="wrap band"><TryIt /></section>

      <section className="wrap band">
        <div data-reveal="">
          <h2>Same name, very different pools</h2>
          <p className="lead">Both coins are called Bonk. Charts show the copycat&apos;s pool as {times} times bigger, but nearly all of that is the coin itself. The water is the cash you could sell into.</p>
        </div>
        <PoolCompare real={examples.compare.real} copycat={examples.compare.copycat} />
        <p className="stamp">Live numbers saved on {captured}.</p>
      </section>

      <section className="wrap band features">
        <h2 data-reveal="">What you get in one message</h2>
        <ul>{FEATURES.map((f, i) => <li key={f.title} data-reveal="" style={{ '--i': i } as CSSProperties}><h3>{f.title}</h3><p>{f.body}</p></li>)}</ul>
        <p data-reveal=""><Link href="/docs">Read the guide to every warning</Link></p>
      </section>
    </main>
  );
}
