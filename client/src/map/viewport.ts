import { MAP_HEIGHT, MAP_WIDTH } from './geometry';

export interface Size {
  readonly width: number;
  readonly height: number;
}
export interface Point {
  readonly x: number;
  readonly y: number;
}
/** Posição do canto do mapa em píxeis e `scale` em píxeis por unidade do mapa. */
export interface Viewport extends Point {
  readonly scale: number;
}

export const MAX_ZOOM = 12;

export function fitScale({ width, height }: Size): number {
  return Math.min(width / MAP_WIDTH, height / MAP_HEIGHT);
}

/** Limita o zoom e impede que o mapa saia do ecrã; se couber numa dimensão, fica centrado nela. */
export function clamp(view: Viewport, size: Size): Viewport {
  const fit = fitScale(size);
  const scale = Math.min(Math.max(view.scale, fit), fit * MAX_ZOOM);
  const axis = (offset: number, available: number, content: number) =>
    content <= available ? (available - content) / 2 : Math.min(0, Math.max(available - content, offset));
  return {
    scale,
    x: axis(view.x, size.width, MAP_WIDTH * scale),
    y: axis(view.y, size.height, MAP_HEIGHT * scale),
  };
}

export function fitToScreen(size: Size): Viewport {
  return clamp({ x: 0, y: 0, scale: 0 }, size);
}

export function pan(view: Viewport, dx: number, dy: number, size: Size): Viewport {
  return clamp({ ...view, x: view.x + dx, y: view.y + dy }, size);
}

/** Amplia mantendo fixo o ponto do mapa que está sob `at`. */
export function zoomAt(view: Viewport, factor: number, at: Point, size: Size): Viewport {
  const { scale } = clamp({ ...view, scale: view.scale * factor }, size);
  const ratio = scale / view.scale;
  return clamp({ scale, x: at.x - (at.x - view.x) * ratio, y: at.y - (at.y - view.y) * ratio }, size);
}

/** Gesto de dois dedos: amplia pela distância entre eles e acompanha o ponto médio. */
export function pinch(view: Viewport, before: readonly [Point, Point], after: readonly [Point, Point], size: Size): Viewport {
  const distance = ([a, b]: readonly [Point, Point]) => Math.hypot(a.x - b.x, a.y - b.y);
  const middle = ([a, b]: readonly [Point, Point]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const from = middle(before);
  const to = middle(after);
  const zoomed = zoomAt(view, distance(after) / Math.max(1, distance(before)), from, size);
  return pan(zoomed, to.x - from.x, to.y - from.y, size);
}

export function centerOn(point: Point, scale: number, size: Size): Viewport {
  return clamp({ scale, x: size.width / 2 - point.x * scale, y: size.height / 2 - point.y * scale }, size);
}
