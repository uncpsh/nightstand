// 足迹图：离线矢量地图，d3-geo 投影 + d3-zoom 双指缩放/拖动。以太平洋为中心（美国和亚洲都在中间）。
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { geoMercator, geoPath, type GeoProjection } from 'd3-geo';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { select, pointer } from 'd3-selection';
import 'd3-transition';
import { loadMap, peekMap, type MapData } from '../data/geo';

export interface MapDot { key: string; lng: number; lat: number; big: boolean }
export interface MapApi { zoomTo: (b: [[number, number], [number, number]]) => void; fitDots: () => void; reset: () => void }

const LAT_TOP = 80, LAT_BOTTOM = -58;
const Y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/** Pacific-centred Mercator that fits the whole world's width into W and centres it vertically in H. */
export function makeProjection(W: number, H: number): GeoProjection {
  const s = W / (2 * Math.PI);
  const hm = s * (Y(LAT_TOP) - Y(LAT_BOTTOM));
  const y0 = (H - hm) / 2;
  return geoMercator().rotate([-150, 0]).scale(s).translate([W / 2, y0 + s * Y(LAT_TOP)]).clipExtent([[0, y0], [W, y0 + hm]]);
}
export const VIEWS: Record<'us' | 'asia', [[number, number], [number, number]]> = {
  us: [[-125, 24], [-66.5, 49.5]],
  asia: [[95, -9], [146, 46]],
};

export function MapView({
  visited, dots, height, onRegion, onDot, apiRef, autoFitKey, onPick, pin,
}: {
  visited: Set<string>;
  dots: MapDot[];
  height: number;
  onRegion?: (key: string, name: string) => void;
  onDot?: (key: string) => void;
  apiRef?: { current: MapApi | null };
  autoFitKey?: string;
  onPick?: (lng: number, lat: number) => void;
  pin?: [number, number] | null;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const g = useRef<SVGGElement>(null);
  const dotsG = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const tRef = useRef<ZoomTransform>(zoomIdentity);
  const [data, setData] = useState<MapData | null>(() => peekMap());
  const [fresh] = useState(() => !peekMap()); // first load: skeleton, then fade in
  const [W, setW] = useState(0);
  const H = height;

  useEffect(() => { if (!data) loadMap().then(setData); }, []);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const proj = useMemo(() => (W ? makeProjection(W, H) : null), [W, H]);
  const paths = useMemo(() => {
    if (!proj || !data) return null;
    const p = geoPath(proj);
    return {
      regions: data.regions.map((f) => ({ key: f.properties.key, name: f.properties.zh, d: p(f as any) || '' })),
      line: data.cnline.map((f) => p(f as any) || '').join(''),
    };
  }, [proj, data]);
  const dotPos = useMemo(() => {
    if (!proj) return [];
    const list = dots.map((d) => ({ ...d, p: proj([d.lng, d.lat]), pin: false }));
    if (pin) list.push({ key: '__pin', lng: pin[0], lat: pin[1], big: true, p: proj(pin), pin: true });
    return list;
  }, [proj, dots, pin]);

  const applyDots = (t: ZoomTransform) => {
    const el = dotsG.current;
    if (!el) return;
    const nodes = el.children;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i] as SVGGElement;
      const x = Number(n.dataset.x), y = Number(n.dataset.y);
      n.setAttribute('transform', `translate(${t.x + t.k * x},${t.y + t.k * y})`);
    }
  };

  // zoom behaviour
  useEffect(() => {
    if (!svg.current || !W) return;
    const z = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 80])
      .extent([[0, 0], [W, H]])
      .translateExtent([[0, 0], [W, H]])
      .on('zoom', (e) => {
        tRef.current = e.transform;
        g.current?.setAttribute('transform', e.transform.toString());
        applyDots(e.transform);
      });
    zoomRef.current = z;
    const sel = select(svg.current);
    sel.call(z).on('dblclick.zoom', null);
    sel.call(z.transform, tRef.current);
    return () => { sel.on('.zoom', null); };
  }, [W, H, !!paths]);

  useEffect(() => applyDots(tRef.current), [dotPos]);

  const zoomToPx = (x0: number, y0: number, x1: number, y1: number, maxK = 14) => {
    if (!svg.current || !zoomRef.current) return;
    const dx = Math.max(1, x1 - x0), dy = Math.max(1, y1 - y0);
    const k = Math.max(1, Math.min(maxK, 0.85 / Math.max(dx / W, dy / H)));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const t = zoomIdentity.translate(W / 2 - k * cx, H / 2 - k * cy).scale(k);
    select(svg.current).transition().duration(600).call(zoomRef.current.transform as any, t);
  };
  const api: MapApi = {
    zoomTo: (b) => {
      if (!proj) return;
      const a = proj(b[0])!, c = proj(b[1])!;
      zoomToPx(Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1]));
    },
    fitDots: () => {
      const pts = dotPos.map((d) => d.p).filter(Boolean) as [number, number][];
      if (!pts.length) return api.reset();
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const pad = 24;
      if (pts.length === 1) return zoomToPx(xs[0] - 60, ys[0] - 60, xs[0] + 60, ys[0] + 60, 6);
      zoomToPx(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad, 10);
    },
    reset: () => {
      if (svg.current && zoomRef.current) select(svg.current).transition().duration(600).call(zoomRef.current.transform as any, zoomIdentity);
    },
  };
  if (apiRef) apiRef.current = api;

  // 打开时自动缩放到能看到所有去过的地方
  const fitted = useRef('');
  useEffect(() => {
    if (!paths || !W || autoFitKey === undefined) return;
    if (fitted.current === autoFitKey) return;
    fitted.current = autoFitKey;
    setTimeout(() => api.fitDots(), 60);
  }, [paths, W, autoFitKey]);

  return (
    <div class="map-wrap" ref={wrap} style={{ height: H }}>
      {!data && <div class="skel map-skel" />}
      {paths && (
        <svg
          class={fresh ? 'fade-in' : undefined}
          ref={svg}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          onClick={(e) => {
            if (!onPick || !proj || !svg.current) return;
            const [x, y] = pointer(e, svg.current);
            const [px, py] = tRef.current.invert([x, y]);
            const ll = proj.invert?.([px, py]);
            if (ll) onPick(ll[0], ll[1]);
          }}
        >
          <g
            ref={g}
            onClick={(e) => {
              const el = e.target as Element;
              const key = el.getAttribute('data-key');
              if (key && onRegion && !onPick) onRegion(key, el.getAttribute('data-name') || '');
            }}
          >
            {paths.regions.map((r) => (
              <path class="map-region" d={r.d} data-key={r.key} data-name={r.name} style={{ fill: visited.has(r.key) ? 'var(--map-on)' : 'var(--map-off)' }} />
            ))}
            {paths.line && <path class="map-line" d={paths.line} />}
          </g>
          <g ref={dotsG}>
            {dotPos.map((d) =>
              d.p ? (
                d.pin ? (
                  <g key={d.key} data-x={d.p[0]} data-y={d.p[1]} style={{ pointerEvents: 'none' }}>
                    <circle r={12} style={{ fill: 'none', stroke: 'var(--text)', strokeWidth: 1.5 }} />
                    <circle r={4} style={{ fill: 'var(--text)' }} />
                  </g>
                ) : (
                <g key={d.key} data-x={d.p[0]} data-y={d.p[1]} onClick={(e) => { if (onPick) return; e.stopPropagation(); onDot?.(d.key); }} style={{ cursor: 'pointer' }}>
                  <circle r={14} fill="transparent" />
                  <circle r={d.big ? 11 : 8} class="dot-halo" />
                  <circle r={d.big ? 5.5 : 4} style={{ fill: 'var(--dot-fill)', stroke: 'var(--dot-stroke)', strokeWidth: 1.5 }} />
                </g>
                )
              ) : null,
            )}
          </g>
        </svg>
      )}
    </div>
  );
}
