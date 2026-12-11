/// <reference types="node" />
// Oyunu metinle, hamle hamle oynatır: bir insan ya da bir ajan (yargıç) gerçek kurallarla tur oynar.
// Ekranda oyuncunun gördüğünden fazlası yazılmaz (deste gizli). Durum bir kayıt dosyasında tutulur.
// Kullanım: node --experimental-strip-types scripts/oyna.ts <kayıt.json> <komut> [sayılar]
//   yeni [tohum]   yeni tur (ilk tur: öğretici ipuçlarıyla)
//   sec 1          tur başında üç müdavimden birini bedava seçer
//   durum          ekranı yeniden yazar
//   bak 3 4 5      seçili yuvaların perini ve puanını gösterir (oyundaki canlı önizleme)
//   ac 3 4 5       per açar            degis 0 1    taş değiştirir (en çok 5)
//   devam          ödülü alır, dükkâna geçer
//   nasil          oyundaki "Nasıl oynanır" ekranı (ana menüde ve duraklatma menüsünde)
//   al 0 | cay 1 | deste | ikram el | ikram degis | sat 0 | yenile | cik   dükkân: müdavim, çay, deste ürünü, ikram, satış, raf yenileme, sonraki masa
//   ustalar        sekiz ustanın listesi (oyunda dükkânda ve tur başında açılır liste)
// Her komut ve çıktısı <kayıt>.log dosyasına da yazılır (bir tuhaflık görülürse yeniden üretmek için).
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { CFG, PER_BASE } from '../src/game/config.ts';
import { bestSlots } from '../src/game/hint.ts';
import { mudavimById } from '../src/game/mudavimler.ts';
import { PER_KINDS, type Per } from '../src/game/per.ts';
import { buyCay, buyDeste, buyIkram, buyMudavim, cayCost, chooseStarter, collect, currentUsta, discard, ikramCost, leaveShop, newRun, play, preview, reroll, sellMudavim, sellValue, tableTarget } from '../src/game/run.ts';
import { face, isWild, type Tile } from '../src/game/tiles.ts';
import type { Run, ScoreResult } from '../src/game/types.ts';
import { t } from '../src/i18n/index.ts';
import { ustaArgKey } from '../src/game/ustalar.ts';
import { STARTERS } from '../src/meta/unlocks.ts';

/** Kayıt: tur + öğretici adımı + masa günlüğü (yargıç raporu için sayılar). */
interface Save {
  run: Run;
  tut: number;
  log: { yer: string; hedef: number; puan: number; el: number; degistirme: number; sonuc: string }[];
}

const [file, cmd = 'durum', ...rest] = process.argv.slice(2);
if (cmd === 'nasil') {
  for (const k of ['1', 'seri', 'kume', 'cift', 'tek', 'okey', 'puan', 'fis', 'degistir']) console.log(t(`nasil.${k}`));
  process.exit(0);
}
if (!file) {
  console.log('Kullanım: oyna.ts <kayıt.json> <yeni|sec|durum|nasil|ustalar|bak|ac|degis|devam|al|cay|deste|ikram|sat|yenile|cik> [sayılar]');
  process.exit(1);
}
// Ekrana yazılan her satır günlüğe de gider.
const yaz = console.log;
appendFileSync(`${file}.log`, `\n> ${cmd} ${rest.join(' ')}\n`);
console.log = (...a: unknown[]): void => {
  appendFileSync(`${file}.log`, `${a.join(' ')}\n`);
  yaz(...a);
};
const nums = rest.map(Number).filter(Number.isInteger);
const RENK = ['Kır', 'Siy', 'Mav', 'Sar'];

const tile = (x: Tile, run: Run): string => {
  const f = face(x, run.okey);
  return `${RENK[f.c]}${f.n}${x.fake ? '(sahte okey)' : isWild(x, run.okey) ? '(OKEY)' : ''}`;
};
const perAd = (p: Per): string => (p.kind === 'seri' ? t('per.seri', p.len) : p.kind === 'kume' && p.len === 4 ? t('per.kume4') : t(`per.${p.kind}`));
const mud = (id: string): string => `${t(`mud.${id}.ad`)}: ${t(`mud.${id}.ne`, ...mudavimById(id).v)}`;
/** Sandalyedeki müdavim: oyundaki rozet gibi güncel sayacıyla. */
const oturan = (run: Run, i: number): string => {
  const m = run.mudavimler[i]!;
  const n = mudavimById(m.id).counter?.(m, run);
  return `${mud(m.id)}${n ? ` · ${t('mud.simdi', `+${n}`)}` : ''}${run.rule.uyuyan?.includes(i) ? ' (UYUYOR: bu masada puan katmaz)' : ''}`;
};
const yer = (run: Run): string => `Kahvehane ${run.kat + 1}/${CFG.katlar} · ${t(`masa.${run.masa}`)}`;
/** Katın ustası ve kuralı; oyundaki şerit gibi ilk masadan görünür. */
const usta = (run: Run): string => {
  const id = run.bosses[run.kat]!;
  return `${currentUsta(run) ? 'USTA MASASI' : t('hud.ustaIleride')} ${t(`usta.${id}.ad`)}: ${t(`usta.${id}.ne`, t(ustaArgKey(run, run.kat)))}`;
};
/** Sekiz kahvehanenin ustaları (oyunda dükkândaki ve tur başındaki "Ustalar" listesi). */
const yol = (run: Run): string =>
  `${t('hud.yol')}:\n${run.bosses.map((id, k) => `  ${k === run.kat ? '→' : ' '} ${k + 1}. ${t(`usta.${id}.ad`)}: ${t(`usta.${id}.ne`, t(ustaArgKey(run, k)))}${k < run.kat ? ' (geçildi)' : ''}`).join('\n')}`;
const seviyeler = (run: Run): string => PER_KINDS.map((k) => `${t(k === 'seri' ? 'per.seriAd' : `per.${k}`)} ${t('per.sv', run.levels[k] + 1)}`).join(' · ');

/** Puan satırı; oyundaki puanlama animasyonu gibi her müdavimin katkısını ayrı yazar. */
function puanSatiri(r: ScoreResult, run: Run): string {
  const katki = new Map<number, { puan: number; carpan: number; x: number }>();
  for (const e of r.events) {
    if (e.t !== 'mud') continue;
    const k = katki.get(e.seat) ?? { puan: 0, carpan: 0, x: 1 };
    katki.set(e.seat, { puan: k.puan + (e.puan ?? 0), carpan: k.carpan + (e.carpan ?? 0), x: k.x * (e.x ?? 1) });
  }
  const bolen = r.events.find((e) => e.t === 'usta');
  const ek = [...katki]
    .filter(([, k]) => k.puan || k.carpan || k.x !== 1)
    .map(([seat, k]) => `${t(`mud.${run.mudavimler[seat]!.id}.ad`)}${k.puan ? ` +${k.puan} puan` : ''}${k.carpan ? ` +${k.carpan} çarpan` : ''}${k.x !== 1 ? ` ×${k.x} çarpan` : ''}`);
  const taslar = r.events.reduce((a, e) => a + (e.t === 'tile' ? e.puan : 0), 0);
  return `${perAd(r.per)}: ${r.puan} puan × ${r.carpan} çarpan = ${r.total}\n  Döküm: per tabanı ${r.basePuan} puan ve ${r.baseCarpan} çarpan · taşlar +${taslar} puan${ek.length ? `\n  Müdavimler (+ etkiler önce, × etkiler en sonda): ${ek.join(' · ')}` : ''}${bolen ? `\n  Usta kuralı: çarpan ÷${bolen.div}` : ''}`;
}

function ekran(s: Save): void {
  const run = s.run;
  if (run.phase === 'kayip' || run.phase === 'zafer') {
    console.log(run.phase === 'zafer' ? t('son.zafer') : `${t('son.kayip')} · ${yer(run)} · ${run.score}/${run.target}`);
    console.log(`Geçilen masa: ${run.stats.tables} · En iyi el: ${run.stats.bestHand}`);
    console.log('\nMasa günlüğü:');
    for (const l of s.log) console.log(`  ${l.yer}: ${l.puan}/${l.hedef}, ${l.el} el, ${l.degistirme} değiştirme, ${l.sonuc}`);
    return;
  }
  console.log(run.phase === 'dukkan' ? `Fiş ${run.fis}` : `${yer(run)} · Puan ${run.score}/${run.target} · Fiş ${run.fis}`);
  if (run.mudavimler.length) console.log(`Masandaki müdavimler (${run.mudavimler.length}/${CFG.seats}):\n${run.mudavimler.map((_, i) => `  [${i}] ${oturan(run, i)}`).join('\n')}`);
  if (run.phase === 'odul') return console.log(`${t('odul.baslik')} Kalan el: ${run.hands}. Komut: devam`);
  if (run.phase === 'dukkan') {
    const shop = run.shop!;
    console.log(`\n${t('dukkan.baslik')}`);
    shop.mudavimler.forEach((id, i) => console.log(id ? `  al ${i}: ${mud(id)} · ${mudavimById(id).cost} fiş` : `  al ${i}: (${t('dukkan.bos')})`));
    shop.caylar.forEach((k, i) =>
      console.log(k ? `  cay ${i}: ${t(`cay.${k}`)} · ${t('cay.ne', t(`per.${k === 'seri' ? 'seriAd' : k}`), PER_BASE[k].lvPuan, PER_BASE[k].lvCarpan)} · ${cayCost(run, k)} fiş` : `  cay ${i}: (${t('dukkan.bos')})`),
    );
    const d = shop.deste;
    console.log(d ? `  deste: ${d.t === 'cikar' ? t('deste.cikar', t(`renk.${d.c}`)) : t('deste.ekle', d.n)} · ${t('deste.ne')} · ${CFG.desteCost} fiş` : `  deste: (${t('dukkan.bos')})`);
    if (run.deste) console.log(`  ${t('deste.simdi', [run.deste.cikan != null ? t('deste.yok', t(`renk.${run.deste.cikan}`)) : '', run.deste.ek.length ? t('deste.ek', run.deste.ek.join(', ')) : ''].filter(Boolean).join(' · '))}`);
    for (const k of ['el', 'degis'] as const)
      console.log(`  ikram ${k}: ${t(`ikram.${k}`, CFG.ikram[k].n)} · ${run.ikram?.[k] ? t('ikram.alindi') : `${t('ikram.ne', CFG.ikramArtis)} · ${ikramCost(run, k)} fiş`}`);
    console.log(`  yenile: ${shop.rerollCost} fiş · sat <sandalye>: yarı fiyat${run.mudavimler.map((m, i) => ` [${i}]+${sellValue(m.id)}`).join('')}`);
    console.log(`  Seviyeler: ${seviyeler(run)}`);
    console.log(`  ${t('hud.yol')} listesi kapalı duruyor; açmak için: ustalar`);
    console.log(`  cik → ${t('dukkan.sirada', t(`masa.${run.masa}`), tableTarget(run))}${currentUsta(run) ? ` · ${usta(run)}` : ''}`);
    return;
  }
  console.log(usta(run));
  console.log(`El ${run.hands} · Değiştirme ${run.discards} · Gösterge ${tile(run.gosterge, run)} → okey ${RENK[run.okey.c]}${run.okey.n}${run.okey.wild ? '' : ' (joker değil)'}`);
  console.log(`Istaka: ${run.rack.map((x, i) => (x ? `[${i}]${tile(x, run)}` : `[${i}]—`)).join(' ')}`);
  if (run.teklif) {
    console.log(`\n${t('teklif.baslik')} ${t('teklif.ne')}`);
    run.teklif.forEach((id, i) => console.log(`  sec ${i}: ${mud(id)}`));
    console.log(`${t('hud.yol')} listesi kapalı duruyor; açmak için: ustalar`);
    console.log('Taş renkleri (oyunda taşın kendi rengi): Kır = Kırmızı, Siy = Siyah, Mav = Mavi, Sar = Sarı. [n] = ıstakadaki yuva.');
    return;
  }
  // Öğretici: gerçek oyundaki dört ipucu, aynı sırayla (src/ui/game.ts tutorialStep).
  if (s.tut >= 0 && s.tut <= 3) {
    const zip = s.tut <= 1 ? bestSlots(run) : [];
    const tur = preview(run, zip)?.per.kind;
    const ilk = tur === 'seri' ? 'coach.seri' : tur === 'kume' ? 'coach.kume' : 'coach.yok';
    const ipucu = [ilk, 'coach.hedef', run.discards > 0 ? 'coach.degistir' : '', 'coach.okey'][s.tut]!;
    if (ipucu) console.log(`İpucu: ${t(ipucu, run.hands)}${zip.length ? ` (zıplayan yuvalar: ${zip.join(' ')})` : ''}`);
  }
}

const kaydet = (s: Save): void => writeFileSync(file, JSON.stringify(s));
const masaBitti = (s: Save, sonuc: string): void => {
  const r = s.run;
  s.log.push({ yer: yer(r), hedef: r.target, puan: r.score, el: r.handsPlayed, degistirme: r.discardsUsed, sonuc });
};

let s: Save;
if (cmd === 'yeni') {
  const seed = nums[0] ?? Math.floor(Math.random() * 2 ** 31);
  // Öğretici ipuçları yalnız ilk turda (kayıt dosyası yokken) görünür, oyundaki gibi.
  s = { run: newRun(seed, STARTERS), tut: existsSync(file) ? -1 : 0, log: [] };
  console.log(`Yeni tur · tohum ${seed}`);
} else {
  if (!existsSync(file)) {
    console.log('Kayıt yok. Önce: yeni');
    process.exit(1);
  }
  s = JSON.parse(readFileSync(file, 'utf8')) as Save;
}
const run = s.run;
let ok = true;
const bekleyen = !!run.teklif && !['sec', 'yeni', 'durum', 'ustalar'].includes(cmd);
if (bekleyen) ok = false;
else if (cmd === 'sec') ok = chooseStarter(run, nums[0] ?? -1);
else if (cmd === 'bak') {
  const r = preview(run, nums);
  console.log(r ? puanSatiri(r, run) : nums.length > CFG.maxPer ? t('hud.enCok', CFG.maxPer) : nums.length > 1 ? `${t('per.degil')}. ${t('per.degilNe')}` : t('per.degil'));
} else if (cmd === 'ac') {
  const r = play(run, nums);
  if (r) {
    console.log(`Açıldı → ${puanSatiri(r, run)}`);
    if (s.tut >= 0) s.tut++;
    if (run.phase === 'odul') masaBitti(s, 'geçildi');
    if (run.phase === 'kayip') masaBitti(s, 'kaybedildi');
  } else ok = false;
} else if (cmd === 'degis') {
  ok = discard(run, nums);
  if (ok && s.tut >= 0) s.tut++;
} else if (cmd === 'devam') {
  ok = run.phase === 'odul';
  if (ok) {
    const w = collect(run);
    console.log(`${t('odul.masa')} +${w.masa} · ${t('odul.el')} +${w.el}${w.degis ? ` · ${t('odul.degis')} +${w.degis}` : ''}${w.mudavim ? ` · ${t('odul.mudavim')} +${w.mudavim}` : ''} · ${t('odul.toplam')} +${w.total} fiş`);
    if (s.tut >= 0) {
      s.tut = -1;
      console.log(`İpucu: ${t('coach.dukkan')}`);
    }
  }
} else if (cmd === 'al') ok = buyMudavim(run, nums[0] ?? -1);
else if (cmd === 'cay') ok = buyCay(run, nums[0] ?? -1);
else if (cmd === 'deste') ok = buyDeste(run);
else if (cmd === 'ustalar') console.log(yol(run));
else if (cmd === 'ikram') ok = (rest[0] === 'el' || rest[0] === 'degis') && buyIkram(run, rest[0]);
else if (cmd === 'sat') ok = run.phase === 'dukkan' && sellMudavim(run, nums[0] ?? -1);
else if (cmd === 'yenile') ok = reroll(run);
else if (cmd === 'cik') {
  ok = run.phase === 'dukkan';
  leaveShop(run);
} else if (cmd !== 'yeni' && cmd !== 'durum') ok = false;

/** Reddedilen komutun nedeni; oyunda düğme soluk durur ya da "Per değil" yazar. */
function neden(): string {
  if (bekleyen) return 'Önce masana oturacak müdavimi seç: sec 0 | sec 1 | sec 2';
  const dukkan = ['al', 'cay', 'deste', 'ikram', 'sat', 'yenile', 'cik'].includes(cmd);
  if (dukkan !== (run.phase === 'dukkan') || (cmd === 'devam' && run.phase !== 'odul')) return `Şu an ${run.phase === 'dukkan' ? 'dükkândasın' : run.phase === 'odul' ? 'ödül ekranındasın (komut: devam)' : 'masadasın'}; bu komut burada geçmez.`;
  if (cmd === 'ac') return run.hands < 1 ? 'El hakkın kalmadı.' : nums.length > CFG.maxPer ? t('hud.enCok', CFG.maxPer) : `${t('per.degil')}. ${t('per.degilNe')}`;
  if (cmd === 'degis') return run.discards < 1 ? 'Değiştirme hakkın kalmadı.' : `Bir değiştirmede 1 ile ${CFG.maxDiscard} arası taş seçilir.`;
  if (cmd === 'al') return run.mudavimler.length >= CFG.seats ? `${t('dukkan.dolu')}: önce birini sat (sat <sandalye>).` : 'Fişin yetmiyor ya da o raf boş.';
  if (cmd === 'ikram') return run.ikram?.[rest[0] as 'el' | 'degis'] ? t('ikram.alindi') : 'Fişin yetmiyor (ya da: ikram el | ikram degis).';
  return 'Fişin yetmiyor ya da o raf boş.';
}
if (!ok) console.log(`Olmadı. ${neden()}`);
kaydet(s);
if (cmd !== 'bak' && cmd !== 'ustalar') ekran(s);
