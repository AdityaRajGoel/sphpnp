import { useEffect, useRef } from "react";

/** Points in the field; links form between points closer than LINK_PX. */
const POINTS = 46;
const LINK_PX = 150;
const CURSOR_LINK_PX = 190;
/** Pixels per frame at 30 fps: slow enough to read as ambient, not as movement to follow. */
const SPEED = 0.22;
const FRAME_MS = 1000 / 30;
const MAX_DPR = 2;

type Point = { x: number; y: number; vx: number; vy: number };

/**
 * A slow-drifting network of fine points and lines behind the home hero, in the spirit of
 * Vanta's NET effect without three.js: plain canvas 2D, a few KB. Lines reach toward the
 * cursor. HomeHero mounts it only on wide screens with a mouse when rich motion is allowed,
 * after the page is idle; it stops when off screen or when the tab is hidden.
 */
export default function HeroNetwork() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let points: Point[] = [];
    let cursor: { x: number; y: number } | null = null;
    let raf = 0;
    let last = 0;
    let onScreen = true;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      points = Array.from({ length: POINTS }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 2 * SPEED,
        vy: (Math.random() - 0.5) * 2 * SPEED,
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of points) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > width) p.vx = -p.vx;
        if (p.y < 0 || p.y > height) p.vy = -p.vy;
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        for (let j = i + 1; j < points.length; j++) {
          const b = points[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d > LINK_PX) continue;
          ctx.strokeStyle = `rgba(255,255,255,${(0.14 * (1 - d / LINK_PX)).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        if (cursor) {
          const d = Math.hypot(a.x - cursor.x, a.y - cursor.y);
          if (d < CURSOR_LINK_PX) {
            ctx.strokeStyle = `rgba(255,255,255,${(0.22 * (1 - d / CURSOR_LINK_PX)).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(cursor.x, cursor.y);
            ctx.stroke();
          }
        }
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(a.x - 1, a.y - 1, 2, 2);
      }
    };

    const loop = (now: number) => {
      raf = 0;
      if (!onScreen || document.hidden) return;
      if (now - last >= FRAME_MS) {
        last = now;
        draw();
      }
      raf = requestAnimationFrame(loop);
    };
    const start = () => { if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(loop); };

    const section = canvas.parentElement ?? canvas;
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      cursor = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onLeave = () => { cursor = null; };
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = Boolean(entry?.isIntersecting);
      start();
    });
    const resizer = new ResizeObserver(resize);

    resize();
    resizer.observe(canvas);
    visibility.observe(canvas);
    section.addEventListener("pointermove", onMove);
    section.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", start);
    start();

    return () => {
      cancelAnimationFrame(raf);
      resizer.disconnect();
      visibility.disconnect();
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", start);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
