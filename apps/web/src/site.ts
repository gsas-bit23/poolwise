/** Set NEXT_PUBLIC_BOT_USERNAME at build time once the bot exists. Until then the button says so instead of linking to a stranger's bot. */
const username = (process.env.NEXT_PUBLIC_BOT_USERNAME ?? '').replace(/^@/, '').trim();
export const BOT_URL = /^[A-Za-z0-9_]{5,32}$/.test(username) ? `https://t.me/${username}` : null;

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || (host ? `https://${host}` : 'http://localhost:3000');
export const REPO_URL = 'https://github.com/gsas-bit23/poolwise';
