/* Scrolling a view while a drag is held at its edge. */

export const EDGE_PX = 16;

/** Scroll speed in px/s for a pointer at `at` between `low` and `high`. The
    edge only pulls once the drag has headed for it, so picking up something
    that already sits there does not set the view off. */
export function pull(at: number, from: number, low: number, high: number): number {
  const speed = (depth: number) => Math.min(1200, 120 + depth * 14);
  if (at < low + EDGE_PX && at < from - 3) return -speed(low + EDGE_PX - at);
  if (at > high - EDGE_PX && at > from + 3) return speed(at - high + EDGE_PX);
  return 0;
}

export class AutoScroll {
  #frame = 0;
  // Unrounded travel: at low speeds a frame is worth less than a pixel.
  #owedX = 0;
  #owedY = 0;
  readonly #speed: () => { x: number; y: number };
  readonly #scroll: (dx: number, dy: number) => void;

  /** `speed` is asked every frame, in px/s; `scroll` gets whole pixels. */
  constructor(speed: () => { x: number; y: number }, scroll: (dx: number, dy: number) => void) {
    this.#speed = speed;
    this.#scroll = scroll;
  }
  start() {
    this.stop();
    this.#frame = requestAnimationFrame((now) => this.#step(now, now));
  }
  stop() {
    cancelAnimationFrame(this.#frame);
    this.#owedX = this.#owedY = 0;
  }
  #step(now: number, last: number) {
    this.#frame = requestAnimationFrame((next) => this.#step(next, now));
    const dt = Math.min(0.05, (now - last) / 1000);
    const { x, y } = this.#speed();
    this.#owedX = x ? this.#owedX + x * dt : 0;
    this.#owedY = y ? this.#owedY + y * dt : 0;
    const dx = Math.trunc(this.#owedX);
    const dy = Math.trunc(this.#owedY);
    if (!dx && !dy) return;
    this.#owedX -= dx;
    this.#owedY -= dy;
    this.#scroll(dx, dy);
  }
}
