import type { Metadata } from 'next';
import Link from 'next/link';
import { BotButton } from '../../components/BotButton.tsx';
import { COIN_WARNINGS, POOL_WARNINGS, type WarningDoc } from '../../content/warnings.ts';

export const metadata: Metadata = { title: 'Guide', description: 'How to use the Poolwise bot, read its replies and understand every warning.' };

const SECTIONS = [['start', 'Use the bot'], ['read', 'Read a reply'], ['pools', 'Pool warnings'], ['coins', 'Coin warnings'], ['trade', 'Trade buttons'], ['faq', 'Questions']] as const;

function Warnings({ items }: { items: WarningDoc[] }) {
  return <dl className="warnings">{items.map((w) => <div key={w.name}><dt>{w.name}</dt><dd>{w.means}</dd><dd className="todo">{w.todo}</dd></div>)}</dl>;
}

export default function Docs() {
  return (
    <main id="main" className="wrap docs">
      <nav aria-label="On this page"><ul>{SECTIONS.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}</ul></nav>
      <div className="prose">
        <h1>How to use Poolwise</h1>

        <section id="start">
          <h2>Use the bot</h2>
          <ol>
            <li>Open the bot in Telegram and press Start.</li>
            <li>Send a ticker like <code>$BONK</code>, a coin name, or the coin&apos;s address. A link that contains the address works too.</li>
            <li>If several coins share the name, the bot shows a short list. Tap the right one.</li>
          </ol>
          <p>The address is the safest choice. Anyone can create a coin with a famous name, but no two coins have the same address.</p>
          <BotButton />
          <p>No Telegram? <Link href="/#try">Check a coin on this website</Link>. You get the same answer.</p>
        </section>

        <section id="read">
          <h2>Read a reply</h2>
          <dl className="terms">
            <div><dt>Best pool</dt><dd>The exchange and pair we would look at first, with the reason in one or two lines.</dd></div>
            <div><dt>Liquidity</dt><dd>The money in the pool. More liquidity means your trade moves the price less. That price move is called slippage.</dd></div>
            <div><dt>Score</dt><dd>0 to 100. It adds up usable liquidity, real trading, number of wallets, pool age, and how well the price matches the coin&apos;s main pool.</dd></div>
            <div><dt>Coin check</dt><dd>Risks in the coin itself. A good pool cannot fix a bad coin.</dd></div>
            <div><dt>Pools to skip</dt><dd>Other pools for the same coin that raised a warning, worst first.</dd></div>
          </dl>
          <ul className="legend">
            <li><span aria-hidden="true">🔴</span> Serious risk</li>
            <li><span aria-hidden="true">🟡</span> Be careful</li>
            <li><span aria-hidden="true">🟢</span> Looks fine</li>
            <li><span aria-hidden="true">⚪</span> No data yet</li>
          </ul>
        </section>

        <section id="pools"><h2>Pool warnings</h2><Warnings items={POOL_WARNINGS} /></section>
        <section id="coins"><h2>Coin warnings</h2><Warnings items={COIN_WARNINGS} /></section>

        <section id="trade">
          <h2>Trade buttons</h2>
          <p><strong>Swap on Jupiter</strong> opens jup.ag with SOL on one side and your coin on the other. <strong>Open in Phantom</strong> does the same inside the Phantom phone app. <strong>Pool chart</strong> shows the pool on GeckoTerminal.</p>
          <p>You connect your own wallet there, choose the amount, and approve the trade yourself. We never see or hold your keys, your seed phrase or your coins.</p>
          <p>Jupiter and Phantom choose the final route, so one swap can use more than one pool. Check the price and the amount you will receive before you approve.</p>
        </section>

        <section id="faq">
          <h2>Questions</h2>
          <h3>Is it free?</h3>
          <p>Yes. The swap app and the network charge their own fees when you trade.</p>
          <h3>No warnings. Is the coin safe?</h3>
          <p>No. It means none of our checks fired. Prices can still crash and teams can still leave.</p>
          <h3>Why does it say &ldquo;No data yet&rdquo;?</h3>
          <p>Coins that are a few minutes old often have no holder data. We tell you instead of guessing. Try again later.</p>
          <h3>Does it check every pool?</h3>
          <p>It checks up to 40 of the coin&apos;s busiest pools. Popular coins have hundreds, and most of the rest are tiny.</p>
          <h3>How fresh are the numbers?</h3>
          <p>Pool numbers are at most about a minute older than the data we receive. Coin checks can be about five minutes old.</p>
          <h3>Can I check coins on other chains?</h3>
          <p>No, only Solana coins.</p>
          <h3>Someone from Poolwise asked for my seed phrase.</h3>
          <p>That is a scam. We never message you first and never ask for keys.</p>
        </section>
      </div>
    </main>
  );
}
