import type { gsap } from 'gsap';

/** Content waits hidden for at most this long. After it, CSS shows everything even if scripts never arrive. */
export const FAILSAFE_MS = 5_000;

/** Runs in <head>. Without it (no JavaScript, reduced motion) every element is simply in its final state. */
export const MOTION_FLAG = "try{if('IntersectionObserver'in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('motion')}catch(e){}";

export const motionOn = (): boolean => document.documentElement.classList.contains('motion');

/** GSAP is fetched after hydration, and not at all when motion is off. */
export const loadGsap = (): Promise<typeof gsap> => import('gsap').then((m) => m.gsap);

/** Calls back each time `el` enters or leaves the screen. Returns the clean-up. */
export function watch(el: Element, threshold: number, cb: (visible: boolean) => void): () => void {
  const io = new IntersectionObserver(([e]) => cb(e!.isIntersecting), { threshold });
  io.observe(el);
  return () => io.disconnect();
}
