// Titreşim: yerelde @capacitor/haptics, tarayıcıda navigator.vibrate, yoksa hiçbir şey.
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

let enabled = true;
let lastTick = 0;
const native = (() => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
})();

// Senkron hata da promise reddi de yutulur.
function run(nativeCall: () => Promise<unknown>, pattern: number | number[]): void {
  if (!enabled) return;
  try {
    if (native) void nativeCall().catch(() => {});
    else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    /* yut */
  }
}

const impact = (style: ImpactStyle) => () => Haptics.impact({ style });

export const haptics = {
  setEnabled(on: boolean): void {
    enabled = on;
  },
  light(): void {
    run(impact(ImpactStyle.Light), 8);
  },
  medium(): void {
    run(impact(ImpactStyle.Medium), 16);
  },
  heavy(): void {
    run(impact(ImpactStyle.Heavy), 30);
  },
  success(): void {
    run(() => Haptics.notification({ type: NotificationType.Success }), [14, 50, 22]);
  },
  error(): void {
    run(() => Haptics.notification({ type: NotificationType.Error }), [28, 40, 28]);
  },
  tick(): void {
    // Saniyede en çok ~12 kez.
    const t = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (t - lastTick < 83) return;
    lastTick = t;
    run(impact(ImpactStyle.Light), 4);
  },
};
