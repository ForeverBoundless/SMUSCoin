import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import type { PricePoint } from '@/lib/api/market';
import { longTime, num, shortTime } from '@/lib/format';

const COLORS = {
  grid: 'rgba(160,190,225,.13)',
  label: '#8c99ae',
  line: '#86dfe8',
  fillTop: 'rgba(134,223,232,.22)',
  fillBottom: 'rgba(134,223,232,0)',
  dot: '#dff36a',
  guide: 'rgba(223,243,106,.42)',
};
const FONT = '11px "DM Mono", monospace';
/** DM Mono is monospaced: about 0.6em per character at 11px. */
const CHAR_WIDTH = 6.7;

type Layout = {
  low: number;
  high: number;
  digits: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  plotWidth: number;
  plotHeight: number;
  dots: { x: number; y: number }[];
};

/** Where every point sits for a canvas of the given size. Same maths as the old chart. */
function layoutChart(points: readonly PricePoint[], width: number, height: number): Layout | null {
  if (!points.length || !width || !height) return null;
  const values = points.map((p) => p.price);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = Math.max((hi - lo) * 0.18, hi * 0.001, 0.00001);
  const low = lo - pad;
  const high = hi + pad;
  const digits = high - low < 0.0005 ? 6 : high - low < 0.005 ? 5 : 4;
  const left = Math.ceil(num(high, digits).length * CHAR_WIDTH) + 10;
  const right = 8;
  const top = 10;
  const bottom = 24;
  const plotWidth = Math.max(1, width - left - right);
  const plotHeight = Math.max(1, height - top - bottom);
  const dots = points.map((p, i) => ({
    x: left + (points.length === 1 ? plotWidth : (i / (points.length - 1)) * plotWidth),
    y: top + ((high - p.price) / (high - low)) * plotHeight,
  }));
  return { low, high, digits, left, right, top, bottom, plotWidth, plotHeight, dots };
}

function draw(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  points: readonly PricePoint[],
  layout: Layout,
  hover: number,
) {
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const { low, high, digits, left, right, top, plotWidth, plotHeight, dots } = layout;

  ctx.font = FONT;
  ctx.lineWidth = 1;
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) {
    const y = top + (plotHeight / 3) * i;
    ctx.strokeStyle = COLORS.grid;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(width - right, y);
    ctx.stroke();
    ctx.fillStyle = COLORS.label;
    ctx.textAlign = 'left';
    ctx.fillText(num(high - ((high - low) * i) / 3, digits), 0, y);
  }
  // Points are spaced by trade, so only the first and last times are labelled.
  if (points.length > 1) {
    ctx.fillStyle = COLORS.label;
    ctx.textAlign = 'left';
    ctx.fillText(shortTime(points[0]!.createdAt), left, height - 8);
    ctx.textAlign = 'right';
    ctx.fillText(shortTime(points[points.length - 1]!.createdAt), width - right, height - 8);
  }

  // A single price is drawn as a flat line across the chart.
  const line =
    dots.length === 1
      ? [
          { x: left, y: dots[0]!.y },
          { x: left + plotWidth, y: dots[0]!.y },
        ]
      : dots;
  const first = line[0]!;
  const last = line[line.length - 1]!;
  const gradient = ctx.createLinearGradient(0, top, 0, top + plotHeight);
  gradient.addColorStop(0, COLORS.fillTop);
  gradient.addColorStop(1, COLORS.fillBottom);
  ctx.beginPath();
  ctx.moveTo(first.x, top + plotHeight);
  line.forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.lineTo(last.x, top + plotHeight);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.beginPath();
  line.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 2.25;
  ctx.lineJoin = 'round';
  ctx.stroke();

  const end = dots[dots.length - 1]!;
  ctx.beginPath();
  ctx.arc(end.x, end.y, 4, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.dot;
  ctx.fill();

  const active = dots[hover];
  if (active) {
    ctx.save();
    ctx.strokeStyle = COLORS.guide;
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(active.x, top);
    ctx.lineTo(active.x, top + plotHeight);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.dot;
    ctx.beginPath();
    ctx.arc(active.x, active.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * The SMUS price line. Point at it, or focus it and use the arrow keys,
 * to read the price and time of each trade.
 */
export function PriceChart({
  points,
  emptyMessage,
}: {
  points: readonly PricePoint[];
  emptyMessage: string | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hoverRaw, setHover] = useState(-1);
  const [fontsReady, setFontsReady] = useState(false);
  const hover = hoverRaw < points.length ? hoverRaw : -1;
  const layout = useMemo(() => layoutChart(points, size.width, size.height), [points, size]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(canvas);
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) setFontsReady(true);
    });
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!layout) {
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    draw(canvas, size.width, size.height, points, layout, hover);
  }, [layout, points, size, hover, fontsReady]);

  // Keep the tooltip inside the chart, above the point.
  useLayoutEffect(() => {
    const tip = tipRef.current;
    const dot = layout?.dots[hover];
    if (!tip || !dot) return;
    const width = tip.offsetWidth || 210;
    const height = tip.offsetHeight || 42;
    tip.style.left = Math.max(8, Math.min(size.width - width - 8, dot.x + 14)) + 'px';
    tip.style.top = Math.max(6, Math.min(size.height - height - 6, dot.y - height - 12)) + 'px';
  }, [layout, hover, size]);

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!layout) return;
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const first = layout.dots[0]!;
    const last = layout.dots[layout.dots.length - 1]!;
    if (x < first.x - 12 || x > last.x + 12) {
      setHover(-1);
      return;
    }
    let nearest = 0;
    let distance = Infinity;
    layout.dots.forEach((dot, i) => {
      const d = Math.abs(dot.x - x);
      if (d < distance) {
        distance = d;
        nearest = i;
      }
    });
    setHover(nearest);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (!points.length) return;
    const lastIndex = points.length - 1;
    const current = hover < 0 ? lastIndex : hover;
    const next =
      event.key === 'ArrowLeft'
        ? Math.max(0, current - 1)
        : event.key === 'ArrowRight'
          ? Math.min(lastIndex, current + 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? lastIndex
              : null;
    if (next === null) return;
    event.preventDefault();
    setHover(next);
  };

  const active = points[hover];
  return (
    <div className="relative h-[240px] sm:h-[300px]">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label="SMUS price history. Point at the line, or use the left and right arrow keys, to see the time and price of each trade."
        className="block size-full rounded-md"
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(-1)}
        onFocus={() => setHover(points.length - 1)}
        onBlur={() => setHover(-1)}
        onKeyDown={onKeyDown}
      />
      <div
        ref={tipRef}
        role="status"
        aria-live="polite"
        className={
          active
            ? 'pointer-events-none absolute rounded-md border border-line-strong bg-raised px-3 py-2 font-mono text-[12px] leading-snug whitespace-pre shadow-pop'
            : 'sr-only'
        }
      >
        {active ? `SB ${num(active.price, 6)}\n${longTime(active.createdAt)}` : ''}
      </div>
      {emptyMessage && (
        <div className="absolute inset-0 grid place-items-center text-sm text-muted">{emptyMessage}</div>
      )}
    </div>
  );
}
