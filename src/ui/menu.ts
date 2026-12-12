// Ana menü ve ondan açılan pencereler: görevler, günlük masa, defter, mağaza, ayarlar, nasıl oynanır.
import { CFG } from '../game/config.ts';
import { MUDAVIMLER } from '../game/mudavimler.ts';
import { fmt, getLang, t } from '../i18n/index.ts';
import { COSMETICS, cosmeticById, type Cosmetic } from '../meta/catalog.ts';
import { canPlayDaily, currentStreak, grantWeeklyFreeze } from '../meta/daily.ts';
import { claimQuest, ensureQuests, QUESTS } from '../meta/quests.ts';
import { loadRun } from '../meta/save.ts';
import { buyWithLokum, canEquip, equip, equippedNow, purchase, uyelikActive, visibleProducts } from '../meta/store.ts';
import type { App } from './app.ts';
import { audio } from './audio.ts';
import { actions, el, q, sheet } from './dom.ts';
import { haptics } from './haptics.ts';
import { icon } from './icons.ts';
import { emblem, miniTile, mudDesc, mudName, price } from './parts.ts';
import { CLOTHS, rackPreview, SKINS } from './textures.ts';

declare const __VERSION__: string;

export interface Menu {
  root: HTMLElement;
  enter(): void;
}

export function createMenu(app: App): Menu {
  const p = app.profile;
  const root = el(`
    <div class="screen menu">
      <header class="top"><div class="pill streak"></div><span class="grow"></span><button class="pill lokum" data-a="magaza"></button></header>
      <div class="zone-logo"></div>
      <div class="mid"></div>
      <nav class="nav"></nav>
    </div>`);
  const $mid = q(root, '.mid');

  function draw(): void {
    const now = Date.now();
    ensureQuests(p, now);
    grantWeeklyFreeze(p, now);
    const run = loadRun();
    const streak = currentStreak(p, now);
    q(root, '.streak').innerHTML = `${icon('flame', 18)}<b>${t('menu.seri', streak)}</b>`;
    // Lokum sayacı mağazaya açılır: "+" harcanacak/alınacak bir şey olduğunu söyler.
    q(root, '.lokum').innerHTML = `${icon('cube', 18)}<b>${fmt(p.lokum)}</b><span class="arti">+</span>`;
    const daily = canPlayDaily(p, now);
    const dbl = uyelikActive(p, now) ? 2 : 1;
    const gorevBitti = p.quests.items.filter((it) => it.done).length;
    $mid.innerHTML = `
      <div class="stack">
        ${
          run
            ? `<button class="btn pri big" data-a="devam">${icon('play', 24)}<span class="lbl">${t('menu.devam')}<small>${t('hud.kat', run.kat + 1, CFG.katlar)} · ${t(`masa.${run.masa}`)}</small></span></button>`
            : ''
        }
        <button class="btn ${run ? 'yeni' : 'pri big'}" data-a="yeni">${run ? icon('arrows-clockwise', 20) : icon('play', 24)}<span class="lbl">${t('menu.yeni')}</span></button>
      </div>
      <div class="modlar">
        <button class="mod" data-a="sureli">
          <span class="rozet">${icon('hourglass', 26)}</span>
          <b>${t('menu.sureli')}</b>
          <span class="etiket">${t('menu.saniye', CFG.sure.ms / 1000)}</span>
        </button>
        <button class="mod ${daily ? '' : 'bitti'}" data-a="gunluk" ${daily ? '' : 'disabled'}>
          <span class="rozet">${icon('calendar-check', 26)}</span>
          <b>${t('menu.gunluk')}</b>
          <span class="etiket">${daily ? t('menu.bugun') : `${icon('check', 13)} ${fmt(p.daily.bestScore)}`}</span>
        </button>
      </div>
      <div class="quests">
        <div class="q-head"><h3>${t('menu.gorevler')}</h3><span class="sayac">${gorevBitti}/${p.quests.items.length}</span></div>
        ${p.quests.items
          .map((it) => {
            const def = QUESTS.find((d) => d.id === it.id)!;
            const k = Math.min(1, it.progress / def.target);
            const odul = `<span class="odul">${icon('cube', 14)}${def.reward * dbl}</span>`;
            return `<div class="quest ${it.claimed ? 'done' : it.done ? 'hazir' : ''}">
              <div class="body">${t(`quest.${it.id}`)}
                <div class="q-bar"><div class="bar"><i style="transform:scaleX(${k})"></i></div><span>${Math.min(it.progress, def.target)}/${def.target}</span></div>
              </div>
              ${
                it.claimed
                  ? `<span class="tamam">${icon('check', 18)}</span>`
                  : it.done
                    ? `<button class="btn sm ok" data-a="claim" data-id="${it.id}">${t('menu.al', def.reward * dbl)}</button>`
                    : odul
              }
            </div>`;
          })
          .join('')}
      </div>`;
    q(root, '.nav').innerHTML = `
      <button class="karo" data-a="defter">${icon('books', 22)}${t('menu.koleksiyon')}</button>
      <button class="karo" data-a="magaza">${icon('storefront', 22)}${t('menu.magaza')}</button>
      <button class="karo" data-a="ayarlar">${icon('gear', 22)}${t('menu.ayarlar')}</button>`;
  }

  /** Kayıtlı tur varsa üstüne yazmadan önce sorar. */
  function confirmNew(kind: 'yeni' | 'gunluk' | 'sureli'): void {
    if (!loadRun()) return app.startRun(kind);
    const s = sheet(
      app.ui,
      `<p style="font-size:17px;font-weight:600;line-height:1.35">${t('menu.yeniOnay')}</p>
       <div class="stack"><button class="btn pri" data-a="yes">${t('menu.evet')}</button><button class="btn" data-a="close">${t('menu.vazgec')}</button></div>`,
      { yes: () => (s.close(), app.startRun(kind)) },
      'center',
    );
  }

  function defter(): void {
    const open = MUDAVIMLER.filter((m) => p.unlocked.includes(m.id));
    sheet(
      app.ui,
      `<div class="sh-head"><h2>${t('defter.baslik')}</h2><span class="note">${t('defter.sayi', open.length, MUDAVIMLER.length)}</span><button class="icon-btn" data-a="close">${icon('x', 20)}</button></div>
       <h3>${t('defter.rekor')}</h3>
       <div class="lines">
         <div><span>${t('defter.enIyiEl')}</span><b>${fmt(p.best.hand)}</b></div>
         <div><span>${t('defter.enIyiKat')}</span><b>${p.best.kat}/${CFG.katlar}</b></div>
         <div><span>${t('defter.enUzunSeri')}</span><b>${p.best.longestSeri}</b></div>
         <div><span>${t('defter.kazanma')}</span><b>${p.best.wins}/${p.best.runs}</b></div>
       </div>
       <h3>${t('dukkan.mudavim')}</h3>
       ${MUDAVIMLER.map((m) =>
         p.unlocked.includes(m.id)
           ? `<div class="card">${emblem(m.id, true)}<div class="body"><b>${mudName(m.id)}</b><span>${mudDesc(m.id)}</span></div></div>`
           : `<div class="card locked"><span class="emb lg">${icon('lock', 26)}</span><div class="body"><b>${t('defter.kilitli')}</b><span>${t(`unlock.${m.id}`)}</span></div></div>`,
       ).join('')}`,
      {},
      'full',
    );
  }

  function magaza(): void {
    const s = sheet(app.ui, '', {}, 'full');
    const panel = q(s.root, '.panel');
    const swatch = (c: Cosmetic): string => {
      if (c.kind === 'ortu') {
        const [hi, lo] = CLOTHS[c.id] ?? CLOTHS['ortu.cuha']!;
        return `<span class="swatch" style="background:radial-gradient(circle at 40% 30%, ${hi}, ${lo})"></span>`;
      }
      const sk = SKINS[c.id] ?? SKINS['tas.fildisi']!;
      // Desenli sette önizlemenin arkasında setin ıstakası görünür.
      const bg = sk.rack ? `url(${rackPreview(c.id)}) center/cover` : 'rgba(255,255,255,.06)';
      return `<span class="swatch" style="background:${bg}"><span class="mt" style="background:linear-gradient(${sk.body[0]},${sk.body[1]});color:${sk.ink[0]};box-shadow:0 2px 0 ${sk.body[2]}">7</span></span>`;
    };
    const draw = (): void => {
      const now = Date.now();
      const eq = equippedNow(p, now);
      const left = Math.ceil((p.uyelikBitis - now) / 864e5);
      const row = (c: Cosmetic): string => {
        const on = eq[c.kind] === c.id;
        const can = canEquip(p, c.id, now);
        const btn = on
          ? `<button class="btn sm" disabled>${icon('check', 16)} ${t('magaza.kusanili')}</button>`
          : can
            ? `<button class="btn sm pri" data-a="equip" data-id="${c.id}">${t('magaza.kusan')}</button>`
            : (c.tl && app.billing ? `<button class="btn sm ok price" data-a="buy" data-id="p.${c.id}">${price(c.tl, c.usd ?? 0.99)}</button>` : '') +
              (c.lokum ? `<button class="btn sm ok" data-a="lokum" data-id="${c.id}" ${p.lokum < c.lokum ? 'disabled' : ''}>${icon('cube', 16)} ${fmt(c.lokum)}</button>` : '');
        const sub = [can ? '' : c.destekci ? t('magaza.destekciOzel') : c.tl && !app.billing ? price(c.tl, c.usd ?? 0.99) : '', SKINS[c.id]?.rack ? t('magaza.desenli') : ''].filter(Boolean).join(' · ');
        return `<div class="card">${swatch(c)}<div class="body"><b>${t(`cos.${c.id}`)}</b>${sub ? `<span>${sub}</span>` : ''}</div>${btn}</div>`;
      };
      panel.innerHTML = `
        <div class="sh-head"><h2>${t('magaza.baslik')}</h2><div class="pill lokum">${icon('cube', 18)}<b>${fmt(p.lokum)}</b></div><button class="icon-btn" data-a="close">${icon('x', 20)}</button></div>
        <p class="note">${t('magaza.not')}${left > 0 ? ` ${t('magaza.uyelikVar', left)}` : ''}</p>
        <h3>${t('magaza.teklif')}</h3>
        ${visibleProducts(p, now)
          .filter((pr) => !cosmeticById(pr.id.slice(2))) // tek kozmetikler aşağıdaki satırlarda satılır
          .map(
            (pr) => `<div class="card"><span class="swatch" style="background:linear-gradient(#ffd166,#f4b93b);color:#3a2500">${icon(pr.tur === 'sureli' ? 'coffee' : pr.id === 'p.destekci' ? 'medal' : 'gift', 28)}</span>
              <div class="body"><b>${t(`prod.${pr.id}`)}</b><span>${t(`prod.${pr.id}.ne`)}</span></div>
              <button class="btn sm ok price" data-a="buy" data-id="${pr.id}" ${app.billing ? '' : 'disabled'}>${app.billing ? price(pr.tl, pr.usd) : t('magaza.yakinda')}</button></div>`,
          )
          .join('')}
        ${app.billing ? `<p class="note">${t('magaza.test')}</p>` : ''}
        <h3>${t('magaza.tas')}</h3>${COSMETICS.filter((c) => c.kind === 'tas').map(row).join('')}
        <h3>${t('magaza.ortu')}</h3>${COSMETICS.filter((c) => c.kind === 'ortu').map(row).join('')}`;
    };
    const done = (): void => {
      audio.buy();
      haptics.medium();
      app.saveProfile();
      app.applySettings();
      draw();
      menuDraw();
    };
    actions(s.root, {
      equip: (b) => equip(p, b.dataset.id!, Date.now()) && done(),
      lokum: (b) => buyWithLokum(p, b.dataset.id!) && (equip(p, b.dataset.id!, Date.now()), done()),
      buy: (b) => app.billing && void purchase(app.billing, p, b.dataset.id!, Date.now()).then((ok) => ok && done()),
    });
    draw();
  }

  function ayarlar(): void {
    const s = sheet(app.ui, '', {});
    const panel = q(s.root, '.panel');
    const draw = (): void => {
      const st = p.settings;
      panel.innerHTML = `
        <div class="sh-head"><h2>${t('ayar.baslik')}</h2><button class="icon-btn" data-a="close">${icon('x', 20)}</button></div>
        <button class="toggle ${st.sound ? 'on' : ''}" data-a="sound"><span>${icon('speaker-high', 20)} ${t('ayar.ses')}</span><span class="sw"></span></button>
        <button class="toggle ${st.haptics ? 'on' : ''}" data-a="haptics"><span>${icon('vibrate', 20)} ${t('ayar.titresim')}</span><span class="sw"></span></button>
        <button class="toggle" data-a="lang"><span>${icon('translate', 20)} ${t('ayar.dil')}</span><b>${getLang() === 'tr' ? 'Türkçe' : 'English'}</b></button>
        <div class="stack"><button class="btn" data-a="how">${icon('question', 20)} ${t('menu.nasil')}</button></div>
        <p class="note" style="margin-top:14px">${t('ayar.surum', __VERSION__)}</p>`;
    };
    const flip = (key: 'sound' | 'haptics'): void => {
      p.settings[key] = !p.settings[key];
      app.saveProfile();
      app.applySettings();
      audio.tap();
      draw();
    };
    actions(s.root, {
      sound: () => flip('sound'),
      haptics: () => flip('haptics'),
      lang: () => {
        p.settings.lang = p.settings.lang === 'tr' ? 'en' : 'tr';
        app.saveProfile();
        // Bütün ekranlar açılışta çizildiği için en basit yol yeniden yüklemek.
        location.reload();
      },
      how: () => app.openHowTo(),
    });
    draw();
  }

  app.openHowTo = () =>
    void sheet(
      app.ui,
      `<div class="sh-head"><h2>${t('menu.nasil')}</h2><button class="icon-btn" data-a="close">${icon('x', 20)}</button></div>
       <div class="howto">
         <p>${t('nasil.1')}</p>
         <p><span class="ex">${miniTile(0, 5)}${miniTile(0, 6)}${miniTile(0, 7)}</span>${t('nasil.seri')}</p>
         <p><span class="ex">${miniTile(0, 9)}${miniTile(1, 9)}${miniTile(2, 9)}</span>${t('nasil.kume')}</p>
         <p><span class="ex">${miniTile(3, 4)}${miniTile(3, 4)}</span>${t('nasil.cift')}</p>
         <p><span class="ex">${miniTile(1, 11)}</span>${t('nasil.tek')}</p>
         <p><span class="ex">${miniTile(2, 7, true)}</span>${t('nasil.okey')}</p>
         <p>${t('nasil.puan')}</p>
         <p>${t('nasil.fis')}</p>
         <p>${t('nasil.degistir')}</p>
         <p>${t('nasil.sure', CFG.sure.fisMs / 1000)}</p>
       </div>
       <div class="stack"><button class="btn pri" data-a="close">${t('dukkan.kapat')}</button></div>`,
    );

  const menuDraw = draw;
  actions(root, {
    devam: () => app.startRun('devam'),
    yeni: () => confirmNew('yeni'),
    sureli: () => confirmNew('sureli'),
    gunluk: () => confirmNew('gunluk'),
    defter,
    magaza,
    ayarlar,
    claim: (b) => {
      const got = claimQuest(p, b.dataset.id!, Date.now());
      if (!got) return;
      const from = b.getBoundingClientRect();
      const to = q(root, '.lokum').getBoundingClientRect();
      app.fx.coins(from.left + from.width / 2, from.top, to.left + to.width / 2, to.top + to.height / 2, 8);
      audio.coin();
      haptics.medium();
      app.saveProfile();
      draw();
    },
  });

  return {
    root,
    enter() {
      draw();
      app.table.showRack(false);
      app.table.logo(true);
    },
  };
}
