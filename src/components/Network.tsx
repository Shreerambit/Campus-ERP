import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import NET from 'vanta/dist/vanta.net.min.js';
export default function Network() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let effect: any;
    const media = matchMedia(
      '(min-width:768px) and (prefers-reduced-motion:no-preference)',
    );
    function update() {
      if (document.hidden || !media.matches) {
        effect?.destroy();
        effect = null;
        return;
      }
      if (!effect)
        try {
          effect = NET({
            el: el.current,
            THREE: { ...THREE, VertexColors: true },
            points: 6,
            spacing: 18,
            maxDistance: 21,
            scale: 1.5,
            color: 0x6776ff,
            backgroundColor: 0x081332,
            touchControls: false,
          });
        } catch {}
    }
    update();
    media.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      effect?.destroy();
      media.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return <div aria-hidden ref={el} className="absolute inset-0" />;
}
