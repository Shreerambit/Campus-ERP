import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

export default function Atmosphere() {
  const reduce = useReducedMotion();
  const halo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reduce) return;
    const dot = halo.current!;
    let x = 0,
      y = 0,
      frame = 0;
    function move(e: PointerEvent) {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX;
      y = e.clientY;
      dot.classList.toggle(
        'hot',
        !!(e.target as HTMLElement)?.closest('button,a,select,input'),
      );
      if (!frame)
        frame = requestAnimationFrame(() => {
          dot.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
          dot.style.opacity = '1';
          frame = 0;
        });
    }
    function leave() {
      dot.style.opacity = '0';
    }
    function press(e: PointerEvent) {
      const b = (e.target as HTMLElement)?.closest('button:not(:disabled),a');
      if (!b) return;
      const ring = document.createElement('i');
      ring.className = 'press-ring';
      ring.style.left = e.clientX + 'px';
      ring.style.top = e.clientY + 'px';
      document.body.append(ring);
      setTimeout(() => ring.remove(), 560);
    }
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerleave', leave);
    document.addEventListener('pointerdown', press);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
      document.removeEventListener('pointerdown', press);
    };
  }, [reduce]);
  return (
    <>
      <div className="aura" aria-hidden>
        <div />
        <div />
        <svg viewBox="0 0 1500 600" preserveAspectRatio="none">
          {Array.from({ length: 15 }, (_, i) => (
            <path
              key={i}
              d={
                'M-120 ' +
                (260 + i * 11) +
                ' C380 ' +
                (680 - i * 14) +
                ' 730 ' +
                (-200 + i * 24) +
                ' 1650 ' +
                (310 + i * 9)
              }
            />
          ))}
        </svg>
        {Array.from({ length: 28 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 43) % 99) + '%',
              top: ((i * 73) % 100) + '%',
              animationDelay: -i * 0.83 + 's',
              animationDuration: 9 + (i % 8) + 's',
            }}
          />
        ))}
      </div>
      {!reduce && <div aria-hidden ref={halo} className="pointer-aura" />}
    </>
  );
}
