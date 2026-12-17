import { useEffect, useRef } from 'react';
import { GlobeView } from '../globe/GlobeView.ts';
import { RASTER_W, RASTER_H } from '../../shared/mapgen.ts';
import { useApp } from '../state.tsx';

export function GlobeHost({ onReady, autoRotate, interactive = true }: { onReady: (g: GlobeView) => void; autoRotate?: boolean; interactive?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { map, raster } = useApp();
  useEffect(() => {
    const g = new GlobeView(ref.current!, map, raster, RASTER_W, RASTER_H, { autoRotate, interactive });
    (window as any).__ob = g; // handy for debugging and browser tests
    onReady(g);
    return () => g.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  return <div className="globe-host" ref={ref} />;
}
