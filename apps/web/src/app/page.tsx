import Link from 'next/link';
import { BotButton } from '../components/BotButton.tsx';
import { ChatDemo } from '../components/ChatDemo.tsx';
import { PoolCompare } from '../components/PoolCompare.tsx';
import examples from '../data/examples.json';

const captured = new Date(examples.capturedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const times = Math.round((examples.compare.copycat.shownUsd ?? 0) / (examples.compare.real.shownUsd ?? 1));

const FEATURES = [
  { title: 'One pick, one reason', body: 'You get the best pool for your coin, with the liquidity and trading behind the choice.' },
  { title: 'Traps called out', body: 'Hollow, thin, bot-traded or mispriced pools are flagged, with the number that gave them away.' },
  { title: 'Your wallet, your keys', body: 'Buttons open Jupiter or Phantom with the coin filled in. You approve every trade yourself.' },
];

export default function Home() {
  return (
    <main id="main">
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="pitch">
            <h1><span>Find the right pool. </span><span>Skip the traps.</span></h1>
            <p>Send a Solana coin to our Telegram bot. It checks the coin&apos;s busiest pools and tells you which one to use, in plain words.</p>
            <BotButton />
            <p className="fine">Free. It never asks for keys or seed phrases.</p>
          </div>
          <ChatDemo replies={examples.replies} captured={captured} />
        </div>
      </section>
      <div className="tiles" aria-hidden="true" />

      <section className="wrap band">
        <h2>Same name, very different pools</h2>
        <p className="lead">Both coins are called Bonk. Charts show the copycat&apos;s pool as {times} times bigger, but nearly all of that is the coin itself. The water is the cash you could sell into.</p>
        <PoolCompare real={examples.compare.real} copycat={examples.compare.copycat} />
        <p className="stamp">Live numbers saved on {captured}.</p>
      </section>

      <section className="wrap band features">
        <h2>What you get in one message</h2>
        <ul>{FEATURES.map((f) => <li key={f.title}><h3>{f.title}</h3><p>{f.body}</p></li>)}</ul>
        <p><Link href="/docs">Read the guide to every warning</Link></p>
      </section>
    </main>
  );
}
