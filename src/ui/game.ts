// Oyun ekranı: HUD, per açma ve puan sayımı, taş değiştirme, ödül, dükkân, tur sonu.
import { CFG, PER_BASE } from '../game/config.ts';
import { bestSlots } from '../game/hint.ts';
import { mudavimById } from '../game/mudavimler.ts';
import { PER_KINDS, type PerKind } from '../game/per.ts';
import { buyCay, buyMudavim, collect, currentUsta, discard, leaveShop, play, preview, reroll, sellMudavim, sellValue } from '../game/run.ts';
import { isWild } from '../game/tiles.ts';
import type { Phase, Reward, ScoreResult } from '../game/types.ts';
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
        <div class="row"><div class="total">0</div><div class="target">${t('hud.hedef')}<b></b></div></div>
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

  let run!: MetaRun;
  let busy = true;
  /** Öğretici adımı; öğretici bittiyse -1. */
  let tut = -1;
  const p = app.profile;
  const save = (): void => {
    saveRun(run);
    app.saveProfile();
  };

  // ---------- HUD ----------
  function hud(): void {
    $where.innerHTML = `<b>${t('hud.kat', run.kat + 1, CFG.katlar)}</b><span>${t(`masa.${run.masa}`)}${run.daily ? ` · ${t('menu.gunluk')}` : ''} · ${t('hud.deste', run.deck.length)}</span>`;
    $fis.textContent = fmt(run.fis);
    $total.textContent = fmt(run.score);
    $target.textContent = fmt(run.target);
    $bar.style.transform = `scaleX(${Math.min(1, run.score / run.target)})`;
    const usta = currentUsta(run);
    $usta.hidden = !usta;
    if (usta) q(root, '.usta span').innerHTML = `<b>${t(`usta.${usta}.ad`)}</b> · ${t(`usta.${usta}.ne`, t(`renk.${run.rule.deadColor ?? 0}`))}`;
    seats();
    q(root, '.okey span').textContent = t('hud.okey');
    q(root, '.okey-tile').innerHTML = miniTile(run.okey.c, run.okey.n, run.okey.wild);
    q(root, '.okey-tile').style.opacity = run.okey.wild ? '1' : '0.35';
    root.querySelectorAll<HTMLElement>('[data-a=sort]').forEach((b) => (b.textContent = t(`hud.${b.dataset.by}`)));
    selection(app.table.selected());
  }

  function seats(): void {
    $seats.innerHTML = Array.from({ length: CFG.seats }, (_, i) => seatHtml(run.mudavimler[i], i, run)).join('');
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
      $name.textContent = slots.length > CFG.maxDiscard ? t('hud.enCok', CFG.maxDiscard) : t(slots.length ? 'per.degil' : 'per.sec');
      $calc.innerHTML = '';
    }
    $play.disabled = busy || !res;
    $discard.disabled = busy || !slots.length || slots.length > CFG.maxDiscard || run.discards <= 0;
  }
  app.onSelect = (slots) => run && selection(slots);
  app.onRack = () => saveRun(run);

  const coach = (key?: string): void => {
    $coach.classList.toggle('on', !!key);
    if (key) $coach.textContent = t(key);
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
      $play.disabled = $discard.disabled = true;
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

  // ---------- öğretici ----------
  function tutorialStep(): void {
    if (tut < 0) return;
    const step = tut++;
    if (step === 0) {
      const slots = bestSlots(run, true);
      app.table.hint(slots.length ? slots : bestSlots(run));
      coach('coach.seri');
    } else if (step === 1) {
      app.table.hint(bestSlots(run));
      coach('coach.hedef');
    } else if (step === 2 && run.discards > 0) coach('coach.degistir');
    else if (step === 3) coach(run.rack.some((x) => x && isWild(x, run.okey)) ? 'coach.okey' : 'coach.surukle');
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
                 <button class="btn sm ok price" data-a="cay" data-i="${i}" ${run.fis < CFG.cayCost ? 'disabled' : ''}>${icon('coins', 16)} ${CFG.cayCost}</button></div>`
              : `<div class="card sold"><div class="body"><b>${t('dukkan.bos')}</b></div></div>`,
          )
          .join('')}
        <h3>${t('dukkan.masan')}</h3>
        <div class="seats in-sheet">${Array.from({ length: CFG.seats }, (_, i) => seatHtml(run.mudavimler[i], i, run)).join('')}</div>
        <div class="levels" style="margin-top:8px">${PER_KINDS.map((k) => `<div>${t(k === 'seri' ? 'per.seriAd' : `per.${k}`)}<small>${t('per.sv', run.levels[k] + 1)}</small></div>`).join('')}</div>
        <div class="stack foot">
          <p class="note">${t('dukkan.sirada', t(`masa.${run.masa}`), fmt(Math.round((CFG.targets[run.kat]! * CFG.masaMult[run.masa]!) / 10) * 10))}${usta ? ` · <b>${t(`usta.${usta}.ad`)}</b>` : ''}</p>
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

  function endSheet(won: boolean, end: { lokum: number; unlocked: string[] }): void {
    if (won) app.fx.confetti();
    sheet(
      app.ui,
      `<div class="sh-head"><h2>${t(won ? 'son.zafer' : 'son.kayip')}</h2></div>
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
          app.startRun('yeni');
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
    tutorialStep();
  }

  actions(root, {
    play: () => void doPlay(),
    discard: () => void doDiscard(),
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
