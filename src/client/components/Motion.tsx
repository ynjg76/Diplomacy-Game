// Scroll-triggered reveals and small motion helpers for the landing page.
// Everything degrades to the finished state when the visitor prefers reduced motion.
import { useEffect, useRef, useState, type RefObject } from 'react';

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Clipped reveals (an inset unrolling like a chart) start with no visible area, which an
 *  IntersectionObserver may never report as on screen, so they are watched through their parent. */
const CLIPPED = new Set(['unroll']);

/** Adds `.in` to every [data-reveal] / [data-inview] inside root once it scrolls into view. */
export function useReveal(root: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const items = el.querySelectorAll<HTMLElement>('[data-reveal], [data-inview]');
    if (reducedMotion() || !('IntersectionObserver' in window)) {
      items.forEach((i) => i.classList.add('in'));
      return;
    }
    el.classList.add('reveal-on');
    const watch = new Map<Element, HTMLElement[]>();
    items.forEach((i) => {
      if (i.classList.contains('in')) return;
      const t = CLIPPED.has(i.dataset.reveal ?? '') && i.parentElement ? i.parentElement : i;
      watch.set(t, [...(watch.get(t) ?? []), i]);
    });
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { watch.get(e.target)?.forEach((i) => i.classList.add('in')); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
    watch.forEach((_, t) => io.observe(t));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Writes scroll-linked CSS variables: --sy on root (page scroll) and --p on each [data-progress] (0..1 through the viewport). */
export function useScrollVars(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const bars = () => el.querySelectorAll<HTMLElement>('[data-progress]');
    if (reducedMotion()) { bars().forEach((b) => b.style.setProperty('--p', '1')); return; }
    let raf = 0;
    const tick = () => {
      raf = 0;
      const y = window.scrollY;
      el.style.setProperty('--sy', String(Math.min(y, 1200)));
      const vh = window.innerHeight;
      bars().forEach((b) => {
        const r = b.getBoundingClientRect();
        const p = (vh * 0.62 - r.top) / Math.max(1, r.height);
        b.style.setProperty('--p', String(Math.max(0, Math.min(1, p))));
      });
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, [root]);
}

/** A number that counts up from zero the first time it is seen. */
export function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  const started = useRef(false);
  useEffect(() => {
    if (reducedMotion() || !('IntersectionObserver' in window)) { setShown(value); return; }
    if (started.current) { setShown(value); return; }
    const el = ref.current!;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      started.current = true;
      const t0 = performance.now(), dur = 1400;
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / dur);
        setShown(Math.round(value * (1 - Math.pow(1 - k, 4))));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value]);
  return <b ref={ref}>{shown.toLocaleString()}</b>;
}
