'use client';

/**
 * The cat of the landing page. Its eyes follow the pointer, it winks from time to time, and a click is a surprise:
 * it turns into a golden cat with an M on its forehead (a nod to Mistral's chat, drawn by us), and back on the next click.
 */
import { useEffect, useRef, useState } from 'react';
import { BLACK_CAT, GOLD_CAT, HEAD, HEAD_HEIGHT, HEAD_WIDTH, type HeadLayer, type Palette } from './pixel-head';

/** One `<rect>` per run of same-coloured pixels. */
function Layer({ name, palette }: { name: HeadLayer; palette: Palette }) {
  const rects: React.ReactNode[] = [];
  HEAD[name].forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let end = x;
      while (end < row.length && row[end] === c) end++;
      if (c !== '.') rects.push(<rect key={`${y}-${x}`} x={x} y={y} width={end - x} height={1} fill={palette[c]} />);
      x = end;
    }
  });
  return <>{rects}</>;
}

/** One open eye: the iris, the pupil that moves, and the glint that stays on top. */
function Eye({ side, palette, pupils }: { side: 'Left' | 'Right'; palette: Palette; pupils: React.MutableRefObject<SVGGElement[]> }) {
  return (
    <>
      <Layer name={`open${side}`} palette={palette} />
      <g ref={(el) => { if (el && !pupils.current.includes(el)) pupils.current.push(el); }} className="lp-pupil"><Layer name={`pupil${side}`} palette={palette} /></g>
      <Layer name={`glint${side}`} palette={palette} />
    </>
  );
}

/** How far the pupils may move, in pixels of the drawing. */
const MAX_X = 2;
const MAX_Y = 1;
const POOF_MS = 450;
const SPARKS = 10;

export function HeroCat() {
  const [gold, setGold] = useState(false);
  const [poof, setPoof] = useState(false);
  const pupils = useRef<SVGGElement[]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const frame = useRef(0);

  // The pupils look toward the pointer, one pixel at a time so they stay on the grid.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const look = (e: PointerEvent) => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => {
        const box = svg.current?.getBoundingClientRect();
        if (!box) return;
        const dx = (e.clientX - (box.left + box.width / 2)) / (box.width / 2);
        const dy = (e.clientY - (box.top + box.height / 2)) / (box.height / 2);
        const x = Math.max(-MAX_X, Math.min(MAX_X, Math.round(dx * 2)));
        const y = Math.max(-MAX_Y, Math.min(MAX_Y, Math.round(dy)));
        for (const pupil of pupils.current) pupil.style.transform = `translate(${x}px, ${y}px)`;
      });
    };
    window.addEventListener('pointermove', look);
    return () => { window.removeEventListener('pointermove', look); cancelAnimationFrame(frame.current); };
  }, []);

  function surprise() {
    if (poof) return;
    setPoof(true);
    setTimeout(() => { setGold((g) => !g); setPoof(false); }, POOF_MS);
  }

  const palette = gold ? GOLD_CAT : BLACK_CAT;
  return (
    <div className="lp-hero-cat">
      <button type="button" className={`lp-cat-button ${poof ? 'poof' : ''}`} onClick={surprise} aria-label="The Cat's-Eye cat. Press it for a surprise.">
        <svg ref={svg} viewBox={`0 0 ${HEAD_WIDTH} ${HEAD_HEIGHT}`} shapeRendering="crispEdges" aria-hidden="true" className="lp-px">
          <Layer name="base" palette={palette} />
          <g className="lp-eyes-blink">
            <Eye side="Left" palette={palette} pupils={pupils} />
            <g className="lp-eye-wink"><Eye side="Right" palette={palette} pupils={pupils} /></g>
          </g>
          <g className="lp-closed lp-closed-blink"><Layer name="closedLeft" palette={palette} /><Layer name="closedRight" palette={palette} /></g>
          <g className="lp-closed lp-closed-wink"><Layer name="closedRight" palette={palette} /></g>
        </svg>
        {poof && Array.from({ length: SPARKS }, (_, i) => <i key={i} className="lp-spark" style={{ ['--a' as string]: `${(360 / SPARKS) * i}deg` }} />)}
      </button>
    </div>
  );
}
