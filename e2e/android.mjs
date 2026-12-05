// Android emülatöründe uçtan uca deneme: temiz kurulum → yeni tur → gerçek dokunuşla taş seç → per aç → kare sürelerini ölç.
// Önce: `VITE_E2E=1 npm run build && npx cap sync android && scripts/gradle.sh assembleDebug`, emülatör açık olmalı.
// Çalıştır: node e2e/android.mjs [ekran görüntüsü klasörü]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const ADB = `${process.env.HOME}/Library/Android/sdk/platform-tools/adb`;
const PKG = 'com.mustafacavusoglu.per';
const OUT = process.argv[2] ?? 'e2e/out';
const adb = (...a) => execFileSync(ADB, a, { maxBuffer: 64 << 20 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (name) => writeFileSync(`${OUT}/${name}.png`, adb('exec-out', 'screencap', '-p'));
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'GEÇTİ ' : 'KALDI '} ${name}${info ? ` — ${info}` : ''}`);
};

mkdirSync(OUT, { recursive: true });
adb('install', '-r', 'android/app/build/outputs/apk/debug/app-debug.apk');
adb('shell', 'pm', 'clear', PKG);
const t0 = Date.now();
adb('shell', 'am', 'start', '-n', `${PKG}/.MainActivity`);

// WebView hata ayıklama kapısına bağlan.
let ws;
for (let i = 0; i < 40 && !ws; i++) {
  await sleep(500);
  try {
    const pid = adb('shell', 'pidof', PKG).toString().trim();
    adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
    const pages = await (await fetch('http://127.0.0.1:9333/json')).json();
    const page = pages.find((p) => p.type === 'page');
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch {}
}
if (!ws) throw new Error('WebView hata ayıklama kapısı bulunamadı');
await new Promise((r) => (ws.onopen = r));
let seq = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  pending.get(d.id)?.(d);
  pending.delete(d.id);
};
const evaluate = async (expression) => {
  const id = ++seq;
  const res = await new Promise((r) => (pending.set(id, r), ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))));
  if (res.result.exceptionDetails) throw new Error(JSON.stringify(res.result.exceptionDetails.exception?.description ?? res.result.exceptionDetails));
  return res.result.result.value;
};
const until = async (expr, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await evaluate(expr)) return true;
  return false;
};

check('menü açıldı', await until(`!!document.querySelector('.menu.on [data-a=yeni]')`), `${Date.now() - t0} ms (kurulum sonrası soğuk açılış)`);
await sleep(1500);
shot('1-menu');
const dpr = await evaluate('devicePixelRatio');

await evaluate(`document.querySelector('[data-a=yeni]').click()`);
check('ıstaka dağıtıldı', await until(`!!__per.app.run && __per.app.run.rack.filter(Boolean).length === 14 && document.querySelector('.coach.on') !== null`));
await sleep(1200);
shot('2-masa');

// Öğreticinin gösterdiği seriyi bul ve taşlara gerçekten dokun.
const taps = await evaluate(`(async () => {
  const run = __per.app.run;
  const slots = __per.hintSlots(run);
  return slots.map((s) => __per.app.table.screenOf(run.rack[s]));
})()`);
check('ıstakada seri var', taps.length >= 3, `${taps.length} taş`);
for (const p of taps) {
  adb('shell', 'input', 'tap', String(Math.round(p.x * dpr)), String(Math.round((p.y + 14) * dpr)));
  await sleep(250);
}
check('dokunuşlar taşları seçti', await until(`__per.app.table.selected().length === ${taps.length}`, 3000), await evaluate(`document.querySelector('.per .name').textContent`));
shot('3-secim');

// Per açarken kare sürelerini ölç.
const perf = await evaluate(`(async () => {
  const d = [];
  let last = performance.now();
  let on = true;
  const loop = (t) => { d.push(t - last); last = t; if (on) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  document.querySelector('[data-a=play]').click();
  await new Promise((r) => setTimeout(r, 3500));
  on = false;
  d.shift();
  d.sort((a, b) => a - b);
  const sum = d.reduce((a, b) => a + b, 0);
  return { kare: d.length, ortalama: +(sum / d.length).toFixed(2), p95: +d[Math.floor(d.length * 0.95)].toFixed(2), enUzun: +d[d.length - 1].toFixed(2), yavas: d.filter((x) => x > 25).length };
})()`);
shot('4-puan');
console.log('kare süreleri (ms):', JSON.stringify(perf));
check('ortalama kare 20 ms altında', perf.ortalama < 20, `${perf.ortalama} ms ≈ ${(1000 / perf.ortalama).toFixed(0)} fps`);
check('yavaş kare (25 ms üstü) %5 altında', perf.yavas / perf.kare < 0.05, `${perf.yavas}/${perf.kare}`);

check('el puanlandı', await until(`__per.app.run.stats.plays.seri === 1 || __per.app.run.stats.tables === 1`));
await sleep(3500);
shot('5-sonuc');
const state = await evaluate(`({ phase: __per.app.run.phase, score: __per.app.run.score, tables: __per.app.run.stats.tables, sheets: document.querySelectorAll('.sheet').length, heapMB: +(performance.memory?.usedJSHeapSize / 1048576).toFixed(1) })`);
console.log('durum:', JSON.stringify(state));
check('kayıt yazıldı', await evaluate(`!!localStorage.getItem('per.run.v1')`));

// Boşta kare çizilmemeli (pil): 2 saniye boyunca sahne döngüsü uyumalı.
// Masa geçilmediyse öğretici ipucu taşları zıplatır; o bilerek çizer, ölçümden önce durdur.
await evaluate(`__per.app.table.hint([])`);
await sleep(800);
const idle = await evaluate(`(async () => { const s = __per.app.scene.renderer.info.render.frame; await new Promise((r) => setTimeout(r, 2000)); return __per.app.scene.renderer.info.render.frame - s; })()`);
check('boşta çizim yok', idle <= 2, `${idle} kare / 2 sn`);

ws.close();
console.log(failed ? `\n${failed} kontrol KALDI` : '\nhepsi geçti');
process.exit(failed ? 1 : 0);
