// Açılış: profili yükle, sahneyi ve ekranları kur, menüyü göster.
import '@fontsource-variable/rubik';
import './ui/styles.css';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { bestSlots } from './game/hint.ts';
import { newRun } from './game/run.ts';
import { deviceLang, setLang } from './i18n/index.ts';
import { DAILY_POOL, startDaily } from './meta/daily.ts';
import { onRunEnd, startPool } from './meta/progress.ts';
import { loadProfile, loadRun, type MetaRun, saveProfile, saveRun } from './meta/save.ts';
import { equippedNow, TestBilling } from './meta/store.ts';
import type { App } from './ui/app.ts';
import { audio } from './ui/audio.ts';
import { q } from './ui/dom.ts';
import { createFx } from './ui/fx.ts';
import { createGame } from './ui/game.ts';
import { haptics } from './ui/haptics.ts';
import { createMenu } from './ui/menu.ts';
import { createScene } from './ui/scene.ts';
import { createTable } from './ui/table.ts';
import { loadSkinImages } from './ui/textures.ts';
import { createTileKit } from './ui/tiles3d.ts';

async function boot(): Promise<void> {
  const profile = loadProfile();
  if (!profile.firstSeen) {
    profile.firstSeen = Date.now();
    profile.settings.lang = deviceLang();
    saveProfile(profile);
  }
  setLang(profile.settings.lang);
  // Taş yüzleri tuvale Rubik ile çizilir; yazı tipi gelmeden atlas üretilmemeli.
  await document.fonts.load('800 64px "Rubik Variable"').catch(() => {});
  // Desenli taş setlerinin resimleri: dokular senkron çizildiği için önce yüklenir.
  await loadSkinImages();

  const ui = document.getElementById('ui')!;
  const scene = createScene(document.getElementById('gl') as HTMLCanvasElement);
  const eq = equippedNow(profile, Date.now());
  const kit = createTileKit(scene.three, eq.tas);
  scene.setCloth(eq.ortu);
  scene.setRack(eq.tas);
  let skin = eq;

  const app: App = {
    ui,
    scene,
    kit,
    table: null!,
    fx: createFx(document.body),
    profile,
    billing: import.meta.env.DEV ? new TestBilling() : null,
    run: null,
    onSelect: () => {},
    onRack: () => {},
    openHowTo: () => {},
    saveProfile: () => saveProfile(profile),
    applySettings() {
      audio.setEnabled(profile.settings.sound);
      haptics.setEnabled(profile.settings.haptics);
      const now = equippedNow(profile, Date.now());
      if (now.tas !== skin.tas) {
        kit.setSkin(now.tas);
        scene.setRack(now.tas);
      }
      if (now.ortu !== skin.ortu) scene.setCloth(now.ortu);
      skin = now;
      scene.render();
    },
    showMenu() {
      game.root.classList.remove('on');
      menu.root.classList.add('on');
      menu.enter();
    },
    startRun(kind) {
      let run: MetaRun | null = null;
      // Yeni ya da günlük tur kayıtlı turun üstüne yazılır: eskisi terk edilmiş (kaybedilmiş) sayılır.
      const old = kind === 'devam' ? null : loadRun();
      if (kind === 'devam') run = loadRun();
      else if (kind === 'gunluk') {
        const d = startDaily(profile, Date.now());
        if (!d) return;
        run = newRun(d.seed, [...DAILY_POOL], d.day);
      }
      if (!run) {
        // Her masanın açılış ıstakasında bir per vardır (startTable); öğretici onu gösterir.
        run = newRun((Math.random() * 2 ** 31) | 0, startPool(profile), undefined, kind === 'sureli');
      }
      if (old) onRunEnd(profile, old, false, Date.now());
      saveRun(run);
      saveProfile(profile);
      menu.root.classList.remove('on');
      game.root.classList.add('on');
      app.table.logo(false);
      game.enter(run);
    },
  };

  const game = createGame(app);
  const menu = createMenu(app);
  ui.append(menu.root, game.root);
  app.table = createTable(
    scene,
    kit,
    { rack: q(game.root, '.zone-rack'), play: q(game.root, '.zone-play'), logo: q(menu.root, '.zone-logo') },
    { onSelect: (s) => app.onSelect(s), onRack: () => app.onRack() },
  );
  app.applySettings();
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  // Android geri tuşu: açık pencereyi kapat, oyundaysa duraklat, menüdeyse uygulamayı küçült.
  if (Capacitor.isNativePlatform())
    void NativeApp.addListener('backButton', () => {
      const top = [...ui.querySelectorAll<HTMLElement>('.sheet.on')].pop();
      if (top) top.querySelector<HTMLElement>('[data-a=close]')?.click();
      else if (game.root.classList.contains('on')) q(game.root, '[data-a=pause]').click();
      else void NativeApp.minimizeApp();
    });

  if (import.meta.env.DEV || import.meta.env.VITE_E2E) Object.assign(window, { __per: { app, frameMs: () => scene.frameMs(), hintSlots: (run: MetaRun) => bestSlots(run) } });
  app.showMenu();
}

void boot();
