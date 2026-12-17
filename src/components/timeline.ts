import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
gsap.registerPlugin(ScrollTrigger);

export function connect(stage: HTMLElement, progress: { current: number }) {
  const root = stage.closest('main')!;
  const lenis = matchMedia('(pointer:fine)').matches
    ? new Lenis({ autoRaf: false, lerp: 0.13, anchors: true })
    : null;
  const tick = (t: number) => lenis?.raf(t * 1000);
  if (lenis) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(tick);
  }
  const ctx = gsap.context(() => {
    const sections = Array.from(root.querySelectorAll<HTMLElement>('.chapter'));
    const update = () => {
      let start = 0;
      for (let i = 0; i < sections.length; i++) {
        const end = sections[i].offsetTop;
        if (scrollY <= end) {
          progress.current =
            i + Math.max(0, (scrollY - start) / Math.max(1, end - start));
          return;
        }
        start = end;
      }
      progress.current = sections.length;
    };
    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: update,
      onRefresh: update,
    });
    sections.forEach((section, i) => {
      const prev = i
        ? sections[i - 1]
        : root.querySelector<HTMLElement>('.intro')!;
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: prev,
          start: () => prev.offsetTop,
          end: () => section.offsetTop,
          scrub: true,
          invalidateOnRefresh: true,
        },
      });
      tl.fromTo(
        section.firstElementChild,
        { y: 48, opacity: 0.3 },
        { y: 0, opacity: 1, ease: 'power1.out' },
        0,
      );
    });
    ScrollTrigger.refresh();
  }, root);
  return () => {
    ctx.revert();
    gsap.ticker.remove(tick);
    lenis?.destroy();
  };
}
