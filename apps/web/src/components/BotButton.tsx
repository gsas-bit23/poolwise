import { BOT_URL } from '../site.ts';

/** `quiet` is the outlined version, for places where another button comes first. */
export function BotButton({ quiet }: { quiet?: boolean }) {
  const look = quiet ? 'cta cta-line' : 'cta';
  if (BOT_URL) return <a className={look} href={BOT_URL}>Open in Telegram</a>;
  return (
    <span className="cta-wrap">
      <span className={`${look} cta-off`} role="link" aria-disabled="true">Open in Telegram</span>
      <span className="cta-note">The bot link goes live soon.</span>
    </span>
  );
}
