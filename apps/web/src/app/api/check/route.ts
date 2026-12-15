import { createCheckApi, lazyDeps } from '../../../server/check-api.ts';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;
export const GET = createCheckApi({ deps: lazyDeps() });
