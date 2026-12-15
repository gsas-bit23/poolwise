/** A bot reply as plain data. React prints every string as text, so a coin name can never become markup. */
export interface Seg { s: string; as?: 'b' | 'code' }
export type Line = Seg[];
export type WebButton = { text: string; url: string } | { text: string; q: string; view: View };
export type View = 'check' | 'traps';
export interface WebReply { lines: Line[]; buttons: WebButton[][] }

const ENTITY: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&' };
const unescape = (s: string): string => s.replace(/&(?:lt|gt|amp);/g, (m) => ENTITY[m]!);

/** Splits the bot's Telegram HTML (only <b> and <code>, never nested) into lines of text. Any other tag stays visible text. */
export function parseRich(html: string): Line[] {
  const lines: Line[] = [[]];
  for (const part of html.split(/(<b>[\s\S]*?<\/b>|<code>[\s\S]*?<\/code>)/)) {
    const m = part.match(/^<(b|code)>([\s\S]*)<\/\1>$/);
    unescape(m ? m[2]! : part).split('\n').forEach((s, i) => {
      if (i) lines.push([]);
      if (s) lines.at(-1)!.push(m ? { s, as: m[1] as 'b' | 'code' } : { s });
    });
  }
  return lines;
}
