// Küçük animasyon motoru: sayısal alanları zamanla hedefe götürür. Sahne, yalnız canlı animasyon varken kare çizer.
export type Ease = (t: number) => number;
export const ease = {
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t * t * t,
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  /** Hedefi hafif aşıp geri gelir. */
  back: (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
} satisfies Record<string, Ease>;

interface Tw {
  o: Record<string, number>;
  keys: string[];
  from: number[];
  to: number[];
  t: number;
  dur: number;
  delay: number;
  ease: Ease;
  done?: () => void;
}

const tws: Tw[] = [];
let wake: () => void = () => {};
let scale = 1;

/** Sahne döngüsünü uyandıran işlev (scene.ts verir). */
export const setWake = (fn: () => void): void => void (wake = fn);
/** Puan sayımını hızlandırmak için zaman çarpanı. */
export const setTimeScale = (s: number): void => void (scale = s);
export const active = (): boolean => tws.length > 0;

export function tween<T extends object>(
  obj: T,
  to: Partial<Record<keyof T, number>>,
  dur: number,
  opt: { delay?: number; ease?: Ease; done?: () => void } = {},
): void {
  const o = obj as Record<string, number>;
  const keys = Object.keys(to);
  // Aynı alanı süren eski animasyon o alanı bırakır.
  for (const w of tws) {
    if (w.o !== o || !w.keys.some((k) => keys.includes(k))) continue;
    const keep = w.keys.map((k) => !keys.includes(k));
    w.to = w.to.filter((_, i) => keep[i]);
    w.from = w.from.filter((_, i) => keep[i]);
    w.keys = w.keys.filter((_, i) => keep[i]);
  }
  tws.push({ o, keys, from: [], to: keys.map((k) => (to as Record<string, number>)[k]!), t: 0, dur: Math.max(1, dur), delay: opt.delay ?? 0, ease: opt.ease ?? ease.out, done: opt.done });
  wake();
}

/** Animasyon saatiyle bekler (hızlandırmadan etkilenir, döngüyü canlı tutar). */
export const wait = (ms: number): Promise<void> => new Promise((done) => tween({ _: 0 }, { _: 1 }, ms, { done }));

/** Bir kare ilerletir (dt milisaniye). */
export function advance(dt: number): void {
  dt *= scale;
  for (let i = tws.length - 1; i >= 0; i--) {
    const w = tws[i]!;
    if (w.delay > 0) {
      w.delay -= dt;
      if (w.delay > 0) continue;
    }
    if (w.from.length === 0 && w.keys.length) w.from = w.keys.map((k) => w.o[k] ?? 0);
    w.t = Math.min(1, w.t + dt / w.dur);
    const e = w.ease(w.t);
    for (let k = 0; k < w.keys.length; k++) w.o[w.keys[k]!] = w.from[k]! + (w.to[k]! - w.from[k]!) * e;
    if (w.t >= 1) {
      tws.splice(i, 1);
      w.done?.();
    }
  }
}
