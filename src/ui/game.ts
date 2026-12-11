// Oyun ekranı: HUD, per açma ve puan sayımı, taş değiştirme, ödül, dükkân, tur sonu.
import { CFG, PER_BASE } from '../game/config.ts';
import { bestSlots } from '../game/hint.ts';
import { ustaArgKey } from '../game/ustalar.ts';
import { mudavimById } from '../game/mudavimler.ts';
import { PER_KINDS, type PerKind } from '../game/per.ts';
import { buyCay, buyDeste, buyIkram, buyMudavim, canDraw, chooseStarter, collect, currentUsta, cayCost, discard, drawTile, ikramCost, leaveShop, play, preview, reroll, sellMudavim, sellValue, tableTarget, tick } from '../game/run.ts';
import type { DesteUrun, Phase, Reward, ScoreResult } from '../game/types.ts';
import { fmt, t } from '../i18n/index.ts';
import { onCollected, onPlay, onRunEnd, onTableCleared } from '../meta/progress.ts';
import { type MetaRun, saveRun } from '../meta/save.ts';
import type { App } from './app.ts';
import { audio } from './audio.ts';
import { actions, countTo, el, pop, q, sheet } from './dom.ts';
import { haptics } from './haptics.ts';
import { icon } from './icons.ts';
import { emblem, miniTile, mudDesc, mudName, perName, seatHtml } from './parts.ts';
import { setTimeScale, wait } from './tween.ts';

const CAY_ICON: Record<PerKind, string> = { tek: 'tea-bag', cift: 'coffee', kume: 'coffee', seri: 'coffee' };

export interface Game {
  root: HTMLElement;
  enter(run: MetaRun): void;
}

export function createGame(app: App): Game {
  const root = el(`
    <div class="screen game">
      <header class="top">
        <button class="icon-btn" data-a="pause" aria-label="menu">${icon('pause', 22)}</button>
        <div class="where"><b></b><span></span></div>
        <div class="pill fis">${icon('coins', 18)}<b></b></div>
      </header>
      <section class="score">
        <div class="row"><div class="total">0</div><div class="sure" hidden>${icon('hourglass', 18)}<b></b></div><div class="target">${t('hud.hedef')}<b></b></div></div>
        <div class="bar"><i></i></div>
        <div class="usta" hidden>${icon('lightning', 18)}<span></span></div>
      </section>
      <section class="seats"></section>
      <div class="zone-play"><div class="coach"></div></div>
      <section class="hand">
        <div class="okey"><span></span><span class="okey-tile"></span></div>
        <div class="per"><span class="name"></span><div class="calc"></div></div>
        <div class="sorts"><button class="btn sm" data-a="sort" data-by="renk"></button><button class="btn sm" data-a="sort" data-by="sayi"></button></div>
      </section>
      <div class="zone-rack"></div>
      <footer class="actions">
        <button class="btn" data-a="discard"></button>
        <button class="btn cek" data-a="cek" hidden></button>
        <button class="btn pri" data-a="play"></button>
      </footer>
    </div>`);

  const $where = q(root, '.where');
  const $fis = q(root, '.fis b');
  const $total = q(root, '.total');
  const $target = q(root, '.target b');
  const $bar = q(root, '.bar i');
  const $usta = q(root, '.usta');
  const $seats = q(root, '.seats');
  const $coach = q(root, '.coach');
  const $per = q(root, '.per');
  const $name = q(root, '.per .name');
  const $calc = q(root, '.calc');
  const $play = q<HTMLButtonElement>(root, '[data-a=play]');
  const $discard = q<HTMLButtonElement>(root, '[data-a=discard]');
  const $cek = q<HTMLButtonElement>(root, '[data-a=cek]');
  const $sure = q(root, '.score .sure');

  let run!: MetaRun;
  let busy = true;
  /** Öğretici adımı; öğretici bittiyse -1. */
  let tut = -1;
  const p = app.profile;
  const save = (): void => {
    saveRun(run);
    app.saveProfile();
  };

  /** Bir katın ustası: adı ve kuralı (Renk Körü'nün rengi tur başında bellidir). */
  const ustaLine = (kat: number): string => {
    const id = run.bosses[kat]!;
    return `<b>${t(`usta.${id}.ad`)}</b> · ${t(`usta.${id}.ne`, t(ustaArgKey(run, kat)))}`;
  };
  const desteAd = (u: DesteUrun): string => (u.t === 'cikar' ? t('deste.cikar', t(`renk.${u.c}`)) : t('deste.ekle', u.n));
  /** Sekiz kahvehanenin ustaları: oyuncu kurgusunu yoldaki ustalara göre seçer. */
  const ustaYolu = (): string =>
    `<details class="yol"><summary>${t('hud.yol')}</summary>${run.bosses.map((_, k) => `<p class="${k < run.kat ? 'gecti' : k === run.kat ? 'simdi' : ''}">${k + 1}. ${ustaLine(k)}</p>`).join('')}</details>`;

  // ---------- HUD ----------
  function hud(): void {
    $where.innerHTML = `<b>${t('hud.kat', run.kat + 1, CFG.katlar)}</b><span>${t(`masa.${run.masa}`)}${run.daily ? ` · ${t('menu.gunluk')}` : ''}${run.sure != null ? ` · ${t('hud.sureli')}` : ''} · ${t('hud.deste', run.deck.length)}</span>`;
    sureHud();
    $fis.textContent = fmt(run.fis);
    $total.textContent = fmt(run.score);
    $target.textContent = fmt(run.target);
    $bar.style.transform = `scaleX(${Math.min(1, run.score / run.target)})`;
    // Usta ilk masadan görünür: oyuncu ona hazırlanarak oynar. Usta masasında şerit parlar.
    $usta.hidden = false;
    $usta.classList.toggle('ileride', !currentUsta(run));
    q(root, '.usta span').innerHTML = (currentUsta(run) ? '' : `${t('hud.ustaIleride')} `) + ustaLine(run.kat);
    seats();
    q(root, '.okey span').textContent = t('hud.okey');
    q(root, '.okey-tile').innerHTML = miniTile(run.okey.c, run.okey.n, run.okey.wild);
    q(root, '.okey-tile').style.opacity = run.okey.wild ? '1' : '0.35';
    root.querySelectorAll<HTMLElement>('[data-a=sort]').forEach((b) => (b.textContent = t(`hud.${b.dataset.by}`)));
    selection(app.table.selected());
  }

  function seats(): void {
    $seats.innerHTML = Array.from({ length: CFG.seats }, (_, i) => seatHtml(run.mudavimler[i], i, run)).join('');
    // Yorgun Usta'nın uyuttuğu müdavim soluk görünür.
    for (const i of run.rule.uyuyan ?? []) $seats.children[i]?.classList.add('uyuyor');
  }

  function selection(slots: number[]): void {
    $play.innerHTML = `${t('hud.ac')}<i>${run.hands}</i>`;
    $discard.innerHTML = `${t('hud.degistir')}<i>${run.discards}</i>`;
    const res = slots.length ? preview(run, slots) : null;
    $per.classList.toggle('bad', !res);
    if (res) {
      $name.innerHTML = `${perName(res.per)}${res.level ? `<small>${t('per.sv', res.level + 1)}</small>` : ''}`;
      $calc.innerHTML = `<b class="p">${fmt(res.basePuan)}</b>×<b class="c">${fmt(res.baseCarpan)}</b>`;
    } else {
      // Per değilse büyük olasılıkla değiştirilecek; sınırın üstündeyse "Değiştir"in neden kapalı olduğunu söyle.
      $name.innerHTML = slots.length > CFG.maxDiscard ? t('hud.enCok', CFG.maxDiscard) : slots.length > 1 ? `${t('per.degil')}<small class="ne">${t('per.degilNe')}</small>` : t(slots.length ? 'per.degil' : 'per.sec');
      $calc.innerHTML = '';
    }
    $play.disabled = busy || !res;
    $discard.disabled = busy || !slots.length || slots.length > CFG.maxDiscard || run.discards <= 0;
    // Taş Çek yalnız ıstakada tekten büyük per yokken görünür.
    $cek.hidden = !canDraw(run);
    $cek.innerHTML = `${t('hud.cek')}<i>${CFG.cek.max - (run.cekilen ?? 0)}</i>`;
    $cek.disabled = busy;
  }

  /** Süreli turda kalan süre (m:ss); son 15 saniyede kırmızı. */
  function sureHud(): void {
    $sure.hidden = run.sure == null;
    if (run.sure == null) return;
    const sn = Math.ceil(run.sure / 1000);
    q($sure, 'b').textContent = `${Math.floor(sn / 60)}:${String(sn % 60).padStart(2, '0')}`;
    $sure.classList.toggle('az', sn <= 15);
  }
  app.onSelect = (slots) => run && selection(slots);
  app.onRack = () => saveRun(run);

  const coach = (key?: string, ...a: (string | number)[]): void => {
    $coach.classList.toggle('on', !!key);
    if (key) $coach.textContent = t(key, ...a);
  };

  const center = (node: Element): { x: number; y: number } => {
    const r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  const lock = (on: boolean): void => {
    busy = on;
    app.table.setInput(!on);
    // Kilitlenirken ıstaka play()/discard() ile değişmiş olabilir; eski seçimle etiketi yeniden hesaplama.
    if (on) {
      $play.disabled = $discard.disabled = $cek.disabled = true;
      return;
    }
    setTimeScale(1);
    selection(app.table.selected());
  };

  const refuse = (): void => {
    audio.error();
    haptics.error();
    app.fx.shake($per, 5);
  };

  // ---------- per açma ----------
  async function doPlay(): Promise<void> {
    if (busy) return;
    const slots = app.table.selected();
    const scoreBefore = run.score;
    const target = run.target;
    const res = play(run, slots);
    if (!res) return refuse();
    lock(true);
    coach();
    // Durumu hemen kesinleştir: uygulama animasyon ortasında kapansa da kayıt tutarlı kalsın.
    const questsDone = onPlay(p, run, res);
    let cleared: ReturnType<typeof onTableCleared> | null = null;
    let reward: Reward | null = null;
    let end: ReturnType<typeof onRunEnd> | null = null;
    const leftover = run.rack.filter((x) => !!x);
    // collect() fazı değiştirir; TypeScript bunu göremediği için fazı işlevle okuyoruz.
    const phase = (): Phase => run.phase;
    if (phase() === 'odul') {
      cleared = onTableCleared(p, run, Date.now());
      reward = collect(run);
      // Ödülle artan fişe bağlı açılım ve görevler; bildirimde görünsünler diye listelere eklenir.
      const got = onCollected(p, run);
      for (const id of got.unlocked) if (!cleared.unlocked.includes(id)) cleared.unlocked.push(id);
      for (const id of got.questsDone) if (!cleared.questsDone.includes(id)) cleared.questsDone.push(id);
      if (phase() === 'zafer') end = onRunEnd(p, run, true, Date.now());
    } else if (phase() === 'kayip') end = onRunEnd(p, run, false, Date.now());
    const over = phase() === 'kayip' || phase() === 'zafer';
    if (over) saveRun(null);
    else saveRun(run);
    app.saveProfile();

    $play.innerHTML = `${t('hud.ac')}<i>${over || reward ? 0 : run.hands}</i>`;
    // Durum yukarıda kaydedildi; animasyon hata verse de akış sürer, oyun kilitli kalmaz.
    try {
      await app.table.toPlay(res.tiles);
      await scoreAnim(res);
      const big = res.total >= target * 0.5;
      $calc.innerHTML = `<b class="sum tick">${fmt(res.total)}</b>`;
      audio.total(big);
      if (big) {
        haptics.heavy();
        app.fx.shake(root, 7);
      } else haptics.medium();
      await wait(380);
      const after = scoreBefore + res.total;
      countTo($total, scoreBefore, after, 520, fmt);
      $bar.style.transform = `scaleX(${Math.min(1, after / target)})`;
      await wait(420);
      await app.table.flyOut(res.tiles);
      setTimeScale(1);
      if (reward) {
        audio.win();
        haptics.success();
        app.fx.confetti();
        await wait(350);
        await app.table.flyOut(leftover);
      } else if (end) {
        audio.lose();
        await wait(300);
        await app.table.flyOut(leftover);
      }
    } catch (err) {
      console.error(err);
    }
    setTimeScale(1);

    if (end) {
      // Son masada açılanlar (masa + ödül) da tur sonu penceresinde görünsün.
      const unlocked = [...new Set([...(cleared?.unlocked ?? []), ...end.unlocked])];
      return endSheet(!!reward, { ...end, unlocked });
    }
    if (reward) return rewardSheet(reward, [...(cleared?.unlocked ?? [])], [...questsDone, ...(cleared?.questsDone ?? [])]);
    await app.table.sync(run);
    hud();
    lock(false);
    tutorialStep();
  }

  /** Puanlama adımlarını sırayla oynatır: taş değerleri, sonra müdavimler. Adımlar giderek hızlanır. */
  async function scoreAnim(res: ScoreResult & { tiles: MetaRun['deck'] }): Promise<void> {
    let puan = res.basePuan;
    let carpan = res.baseCarpan;
    $name.innerHTML = `${perName(res.per)}${res.level ? `<small>${t('per.sv', res.level + 1)}</small>` : ''}`;
    $calc.innerHTML = `<b class="p">${fmt(puan)}</b>×<b class="c">${fmt(carpan)}</b>`;
    const $p = q($calc, '.p');
    const $c = q($calc, '.c');
    const tick = (node: HTMLElement, value: number): void => {
      node.textContent = fmt(value);
      node.classList.remove('tick');
      void node.offsetWidth;
      node.classList.add('tick');
    };
    await wait(220);
    let step = 0;
    for (const ev of res.events) {
      if (ev.t === 'tile') {
        const tile = res.tiles[ev.i]!;
        app.table.bump(tile);
        const s = app.table.screenOf(tile);
        puan += ev.puan;
        pop(app.ui, s.x, s.y - 26, t('pop.puan', fmt(ev.puan)));
        app.fx.burst(s.x, s.y, ['#d83a34', '#2a2a2e', '#2f6fdb', '#e0a21a'][res.per.colors[ev.i]!]!, 10);
        audio.tick(step);
        haptics.tick();
        tick($p, puan);
      } else if (ev.t === 'usta') {
        // Usta kuralı çarpanı böler: şerit parlar, çarpan düşer.
        const at = center($usta);
        carpan = ev.to;
        pop(app.ui, at.x, at.y + 30, t('pop.bol', ev.div), 'x');
        audio.xmult();
        haptics.heavy();
        tick($c, carpan);
      } else {
        const seat = $seats.children[ev.seat] as HTMLElement;
        seat.classList.remove('hit');
        void seat.offsetWidth;
        seat.classList.add('hit');
        const at = ev.i != null ? app.table.screenOf(res.tiles[ev.i]!) : center(seat);
        const y = ev.i != null ? at.y - 26 : at.y + 34;
        if (ev.i != null) app.table.bump(res.tiles[ev.i]!);
        if (ev.puan) {
          puan += ev.puan;
          pop(app.ui, at.x, y, t('pop.puan', fmt(ev.puan)));
          audio.tick(step);
          tick($p, puan);
        }
        if (ev.carpan) {
          carpan += ev.carpan;
          pop(app.ui, at.x, y, t('pop.carpan', fmt(ev.carpan)), 'c');
          audio.mult(step);
          tick($c, carpan);
        }
        if (ev.x) {
          carpan *= ev.x;
          pop(app.ui, at.x, y, t('pop.x', fmt(ev.x)), 'x');
          audio.xmult();
          haptics.heavy();
          app.fx.ring(center(seat).x, center(seat).y, '#f4c95d');
          tick($c, carpan);
        } else haptics.tick();
      }
      step++;
      await wait(Math.max(85, 250 - step * 13));
    }
    await wait(200);
  }

  // ---------- taş değiştirme ----------
  async function doDiscard(): Promise<void> {
    if (busy) return;
    const slots = app.table.selected();
    const out = slots.map((s) => run.rack[s]!);
    if (!discard(run, slots)) return refuse();
    lock(true);
    coach();
    saveRun(run);
    audio.shuffle();
    haptics.medium();
    try {
      await app.table.flyOut(out);
      await app.table.sync(run);
    } catch (err) {
      // Animasyon hatası oyunu kilitli bırakmasın: masayı kayıtla yeniden eşitle.
      console.error(err);
      await app.table.sync(run).catch(console.error);
    }
    hud();
    lock(false);
  }

  // ---------- taş çekme ----------
  async function doDraw(): Promise<void> {
    if (busy) return;
    if (!drawTile(run)) return refuse();
    lock(true);
    coach();
    saveRun(run);
    haptics.medium();
    try {
      await app.table.sync(run);
    } catch (err) {
      console.error(err);
    }
    hud();
    lock(false);
  }

  // ---------- süreli tur ----------
  /** Süre yalnız oyuncu hamle düşünürken akar: sayım, dağıtma, pencereler (dükkân, duraklatma) ve arka planda durur. */
  // ponytail: duraklatma penceresi ıstakayı gizlemez; duraklatıp düşünmek mümkün. Sorun olursa duraklatmada ıstakayı karart.
  let last = performance.now();
  let saved = 0;
  setInterval(() => {
    const now = performance.now();
    // Arka planda zamanlayıcı seyrekleşir; dönüşte sıçrama olmasın diye adım 1 sn ile sınırlı.
    const dt = Math.min(now - last, 1000);
    last = now;
    if (!run || run.sure == null || busy || document.hidden || !root.classList.contains('on') || app.ui.querySelector('.sheet.on')) return;
    if (tick(run, dt)) return void timeUp();
    sureHud();
    if (now - saved > 3000) {
      saved = now;
      saveRun(run);
    }
  }, 250);
  document.addEventListener('visibilitychange', () => document.hidden && run?.sure != null && run.phase === 'masa' && saveRun(run));

  async function timeUp(): Promise<void> {
    lock(true);
    coach();
    sureHud();
    const end = onRunEnd(p, run, false, Date.now());
    saveRun(null);
    app.saveProfile();
    audio.lose();
    haptics.error();
    try {
      await app.table.flyOut(run.rack.filter((x) => !!x));
    } catch (err) {
      console.error(err);
    }
    endSheet(false, end, true);
  }

  // ---------- öğretici ----------
  function tutorialStep(): void {
    if (tut < 0) return;
    const step = tut++;
    if (step === 0) {
      const slots = bestSlots(run);
      const kind = preview(run, slots)?.per.kind;
      app.table.hint(slots);
      coach(kind === 'seri' ? 'coach.seri' : kind === 'kume' ? 'coach.kume' : 'coach.yok');
    } else if (step === 1) {
      app.table.hint(bestSlots(run));
      coach('coach.hedef', run.hands);
    } else if (step === 2 && run.discards > 0) coach('coach.degistir');
    else if (step === 3) coach('coach.okey');
    else if (step === 4) coach('coach.surukle');
  }

  // ---------- pencereler ----------
  function mudInfo(seat: number, onSell?: () => void): void {
    const m = run.mudavimler[seat];
    if (!m) return;
    const n = mudavimById(m.id).counter?.(m, run);
    const s = sheet(
      app.ui,
      `<div class="card">${emblem(m.id, true)}<div class="body"><b>${mudName(m.id)}</b><span>${mudDesc(m.id)}</span>${n ? `<span>${t('mud.simdi', `+${fmt(n)}`)}</span>` : ''}</div></div>
       <div class="stack">${onSell ? `<button class="btn" data-a="sell">${t('dukkan.sat', sellValue(m.id))}</button>` : ''}<button class="btn pri" data-a="close">${t('dukkan.kapat')}</button></div>`,
      {
        sell: () => {
          sellMudavim(run, seat);
          audio.coin();
          save();
          s.close();
          onSell?.();
        },
      },
      'center',
    );
  }

  function rewardSheet(rw: Reward, unlocked: string[], quests: string[]): void {
    const s = sheet(
      app.ui,
      `<div class="sh-head"><h2>${t('odul.baslik')}</h2><div class="pill">${icon('coins', 18)}<b>${fmt(run.fis)}</b></div></div>
       <div class="lines">
         <div><span>${t('odul.masa')}</span><b class="gain">+${rw.masa}</b></div>
         <div><span>${t('odul.el')}</span><b class="gain">+${rw.el}</b></div>
         ${rw.degis ? `<div><span>${t('odul.degis')}</span><b class="gain">+${rw.degis}</b></div>` : ''}
         ${rw.sure ? `<div><span>${t('odul.sure')}</span><b class="gain">+${rw.sure}</b></div>` : ''}
         ${rw.cek ? `<div><span>${t('odul.cek')}</span><b>${rw.cek}</b></div>` : ''}
         ${rw.mudavim ? `<div><span>${t('odul.mudavim')}</span><b class="gain">+${rw.mudavim}</b></div>` : ''}
         <div class="sum"><span>${t('odul.toplam')}</span><b class="gain">${icon('coins', 20)} +${rw.total}</b></div>
       </div>
       ${unlocked.map((id) => `<div class="card">${emblem(id)}<div class="body"><b>${t('odul.yeniAcilim')}</b><span>${mudName(id)} · ${mudDesc(id)}</span></div></div>`).join('')}
       ${quests.map((id) => `<div class="card"><span class="emb" style="--h:140">${icon('check', 22)}</span><div class="body"><b>${t('odul.gorev')}</b><span>${t(`quest.${id}`)}</span></div></div>`).join('')}
       <div class="stack"><button class="btn pri" data-a="go">${t('odul.devam')}</button></div>`,
      {
        go: () => {
          s.close();
          shopSheet();
        },
      },
    );
    if (unlocked.length) audio.unlockFanfare();
    else audio.coin();
  }

  function shopSheet(): void {
    const first = tut >= 0;
    if (first) {
      tut = -1;
      p.tutorialDone = true;
      app.saveProfile();
    }
    const s = sheet(app.ui, '', {}, 'full');
    const panel = q(s.root, '.panel');
    const draw = (): void => {
      const shop = run.shop!;
      const full = run.mudavimler.length >= CFG.seats;
      const usta = currentUsta(run);
      panel.innerHTML = `
        <div class="sh-head"><h2>${t('dukkan.baslik')}</h2><div class="pill">${icon('coins', 18)}<b>${fmt(run.fis)}</b></div></div>
        ${first ? `<div class="tip">${t('coach.dukkan')}</div>` : ''}
        <h3>${t('dukkan.mudavim')}</h3>
        ${shop.mudavimler
          .map((id, i) =>
            id
              ? `<div class="card">${emblem(id, true)}<div class="body"><b>${mudName(id)}</b><span>${mudDesc(id)}</span></div>
                 <button class="btn sm ok price" data-a="buy" data-i="${i}" ${full || run.fis < mudavimById(id).cost ? 'disabled' : ''}>${icon('coins', 16)} ${mudavimById(id).cost}</button></div>`
              : `<div class="card sold"><div class="body"><b>${t('dukkan.bos')}</b></div></div>`,
          )
          .join('')}
        ${full ? `<p class="note">${t('dukkan.dolu')}</p>` : ''}
        <div class="sh-head" style="margin:16px 0 8px"><h3 class="grow" style="margin:0">${t('dukkan.cay')}</h3>
          <button class="btn sm" data-a="reroll" ${run.fis < shop.rerollCost ? 'disabled' : ''}>${icon('arrows-clockwise', 16)} ${t('dukkan.yenile')} · ${shop.rerollCost}</button></div>
        ${shop.caylar
          .map((kind, i) =>
            kind
              ? `<div class="card"><span class="cay-emb">${icon(CAY_ICON[kind], 28)}</span><div class="body"><b>${t(`cay.${kind}`)}</b><span>${t('cay.ne', t(kind === 'seri' ? 'per.seriAd' : `per.${kind}`), PER_BASE[kind].lvPuan, PER_BASE[kind].lvCarpan)}</span></div>
                 <button class="btn sm ok price" data-a="cay" data-i="${i}" ${run.fis < cayCost(run, kind) ? 'disabled' : ''}>${icon('coins', 16)} ${cayCost(run, kind)}</button></div>`
              : `<div class="card sold"><div class="body"><b>${t('dukkan.bos')}</b></div></div>`,
          )
          .join('')}
        <h3>${t('deste.baslik')}</h3>
        ${
          shop.deste
            ? `<div class="card"><span class="cay-emb">${icon('cube', 28)}</span><div class="body"><b>${desteAd(shop.deste)}</b><span>${t('deste.ne')}</span></div>
               <button class="btn sm ok price" data-a="deste" ${run.fis < CFG.desteCost ? 'disabled' : ''}>${icon('coins', 16)} ${CFG.desteCost}</button></div>`
            : `<div class="card sold"><div class="body"><b>${t('dukkan.bos')}</b></div></div>`
        }
        ${run.deste ? `<p class="note">${t('deste.simdi', [run.deste.cikan != null ? t('deste.yok', t(`renk.${run.deste.cikan}`)) : '', run.deste.ek.length ? t('deste.ek', run.deste.ek.join(', ')) : ''].filter(Boolean).join(' · '))}</p>` : ''}
        <h3>${t('ikram.baslik')}</h3>
        ${(['el', 'degis'] as const)
          .map((k) => {
            const cost = ikramCost(run, k);
            const { n } = CFG.ikram[k];
            const var_ = !!run.ikram?.[k];
            return `<div class="card${var_ ? ' sold' : ''}"><span class="cay-emb">${icon(k === 'el' ? 'hand-tap' : 'arrows-clockwise', 28)}</span><div class="body"><b>${t(`ikram.${k}`, n)}</b><span>${t(var_ ? 'ikram.alindi' : 'ikram.ne', CFG.ikramArtis)}</span></div>
              ${var_ ? '' : `<button class="btn sm ok price" data-a="ikram" data-k="${k}" ${run.fis < cost ? 'disabled' : ''}>${icon('coins', 16)} ${cost}</button>`}</div>`;
          })
          .join('')}
        <h3>${t('dukkan.masan')}</h3>
        <div class="seats in-sheet">${Array.from({ length: CFG.seats }, (_, i) => seatHtml(run.mudavimler[i], i, run)).join('')}</div>
        <div class="levels" style="margin-top:8px">${PER_KINDS.map((k) => `<div>${t(k === 'seri' ? 'per.seriAd' : `per.${k}`)}<small>${t('per.sv', run.levels[k] + 1)}</small></div>`).join('')}</div>
        ${ustaYolu()}
        <div class="stack foot">
          <p class="note">${t('dukkan.sirada', t(`masa.${run.masa}`), fmt(tableTarget(run)))}${usta ? `<br>${ustaLine(run.kat)}` : ''}</p>
          <button class="btn pri" data-a="next">${t('dukkan.sonraki')} ${icon('arrow-right', 20)}</button>
        </div>`;
    };
    const bought = (ok: boolean): void => {
      if (!ok) return refuse();
      audio.buy();
      haptics.medium();
      save();
      draw();
    };
    actions(s.root, {
      buy: (b) => bought(buyMudavim(run, +b.dataset.i!)),
      cay: (b) => bought(buyCay(run, +b.dataset.i!)),
      ikram: (b) => bought(buyIkram(run, b.dataset.k as 'el' | 'degis')),
      deste: () => bought(buyDeste(run)),
      reroll: () => bought(reroll(run)),
      seat: (b) => mudInfo(+b.dataset.seat!, draw),
      next: () => {
        leaveShop(run);
        save();
        s.close();
        void deal();
      },
    });
    draw();
  }

  function endSheet(won: boolean, end: { lokum: number; unlocked: string[] }, sureBitti = false): void {
    if (won) app.fx.confetti();
    sheet(
      app.ui,
      `<div class="sh-head"><h2>${t(won ? 'son.zafer' : sureBitti ? 'son.sure' : 'son.kayip')}</h2></div>
       <div class="lines">
         <div><span>${t('son.ulasilan')}</span><b>${t('hud.kat', Math.min(run.kat + 1, CFG.katlar), CFG.katlar)}${won ? '' : ` · ${t(`masa.${run.masa}`)}`}</b></div>
         <div><span>${t('son.masalar')}</span><b>${run.stats.tables}</b></div>
         <div><span>${t('son.enIyiEl')}</span><b>${fmt(run.stats.bestHand)}</b></div>
         ${run.daily ? `<div><span>${t('son.gunluk')}</span><b>${fmt(run.toplam ?? 0)}</b></div>` : ''}
         <div class="sum"><span>${t('son.lokum')}</span><b class="gain">${icon('cube', 20)} +${end.lokum}</b></div>
       </div>
       ${end.unlocked.map((id) => `<div class="card">${emblem(id)}<div class="body"><b>${t('odul.yeniAcilim')}</b><span>${mudName(id)} · ${mudDesc(id)}</span></div></div>`).join('')}
       <div class="stack">
         <button class="btn pri" data-a="again">${t('son.yeni')}</button>
         <button class="btn" data-a="menu">${t('son.menu')}</button>
       </div>`,
      {
        again: (b) => {
          b.closest('.sheet')!.remove();
          app.startRun(run.sure != null ? 'sureli' : 'yeni');
        },
        menu: (b) => {
          b.closest('.sheet')!.remove();
          app.showMenu();
        },
      },
    );
    if (end.unlocked.length) audio.unlockFanfare();
  }

  function pauseSheet(): void {
    // Öğretici ipucu pencere açıkken zıplamasın (çizim döngüsü uyusun); "Nasıl oynanır" bu pencerenin üstünde açılır.
    app.table.pauseHint(true);
    const s = sheet(
      app.ui,
      `<div class="sh-head"><h2>${t('menu.duraklat')}</h2></div>
       <div class="levels">${PER_KINDS.map((k) => `<div>${t(k === 'seri' ? 'per.seriAd' : `per.${k}`)}<small>${t('per.sv', run.levels[k] + 1)}</small></div>`).join('')}</div>
       <div class="stack">
         <button class="btn pri" data-a="close">${t('menu.surdur')}</button>
         <button class="btn" data-a="how">${icon('question', 20)} ${t('menu.nasil')}</button>
         <button class="btn" data-a="menu">${icon('house', 20)} ${t('menu.anaMenu')}</button>
       </div>`,
      {
        close: () => {
          s.close();
          app.table.pauseHint(false);
        },
        how: () => app.openHowTo(),
        menu: () => {
          s.close();
          app.table.reset();
          app.showMenu();
        },
      },
    );
  }

  /** Yeni masayı dağıtır. */
  async function deal(): Promise<void> {
    setTimeScale(1);
    lock(true);
    hud();
    await app.table.sync(run);
    lock(false);
    if (run.teklif) starterSheet();
    else tutorialStep();
  }

  /** Tur başı: üç müdavimden biri bedava masaya oturur. Istaka arkada görünür, seçim taşlara bakarak yapılır. */
  function starterSheet(): void {
    const s = sheet(
      app.ui,
      `<div class="sh-head"><h2>${t('teklif.baslik')}</h2></div>
       <div class="tip">${t('teklif.ne')}</div>
       ${ustaYolu()}
       ${run.teklif!.map((id, i) => `<div class="card">${emblem(id, true)}<div class="body"><b>${mudName(id)}</b><span>${mudDesc(id)}</span></div><button class="btn sm ok" data-a="pick" data-i="${i}">${t('teklif.sec')}</button></div>`).join('')}`,
      {
        pick: (b) => {
          if (!chooseStarter(run, +b.dataset.i!)) return;
          audio.buy();
          haptics.medium();
          save();
          s.close();
          hud();
          tutorialStep();
        },
      },
    );
  }

  actions(root, {
    play: () => void doPlay(),
    discard: () => void doDiscard(),
    cek: () => void doDraw(),
    sort: (b) => !busy && app.table.sort(b.dataset.by as 'renk' | 'sayi'),
    // Sayım sırasında açılırsa ekran değişince açık kalırdı.
    seat: (b) => !busy && mudInfo(+b.dataset.seat!),
    pause: () => !busy && pauseSheet(),
  });
  // Sayım sürerken oyun ekranına dokunmak animasyonu hızlandırır; pencere içindeki dokunuşlar (ödül, dükkân) sayılmaz.
  window.addEventListener('pointerdown', (e) => {
    if (busy && root.classList.contains('on') && !(e.target as Element).closest?.('.sheet')) setTimeScale(3);
  });

  return {
    root,
    enter(r) {
      run = r;
      app.run = r;
      tut = p.tutorialDone ? -1 : 0;
      app.table.reset();
      app.table.showRack(true);
      busy = true;
      if (run.phase === 'odul') {
        collect(run);
        onCollected(p, run);
        app.saveProfile();
      }
      hud();
      if (run.phase === 'dukkan') shopSheet();
      else void deal();
    },
  };
}
