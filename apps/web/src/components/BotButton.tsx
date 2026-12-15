import { BOT_URL } from '../site.ts';

export function BotButton() {
  if (BOT_URL) return <a className="cta" href={BOT_URL}>Open in Telegram</a>;
  return (
    <span className="cta-wrap">
      <span className="cta cta-off" role="link" aria-disabled="true">Open in Telegram</span>
      <span className="cta-note">The bot link goes live soon.</span>
    </span>
  );
}
