'use client';
import { useEffect } from 'react';
import { FAILSAFE_MS, loadGsap, motionOn } from './motion.ts';

/** Page-level motion: scroll reveals, pausing loops that are off screen, and a little depth in the hero water. */
export function Motion() {
  useEffect(() => {
    const html = document.documentElement;
    if (!motionOn()) return;
    const reveals = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
    const show = (el: Element) => el.setAttribute('data-in', '');
    if (!html.classList.contains('ready') && performance.now() > FAILSAFE_MS) reveals.forEach(show);

    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting || e.boundingClientRect.top < 0) { show(e.target); seen.unobserve(e.target); }
    }, { rootMargin: '0px 0px -10% 0px' });
    reveals.forEach((el) => seen.observe(el));

    const loops = new IntersectionObserver((entries) => entries.forEach((e) => e.target.toggleAttribute('data-live', e.isIntersecting)));
    document.querySelectorAll('[data-loop]').forEach((el) => loops.observe(el));
    html.classList.add('ready');

    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const off = () => { if (query.matches) html.classList.remove('motion'); };
    query.addEventListener('change', off);

    const hero = document.querySelector<HTMLElement>('.hero');
    const water = hero?.querySelector('.light');
    let stop = () => {};
    let gone = false;
    if (hero && water && matchMedia('(pointer: fine)').matches) {
      loadGsap().then((gsap) => {
        if (gone) return;
        const x = gsap.quickTo(water, 'x', { duration: 1.4, ease: 'power3.out' });
        const y = gsap.quickTo(water, 'y', { duration: 1.4, ease: 'power3.out' });
        const move = (e: PointerEvent) => { x((0.5 - e.clientX / innerWidth) * 46); y((0.5 - e.clientY / innerHeight) * 30); };
        hero.addEventListener('pointermove', move, { passive: true });
        stop = () => { hero.removeEventListener('pointermove', move); gsap.killTweensOf(water); };
      }).catch(() => {});
    }
    return () => { gone = true; seen.disconnect(); loops.disconnect(); query.removeEventListener('change', off); stop(); };
  }, []);
  return null;
}
