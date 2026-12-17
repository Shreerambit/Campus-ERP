import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  GraduationCap,
  Contact,
  BookOpen,
  CalendarDays,
  Trophy,
  Orbit,
  ChartPie,
} from 'lucide-react';
import { Recovery } from './Recovery';
const Scene = lazy(() => import('./Scene'));
const icons = [
  GraduationCap,
  Contact,
  ChartPie,
  BookOpen,
  CalendarDays,
  Trophy,
  Orbit,
];
export function Stage({
  chapter = 0,
  story = false,
}: {
  chapter?: number;
  story?: boolean;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const progress = useRef(chapter);
  const reduced = useReducedMotion();
  const [active, set] = useState(false);
  const [failed, fail] = useState(false);
  const [ready, show] = useState(false);
  const Icon = icons[chapter];
  useEffect(() => {
    const el = holder.current!;
    if (
      reduced ||
      failed ||
      !navigator.onLine ||
      (navigator as any).connection?.saveData ||
      !window.WebGL2RenderingContext
    )
      return;
    let visible = false;
    const update = () => set(visible && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    });
    io.observe(el);
    document.addEventListener('visibilitychange', update);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [reduced, failed]);
  useEffect(() => {
    if (reduced || !story || !navigator.onLine) return;
    let dead = false,
      dispose = () => {};
    import('./timeline')
      .then(({ connect }) => {
        if (!dead) dispose = connect(holder.current!, progress);
      })
      .catch(() => {});
    return () => {
      dead = true;
      dispose();
    };
  }, [story, reduced]);
  const fallback = (
    <div className="orbit-static">
      <Icon size={story ? 128 : 56} />
    </div>
  );
  return (
    <div ref={holder} aria-hidden className={story ? 'stage' : 'stage mini'}>
      {(!ready || failed || reduced) && fallback}
      {!failed && !reduced && (active || ready) && (
        <Recovery fallback={fallback}>
          <Suspense fallback={null}>
            <Scene
              active={active}
              story={story}
              progress={progress}
              ready={() => show(true)}
              failed={() => fail(true)}
            />
          </Suspense>
        </Recovery>
      )}
    </div>
  );
}
export function PortalScene({ path, label }: { path: string; label: string }) {
  const chapter = path.includes('timetable')
    ? 4
    : path.includes('attendance')
      ? 2
      : path.includes('leaderboard')
        ? 5
        : path.includes('erp-ai') || path.includes('analysis')
          ? 6
          : /academics|notes|notices|import/.test(path)
            ? 3
            : /profile|students|directory|teachers/.test(path)
              ? 1
              : 0;
  return (
    <div className="portal-banner">
      <div>
        <span className="eyeline">Campus ERP</span>
        <h2>{label}</h2>
      </div>
      <Stage key={chapter} chapter={chapter} />
    </div>
  );
}
