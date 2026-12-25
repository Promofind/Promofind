import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { layoutMasonry, type MasonryTile } from '../lib/explore';

/** 2 colonnes sur mobile, 3 sur tablette, 4 puis 5 sur ordinateur */
const colsFor = (width: number) => (width < 600 ? 2 : width < 960 ? 3 : width < 1280 ? 4 : 5);

/**
 * Mosaïque façon Pinterest. Les tuiles sont positionnées par calcul, à partir des vraies proportions des photos :
 * rien ne bouge quand on en ajoute, et l'ordre de lecture (clavier, lecteur d'écran) reste celui du mélange.
 */
export function Masonry<T extends MasonryTile>({ tiles, caption = 0, renderTile, renderMark }: { tiles: T[]; caption?: number; renderTile: (t: T, photoHeight: number) => ReactNode; renderMark: (round: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const layout = useMemo(() => {
    const cols = colsFor(width);
    return layoutMasonry(tiles, { width, cols, gap: cols === 2 ? 8 : 14, caption, mark: 88 });
  }, [tiles, width, caption]);
  return (
    <div ref={ref} className="relative" style={{ height: width ? layout.height : undefined }}>
      {width > 0 && tiles.map((t, i) => {
        const b = layout.tiles[i];
        const mark = i > 0 && t.round !== tiles[i - 1].round ? layout.marks.find((m) => m.round === t.round) : undefined;
        return [
          mark && <div key={`tour-${mark.round}`} className="absolute inset-x-0 flex h-[74px] items-center" style={{ top: mark.y }}>{renderMark(mark.round)}</div>,
          <div key={t.key} data-tile={t.brand} className="absolute left-0 top-0" style={{ width: b.w, height: b.h, transform: `translate(${b.x}px, ${b.y}px)`, contentVisibility: 'auto' }}>{renderTile(t, b.h - caption)}</div>,
        ];
      })}
    </div>
  );
}
