// Masa görünümü: ıstakadaki taşları 3B sahnede tutar; seçme, sürükleyip yer değiştirme, dağıtma ve per açma animasyonları.
import { face as faceOf, type Tile } from '../game/tiles.ts';
import type { Run } from '../game/types.ts';
import { audio } from './audio.ts';
import { haptics } from './haptics.ts';
import type { Scene } from './scene.ts';
import { CELL } from './textures.ts';
import { TILE_H, type TileKit, type TileObj } from './tiles3d.ts';
import { ease, tween, wait } from './tween.ts';

const PITCH_X = 1.08;
const PITCH_Y = TILE_H + 0.14;
const COLS = 7;

export interface Table {
  /** Istakayı ekrana yansıtır; yeni taşlar desteden uçarak gelir. */
  sync(run: Run): Promise<void>;
  selected(): number[];
  clearSelection(): void;
  /** Verilen yuvalardaki taşları zıplatarak gösterir (öğretici ipucu); boş dizi durdurur. */
  hint(slots: number[]): void;
  /** İpucunu pencere açıkken bekletir (çizim döngüsü uyuyabilsin); kapanınca sürer. */
  pauseHint(on: boolean): void;
  sort(by: 'renk' | 'sayi'): void;
  /** Taşları sırayla masanın ortasına dizer. */
  toPlay(tiles: Tile[]): Promise<void>;
  bump(tile: Tile): void;
  /** Taşın ekrandaki yeri (CSS pikseli); efekt ve yazılar için. */
  screenOf(tile: Tile): { x: number; y: number };
  /** Ortadaki ya da verilen taşları masadan dışarı uçurur. */
  flyOut(tiles: Tile[]): Promise<void>;
  setInput(on: boolean): void;
  /** Bütün taşları kaldırır. */
  reset(): void;
  /** Menüdeki P-E-R taşları. */
  logo(show: boolean): void;
  showRack(show: boolean): void;
}

export function createTable(
  scene: Scene,
  kit: TileKit,
  zones: { rack: HTMLElement; play: HTMLElement; logo: HTMLElement },
  cb: { onSelect(slots: number[]): void; onRack(): void },
): Table {
  const objs = new Map<number, TileObj>();
  const tiles = new Map<number, Tile>();
  let run: Run | null = null;
  let sel: number[] = [];
  let input = false;
  let rackY = 0;
  let playY = 0;
  let hintSlots: number[] = [];
  let logoObjs: TileObj[] = [];
  let logoY = 0;
  let rackVisible = false;

  scene.onFrame(() => {
    for (const o of objs.values()) o.apply();
    for (const o of logoObjs) o.apply();
  });

  const zoneY = (el: HTMLElement): number => {
    const r = el.getBoundingClientRect();
    return scene.toWorld(0, r.top + r.height / 2).y;
  };

  const slotPos = (i: number): { x: number; y: number } => {
    const n = run?.rack.length ?? 14;
    const top = Math.ceil(n / 2);
    const row = i < top ? 0 : 1;
    const count = row === 0 ? top : n - top;
    const col = row === 0 ? i : i - top;
    return { x: (col - (count - 1) / 2) * PITCH_X, y: rackY + (row === 0 ? PITCH_Y / 2 : -PITCH_Y / 2) };
  };

  const rest = (i: number): { x: number; y: number; z: number; s: number; rx: number; ry: number; rz: number } => {
    const p = slotPos(i);
    const on = sel.includes(i);
    return { x: p.x, y: p.y + (on ? 0.2 : 0), z: on ? 0.24 : 0, s: on ? 1.05 : 1, rx: 0, ry: 0, rz: 0 };
  };

  const layout = (): void => {
    rackY = zoneY(zones.rack);
    playY = zoneY(zones.play);
    // Çekilen taşlar ıstakayı 7 sütundan geniş yapabilir.
    const cols = Math.max(COLS, Math.ceil((run?.rack.length ?? 0) / 2));
    if (rackVisible) scene.placeRack(0, rackY, cols * PITCH_X + 0.42, 2 * PITCH_Y + 0.34);
    else scene.placeRack(0, -100, 1, 1);
    if (run) run.rack.forEach((t, i) => t && objs.get(t.id) && Object.assign(objs.get(t.id)!.pose, rest(i)));
    const y = zoneY(zones.logo);
    if (y !== logoY) for (const o of logoObjs) tween(o.pose, { y }, 180);
    logoY = y;
    scene.render();
  };
  scene.onResize(layout);
  // iOS güvenli alan payını ilk çizimden sonra verir; pencere boyutu değişmeden bölgeler kayar.
  new ResizeObserver(layout).observe(zones.play);

  const settle = (i: number, dur = 160): void => {
    const t = run?.rack[i];
    const o = t && objs.get(t.id);
    if (o) tween(o.pose, rest(i), dur, { ease: ease.back });
  };

  const slotAt = (wx: number, wy: number, pad = 0): number => {
    if (!run) return -1;
    for (let i = 0; i < run.rack.length; i++) {
      const p = slotPos(i);
      if (Math.abs(wx - p.x) <= PITCH_X / 2 + pad && Math.abs(wy - p.y) <= PITCH_Y / 2 + pad) return i;
    }
    return -1;
  };

  // --- dokunma: kısa dokunuş seçer, sürükleme iki yuvanın taşını değiştirir ---
  let drag: { slot: number; px: number; py: number; lx: number; moved: boolean; id: number } | null = null;
  const cv = scene.renderer.domElement;
  cv.addEventListener('pointerdown', (e) => {
    if (!input || !run || drag) return;
    const w = scene.toWorld(e.clientX, e.clientY);
    const slot = slotAt(w.x, w.y);
    if (slot < 0 || !run.rack[slot]) return;
    drag = { slot, px: e.clientX, py: e.clientY, lx: e.clientX, moved: false, id: e.pointerId };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || !run) return;
    const o = objs.get(run.rack[drag.slot]!.id)!;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.px, e.clientY - drag.py) < 10) return;
      drag.moved = true;
      stopHint();
      audio.lift();
      tween(o.pose, { z: 0.85, s: 1.14 }, 120);
    }
    const w = scene.toWorld(e.clientX, e.clientY);
    o.pose.x = w.x;
    o.pose.y = w.y + 0.55;
    // Taş, gidiş yönüne doğru hafifçe yatar.
    const vx = e.clientX - drag.lx;
    drag.lx = e.clientX;
    o.pose.ry += (Math.max(-0.4, Math.min(0.4, vx * 0.03)) - o.pose.ry) * 0.35;
    scene.render();
  });
  const up = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.id || !run) return;
    const d = drag;
    drag = null;
    if (!d.moved) {
      toggle(d.slot);
      return;
    }
    const w = scene.toWorld(e.clientX, e.clientY);
    const target = slotAt(w.x, w.y + 0.55, 0.3);
    if (target >= 0 && target !== d.slot) {
      const r = run.rack;
      [r[d.slot], r[target]] = [r[target]!, r[d.slot]!];
      sel = sel.map((s) => (s === d.slot ? target : s === target ? d.slot : s));
      audio.tap();
      haptics.light();
      settle(target, 220);
      cb.onRack();
      cb.onSelect(sel);
    }
    settle(d.slot, 220);
  };
  cv.addEventListener('pointerup', up);
  // İptal (kaydırma, sistem hareketi) seçmez, yer değiştirmez; taş yalnız yerine oturur.
  cv.addEventListener('pointercancel', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const slot = drag.slot;
    drag = null;
    settle(slot, 220);
  });

  const toggle = (slot: number): void => {
    stopHint();
    sel = sel.includes(slot) ? sel.filter((s) => s !== slot) : [...sel, slot];
    audio.tap();
    haptics.light();
    settle(slot);
    cb.onSelect(sel);
  };

  // --- ipucu: taşlar sırayla zıplar ---
  let hintGen = 0;
  let hintPaused = false;
  const stopHint = (): void => {
    hintGen++;
    hintSlots = [];
  };
  const hintLoop = async (gen: number): Promise<void> => {
    while (gen === hintGen && hintSlots.length) {
      if (!hintPaused)
        hintSlots.forEach((s, k) => {
          const t = run?.rack[s];
          const o = t && objs.get(t.id);
          if (!o || sel.includes(s)) return;
          tween(o.pose, { z: 0.3 }, 170, { delay: k * 90, done: () => gen === hintGen && tween(o.pose, { z: 0 }, 260, { ease: ease.inOut }) });
        });
      // Duvar saatiyle bekle: animasyon saati (wait) çizim döngüsünü sıçramalar arasında da uyanık tutardı.
      await new Promise((done) => setTimeout(done, 1500));
    }
  };

  const off = (side: 1 | -1): { x: number; y: number } => ({ x: side * (window.innerWidth / scene.unit / 2 + 1.6), y: playY + 0.6 });

  return {
    async sync(r) {
      run = r;
      layout();
      const keep = new Set<number>();
      let k = 0;
      r.rack.forEach((t, i) => {
        if (!t) return;
        keep.add(t.id);
        tiles.set(t.id, t);
        let o = objs.get(t.id);
        const to = rest(i);
        if (!o) {
          o = kit.make(t);
          objs.set(t.id, o);
          const from = off(1);
          Object.assign(o.pose, { x: from.x, y: from.y, z: 1.4, rz: -0.9, s: 1 });
          const n = k++;
          tween(o.pose, to, 340, { delay: n * 42, done: () => audio.place(i) });
        } else tween(o.pose, to, 200);
        kit.mark(o, t, r.okey);
        o.pose.a = faceOf(t, r.okey).c === r.rule.deadColor && !t.fake ? 0.28 : 1;
      });
      for (const [id, o] of objs)
        if (!keep.has(id)) {
          kit.remove(o);
          objs.delete(id);
          tiles.delete(id);
        }
      sel = sel.filter((s) => r.rack[s]);
      cb.onSelect(sel);
      if (k) await wait(340 + k * 42);
    },
    selected: () => [...sel],
    clearSelection() {
      const old = sel;
      sel = [];
      old.forEach((s) => settle(s));
      cb.onSelect(sel);
    },
    hint(slots) {
      stopHint();
      hintPaused = false;
      hintSlots = slots;
      if (slots.length) void hintLoop(hintGen);
    },
    pauseHint(on) {
      hintPaused = on;
    },
    sort(by) {
      if (!run) return;
      const key = (t: Tile): number => {
        const f = t.fake ? { c: 9, n: 99 } : t;
        return by === 'renk' ? f.c * 100 + f.n : f.n * 10 + f.c;
      };
      const chosen = new Set(sel.map((s) => run!.rack[s]!.id));
      const hinted = hintSlots.map((s) => run!.rack[s]?.id);
      const sorted = run.rack.filter((t): t is Tile => !!t).sort((a, b) => key(a) - key(b));
      for (let i = 0; i < run.rack.length; i++) run.rack[i] = sorted[i] ?? null;
      sel = run.rack.flatMap((t, i) => (t && chosen.has(t.id) ? [i] : []));
      // İpucu da taşlarla birlikte yeni yerlerine taşınır.
      hintSlots = hinted.map((id) => run!.rack.findIndex((t) => t?.id === id)).filter((i) => i >= 0);
      run.rack.forEach((t, i) => t && tween(objs.get(t.id)!.pose, rest(i), 260, { delay: i * 12, ease: ease.inOut }));
      audio.shuffle();
      cb.onRack();
      cb.onSelect(sel);
    },
    async toPlay(list) {
      stopHint();
      sel = [];
      const n = list.length;
      const s = Math.min(1.18, (window.innerWidth / scene.unit - 0.5) / (n * PITCH_X));
      list.forEach((t, i) => {
        const o = objs.get(t.id)!;
        const x = (i - (n - 1) / 2) * PITCH_X * s;
        tween(o.pose, { x, y: playY, s, rx: 0, ry: 0, rz: 0 }, 300, { delay: i * 60, ease: ease.inOut });
        tween(o.pose, { z: 1 }, 150, { delay: i * 60, done: () => tween(o.pose, { z: 0 }, 150, { ease: ease.in, done: () => (audio.place(i), haptics.light()) }) });
      });
      await wait(300 + n * 60);
    },
    bump(t) {
      const o = objs.get(t.id);
      if (!o) return;
      const s = o.pose.s;
      tween(o.pose, { z: 0.42, s: s * 1.12 }, 80, { done: () => tween(o.pose, { z: 0, s }, 170, { ease: ease.back }) });
    },
    screenOf(t) {
      const o = objs.get(t.id);
      return o ? scene.toScreen(o.pose.x, o.pose.y, o.pose.z + 0.3) : { x: 0, y: 0 };
    },
    async flyOut(list) {
      stopHint();
      sel = [];
      const to = off(-1);
      list.forEach((t, i) => {
        const o = objs.get(t.id);
        if (!o) return;
        tween(o.pose, { x: to.x, y: to.y + i * 0.2, z: 1.2, rz: 1.1 }, 300, {
          delay: i * 28,
          ease: ease.in,
          done: () => {
            kit.remove(o);
            objs.delete(t.id);
            tiles.delete(t.id);
          },
        });
      });
      await wait(300 + list.length * 28);
    },
    setInput(on) {
      input = on;
    },
    reset() {
      stopHint();
      for (const o of objs.values()) kit.remove(o);
      objs.clear();
      tiles.clear();
      sel = [];
      run = null;
      scene.render();
    },
    logo(show) {
      for (const o of logoObjs) kit.remove(o);
      logoObjs = [];
      if (show) {
        const y = (logoY = zoneY(zones.logo));
        logoObjs = [0, 1, 2].map((k) => {
          const o = kit.make(CELL.letters + k);
          const x = (k - 1) * 1.62;
          Object.assign(o.pose, { x, y: y + 5, z: 2.5, s: 1.5, rz: (k - 1) * 0.5 });
          tween(o.pose, { y, z: 0, rz: (k - 1) * -0.07 }, 520, { delay: 120 + k * 110, ease: ease.back, done: () => audio.place(k * 3) });
          return o;
        });
      }
      scene.render();
    },
    showRack(show) {
      rackVisible = show;
      layout();
    },
  };
}
