interface Side { address: string; symbol: string; dex: string; pair: string; shownUsd: number | null; cashUsd: number | null; cashSymbol: string; wallets24h: number | null }

const money = (n: number | null): string => {
  if (n === null) return 'no data';
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e4) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n).toLocaleString('en-US')}`;
};

function Basin({ side, trap }: { side: Side; trap?: boolean }) {
  const share = side.cashUsd !== null && side.shownUsd ? side.cashUsd / side.shownUsd : 0;
  return (
    <article className={trap ? 'basin trap' : 'basin'}>
      <h3>{trap ? 'The copycat' : 'The listed coin'}</h3>
      <p className="where">{side.dex} · {side.pair} · <code>{side.address.slice(0, 4)}…{side.address.slice(-4)}</code></p>
      <div className="tank" role="img" aria-label={`${money(side.cashUsd)} of the ${money(side.shownUsd)} shown is ${side.cashSymbol}`}>
        <span className="shown"><strong>{money(side.shownUsd)}</strong> shown on charts</span>
        <div className="water" style={{ height: `max(${(share * 100).toFixed(4)}%, 2px)` }} />
      </div>
      <dl>
        <div><dt>{side.cashSymbol} inside</dt><dd>{money(side.cashUsd)}</dd></div>
        <div><dt>Wallets trading in 24h</dt><dd>{side.wallets24h?.toLocaleString('en-US') ?? 'no data'}</dd></div>
      </dl>
    </article>
  );
}

export function PoolCompare({ real, copycat }: { real: Side; copycat: Side }) {
  return <div className="basins"><Basin side={real} /><Basin side={copycat} trap /></div>;
}
