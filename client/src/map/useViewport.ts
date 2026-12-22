import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { centerOn, clamp, fitScale, fitToScreen, pan, pinch, zoomAt, type Point, type Size, type Viewport } from './viewport';

const DRAG_THRESHOLD_PX = 5;
const KEY_PAN_PX = 60;
const BUTTON_ZOOM = 1.5;
const FOCUS_ZOOM = 3;

/** Zoom, arrasto e gestos sobre um <svg>, por rato, toque, caneta ou teclado. */
export function useViewport() {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<Viewport>({ x: 0, y: 0, scale: 1 });
  const pointers = useRef(new Map<number, Point>());
  const dragStart = useRef<Point | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    const svg = ref.current!;
    let previous: Size | null = null;
    const observer = new ResizeObserver(() => {
      const next = { width: svg.clientWidth, height: svg.clientHeight };
      if (!next.width || !next.height) return;
      const before = previous;
      previous = next;
      setSize(next);
      setView((v) => {
        if (!before) return fitToScreen(next);
        // Mantém o zoom relativo e o centro ao rodar ou redimensionar o ecrã.
        const center = { x: (before.width / 2 - v.x) / v.scale, y: (before.height / 2 - v.y) / v.scale };
        return centerOn(center, (v.scale / fitScale(before)) * fitScale(next), next);
      });
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!size) return;
    const svg = ref.current!;
    // Registado à mão porque o React usa listeners passivos, que não podem impedir o scroll da página.
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
      const at = localPoint(svg, event);
      setView((v) => zoomAt(v, Math.exp(-delta * 0.0015), at, size));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [size]);

  const update = (change: (view: Viewport, size: Size) => Viewport) => {
    if (size) setView((v) => change(v, size));
  };
  const zoomBy = (factor: number) =>
    update((v, s) => zoomAt(v, factor, { x: s.width / 2, y: s.height / 2 }, s));

  const releasePointer = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId);
    dragStart.current = null;
  };

  const handlers = {
    onPointerDown(event: PointerEvent<SVGSVGElement>) {
      if (event.button !== 0) return;
      const point = localPoint(event.currentTarget, event);
      if (pointers.current.size === 0) {
        dragged.current = false;
        dragStart.current = point;
      }
      pointers.current.set(event.pointerId, point);
    },
    onPointerMove(event: PointerEvent<SVGSVGElement>) {
      const previous = pointers.current.get(event.pointerId);
      if (!previous) return;
      const point = localPoint(event.currentTarget, event);
      const others = [...pointers.current].filter(([id]) => id !== event.pointerId).map(([, p]) => p);

      if (!dragged.current) {
        const start = dragStart.current ?? previous;
        if (others.length === 0 && Math.hypot(point.x - start.x, point.y - start.y) < DRAG_THRESHOLD_PX) return;
        dragged.current = true;
      }
      // Capturar só depois de haver arrasto: antes disso impediria o clique no território.
      event.currentTarget.setPointerCapture(event.pointerId);
      pointers.current.set(event.pointerId, point);
      const other = others[0];
      update((v, s) =>
        other ? pinch(v, [previous, other], [point, other], s) : pan(v, point.x - previous.x, point.y - previous.y, s),
      );
    },
    onPointerUp: releasePointer,
    onPointerCancel: releasePointer,
    onPointerLeave(event: PointerEvent<SVGSVGElement>) {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) releasePointer(event);
    },
    onClickCapture(event: MouseEvent) {
      // O clique que termina um arrasto não seleciona nada (detail 0: ativação por teclado).
      if (dragged.current && event.detail !== 0) event.stopPropagation();
    },
    onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const pans: Record<string, [number, number]> = {
        ArrowLeft: [KEY_PAN_PX, 0],
        ArrowRight: [-KEY_PAN_PX, 0],
        ArrowUp: [0, KEY_PAN_PX],
        ArrowDown: [0, -KEY_PAN_PX],
      };
      const move = pans[event.key];
      if (move) update((v, s) => pan(v, move[0], move[1], s));
      else if (event.key === '+' || event.key === '=') zoomBy(BUTTON_ZOOM);
      else if (event.key === '-') zoomBy(1 / BUTTON_ZOOM);
      else if (event.key === '0') update((_, s) => fitToScreen(s));
      else return;
      event.preventDefault();
    },
  };

  return {
    ref,
    handlers,
    view: size ? clamp(view, size) : view,
    zoom: size ? view.scale / fitScale(size) : 1,
    zoomIn: () => zoomBy(BUTTON_ZOOM),
    zoomOut: () => zoomBy(1 / BUTTON_ZOOM),
    reset: () => update((_, s) => fitToScreen(s)),
    focus: (point: Point) => update((v, s) => centerOn(point, Math.max(v.scale, fitScale(s) * FOCUS_ZOOM), s)),
  };
}

function localPoint(element: Element, event: { clientX: number; clientY: number }): Point {
  const box = element.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}
