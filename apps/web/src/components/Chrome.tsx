import Link from 'next/link';
import type { ReactNode } from 'react';
import { REPO_URL } from '../site.ts';
import { Logo } from './Logo.tsx';

export function Header() {
  return (
    <header className="bar">
      <Link href="/" className="brand"><Logo /> Poolwise</Link>
      <nav aria-label="Main"><Link href="/docs">Guide</Link><a href={REPO_URL}>GitHub</a></nav>
    </header>
  );
}

export function Footer(): ReactNode {
  return (
    <footer>
      <div className="tiles" aria-hidden="true" />
      <div className="foot wrap">
        <p className="attribution"><a href="https://www.coingecko.com/en/api">Data by Coingecko API</a></p>
        <p>Poolwise gives hints from live data, not financial advice. Any coin can go to zero.</p>
      </div>
    </footer>
  );
}
