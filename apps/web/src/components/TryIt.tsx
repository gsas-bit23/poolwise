'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { View, WebReply } from '../lib/rich.ts';
import { motionOn } from './motion.ts';
import { Dots, Rich, shorten } from './Rich.tsx';

interface Turn { id: number; me: string; reply: WebReply | null }
interface Ask { me: string; params: Record<string, string> }

const KEEP = 8;
const TIMEOUT_MS = 30_000;
const note = (s: string): WebReply => ({ lines: [[{ s }]], buttons: [] });
const coin = (q: string, me = shorten(q), view: View = 'check'): Ask => ({ me, params: view === 'traps' ? { q, view } : { q } });

const CHIPS: { label: string; ask: Ask }[] = [
  { label: '$BONK', ask: coin('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', '$BONK') },
  { label: '$JUP', ask: coin('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', '$JUP') },
  { label: 'Copycat Bonk', ask: coin('BonkUg9t46HnxF4erZzmnB4Ae6oEcDS4V66zqUoUhwWY') },
  { label: 'Newest pump.fun coin', ask: { me: 'Newest pump.fun coin', params: { new: '1' } } },
];

async function fetchReply(params: Record<string, string>): Promise<WebReply> {
  try {
    const r = await fetch(`/api/check?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body = await r.json() as Partial<WebReply>;
    if (Array.isArray(body.lines) && Array.isArray(body.buttons)) return { lines: body.lines, buttons: body.buttons };
    return note('Something went wrong on our side. Please try again in a minute.');
  } catch (e) {
    return note(e instanceof DOMException && e.name === 'TimeoutError'
      ? 'This is taking too long. Please try again in a minute.'
      : 'Could not reach Poolwise. Check your connection and try again.');
  }
}

export function TryIt() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const busy = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const last = turns.at(-1);
  const pending = !!last && !last.reply;

  // Each new question scrolls to the top of the chat window, and its answer opens below it.
  useEffect(() => {
    const box = log.current;
    const turn = box?.lastElementChild;
    if (box && last && turn instanceof HTMLElement) box.scrollTo({ top: turn.offsetTop - 16, behavior: motionOn() ? 'smooth' : 'auto' });
  }, [last?.id]);

  async function send(ask: Ask, fromForm: boolean) {
    if (busy.current) return;
    busy.current = true;
    const id = (last?.id ?? 0) + 1;
    setTurns((t) => [...t, { id, me: ask.me, reply: null }].slice(-KEEP));
    if (fromForm && form.current && log.current && log.current.getBoundingClientRect().top + 320 > innerHeight) {
      form.current.scrollIntoView({ block: 'start', behavior: motionOn() ? 'smooth' : 'auto' });
    }
    const reply = await fetchReply(ask.params);
    busy.current = false;
    setTurns((t) => t.map((x) => (x.id === id ? { ...x, reply } : x)));
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy.current) return;
    (document.activeElement as HTMLElement | null)?.blur();
    void send(coin(q), true);
  };

  return (
    <div className="try-grid">
      <div data-reveal="">
        <h2>Try it now</h2>
        <p className="lead">Type a coin&apos;s ticker or name, or paste its address.</p>
        <form ref={form} className="ask" onSubmit={submit}>
          <label htmlFor="coin">Solana coin</label>
          <div>
            <input id="coin" value={text} onChange={(e) => setText(e.target.value)} placeholder="$BONK" maxLength={200}
              autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" />
            <button className="cta" aria-disabled={pending}>{pending ? 'Checking' : 'Check'}</button>
          </div>
        </form>
        <p className="or" id="or">Or pick one</p>
        <div className="chips" role="group" aria-labelledby="or">
          {CHIPS.map((c) => <button key={c.label} aria-disabled={pending} onClick={() => void send(c.ask, true)}>{c.label}</button>)}
        </div>
        <noscript><p>The live check needs JavaScript. The examples on this page do not.</p></noscript>
        <p className="stamp">Live answers, same as the bot. <a href="https://www.coingecko.com/en/api">Data by Coingecko API</a></p>
      </div>
      <div className={turns.length ? 'chat live open' : 'chat live'} ref={log} role="log" aria-label="Poolwise replies" aria-busy={pending} tabIndex={0} data-reveal="">
        {!turns.length && <div className="turn"><div className="msg bot">👋 Send me a coin. I&apos;ll find its best pool and point out the traps.</div></div>}
        {turns.map((t) => (
          <div key={t.id} className="turn">
            <p className="msg me">{t.me}</p>
            {!t.reply ? <div className="reply waiting"><Dots /><span className="sr">Checking</span></div> : (
              <>
                <div className="msg bot"><Rich lines={t.reply.lines} /></div>
                {t.reply.buttons.length > 0 && (
                  <div className="keys">
                    {t.reply.buttons.map((row, i) => (
                      <div key={i}>
                        {row.map((b) => ('url' in b
                          ? /^https:\/\//.test(b.url) && <a key={b.text} href={b.url} target="_blank" rel="noopener noreferrer">{b.text}</a>
                          : <button key={b.text} aria-disabled={pending} onClick={() => void send(coin(b.q, b.text, b.view), false)}>{b.text}</button>))}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
