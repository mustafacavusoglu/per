// WebAudio ile sentezlenen sesler. Dosya yok, bağımlılık yok.
// Zincir: ses → master → sıkıştırıcı → çıkış; melodik sesler ayrıca → yankı (gecikme + alçak geçiren + geri besleme) → master.
// AudioContext yoksa (test ortamı) her işlev sessizce hiçbir şey yapmaz.

let ctx: AudioContext | null = null;
let failed = false;
let enabled = true;
let master: GainNode;
let echo: GainNode;
let noise: AudioBuffer;

type Ctor = typeof AudioContext;

function get(): AudioContext | null {
  if (ctx || failed) return ctx;
  const g = globalThis as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  const C = g.AudioContext ?? g.webkitAudioContext;
  if (!C) {
    failed = true;
    return null;
  }
  try {
    const c = new C();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    master = c.createGain();
    master.gain.value = 0.6;
    master.connect(comp);
    comp.connect(c.destination);

    // Kısa oda yankısı hissi.
    echo = c.createGain();
    const delay = c.createDelay(1);
    delay.delayTime.value = 0.11;
    const damp = c.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;
    const fb = c.createGain();
    fb.gain.value = 0.3;
    const wet = c.createGain();
    wet.gain.value = 0.35;
    echo.connect(delay);
    delay.connect(damp);
    damp.connect(fb);
    fb.connect(delay);
    damp.connect(wet);
    wet.connect(master);

    // Tıklar için 0,5 sn beyaz gürültü (bir kez).
    noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        try {
          if (document.hidden) void c.suspend().catch(() => {});
          else void c.resume().catch(() => {});
        } catch {
          /* yut */
        }
      });
    }
    ctx = c;
  } catch {
    failed = true;
  }
  return ctx;
}

// Çalmaya hazır bağlam; kapalıysa, yoksa ya da askıdaysa null (askıdayken sesler birikmesin).
function ready(): AudioContext | null {
  if (!enabled) return null;
  const c = get();
  return c && c.state === 'running' ? c : null;
}

const hz = (semi: number) => 440 * 2 ** (semi / 12); // A4'e göre yarım ses
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v) || 0));

function env(c: AudioContext, t: number, vol: number, attack: number, dur: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  return g;
}

// Ahşap/fildişi tık: gürültü patlaması → bant geçiren → hızlı sönüm.
function click(c: AudioContext, t: number, freq: number, q: number, dur: number, vol: number): void {
  const src = c.createBufferSource();
  src.buffer = noise;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp);
  bp.connect(g);
  g.connect(master);
  src.onended = () => {
    src.disconnect();
    bp.disconnect();
    g.disconnect();
  };
  src.start(t, Math.random() * 0.4, dur + 0.02);
}

// Gövde rezonansı: perdesi düşen kısa sinüs ("tok").
function body(c: AudioContext, t: number, f0: number, f1: number, dur: number, vol: number): void {
  const o = c.createOscillator();
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = env(c, t, vol, 0.002, dur);
  o.connect(g);
  g.connect(master);
  o.onended = () => {
    o.disconnect();
    g.disconnect();
  };
  o.start(t);
  o.stop(t + dur + 0.02);
}

// Melodik nota: ana dalga + hafif ikinci harmonik, yankıya gönderim.
function tone(
  c: AudioContext,
  t: number,
  freq: number,
  dur: number,
  vol: number,
  send = 0.3,
  h2 = 0.2,
  type: OscillatorType = 'triangle',
): void {
  const o1 = c.createOscillator();
  o1.type = type;
  o1.frequency.value = freq;
  const o2 = c.createOscillator();
  o2.frequency.value = freq * 2;
  const g2 = c.createGain();
  g2.gain.value = h2;
  const g = env(c, t, vol, 0.006, dur);
  const s = c.createGain();
  s.gain.value = send;
  o1.connect(g);
  o2.connect(g2);
  g2.connect(g);
  g.connect(master);
  g.connect(s);
  s.connect(echo);
  o1.onended = () => {
    o1.disconnect();
    o2.disconnect();
    g2.disconnect();
    g.disconnect();
    s.disconnect();
  };
  o1.start(t);
  o2.start(t);
  o1.stop(t + dur + 0.03);
  o2.stop(t + dur + 0.03);
}

// Çan/zil: uyumsuz kısmi sesler, üsttekiler daha hızlı söner.
const BELL_RATIO = [1, 2.76, 5.4];
const BELL_GAIN = [1, 0.4, 0.18];
const BELL_DECAY = [1, 0.6, 0.35];
function bell(c: AudioContext, t: number, freq: number, dur: number, vol: number, send = 0.4): void {
  for (let k = 0; k < 3; k++) tone(c, t, freq * BELL_RATIO[k], dur * BELL_DECAY[k], vol * BELL_GAIN[k], send, 0, 'sine');
}

function chord(c: AudioContext, t: number, semis: number[], dur: number, vol: number, spread = 0, send = 0.4): void {
  semis.forEach((s, i) => tone(c, t + i * spread, hz(s), dur, vol, send));
}

// Yarım ses adları (A4 = 0).
const C4 = -9, E4 = -5, G4 = -2, C5 = 3, E5 = 7, G5 = 10, B5 = 14, C6 = 15, E6 = 19, C7 = 27;

function play(fn: (c: AudioContext, t: number) => void): void {
  const c = ready();
  if (!c) return;
  try {
    fn(c, c.currentTime + 0.005);
  } catch {
    /* yut */
  }
}

export const audio = {
  unlock(): void {
    if (!enabled) return;
    const c = get();
    if (!c) return;
    try {
      if (c.state !== 'running') void c.resume().catch(() => {});
      // iOS: dokunuş içinde sessiz bir arabellek çalmak bağlamı açar.
      const b = c.createBufferSource();
      b.buffer = c.createBuffer(1, 1, c.sampleRate);
      b.connect(c.destination);
      b.onended = () => b.disconnect();
      b.start();
    } catch {
      /* yut */
    }
  },
  setEnabled(on: boolean): void {
    enabled = on;
  },
  tap(): void {
    play((c, t) => {
      click(c, t, 2600, 4, 0.035, 0.6);
      body(c, t, 720, 430, 0.06, 0.35);
    });
  },
  lift(): void {
    play((c, t) => {
      click(c, t, 3400, 5, 0.025, 0.28);
      body(c, t, 950, 720, 0.03, 0.12);
    });
  },
  place(i: number): void {
    const k = clamp(i, 0, 13);
    play((c, t) => {
      click(c, t, 1900 + k * 70, 3.5, 0.045, 0.55);
      const f = 360 * 2 ** (k / 24);
      body(c, t, f, f * 0.65, 0.08, 0.45);
    });
  },
  shuffle(): void {
    play((c, t) => {
      const n = 3 + Math.floor(Math.random() * 3);
      let at = t;
      for (let j = 0; j < n; j++) {
        click(c, at, 2000 + Math.random() * 1600, 4, 0.03, 0.3 + Math.random() * 0.2);
        body(c, at, 600 + Math.random() * 300, 400, 0.035, 0.12);
        at += 0.035 + Math.random() * 0.025;
      }
    });
  },
  tick(step: number): void {
    // Her adım yarım ses; 24'te (iki oktav) tavan.
    const s = clamp(step, 0, 24);
    play((c, t) => {
      tone(c, t, hz(C5 + s), 0.13, 0.2, 0.15, 0.25);
      click(c, t, 3200, 6, 0.012, 0.12);
    });
  },
  mult(step: number): void {
    const s = clamp(step, 0, 24);
    play((c, t) => bell(c, t, hz(G4 + s), 0.55, 0.26));
  },
  xmult(): void {
    play((c, t) => {
      chord(c, t, [C4, E4, G4, C5], 0.38, 0.14, 0, 0.35);
      body(c, t, 150, 48, 0.2, 0.8);
      click(c, t, 1200, 1, 0.05, 0.35);
    });
  },
  total(big: boolean): void {
    play((c, t) => {
      if (!big) {
        tone(c, t, hz(C5), 0.22, 0.2);
        tone(c, t + 0.06, hz(G5), 0.3, 0.2);
        return;
      }
      body(c, t, 130, 45, 0.25, 0.7);
      chord(c, t, [C5, E5, G5, C6], 0.9, 0.13, 0.03, 0.5);
      bell(c, t + 0.12, hz(C7), 0.8, 0.12);
    });
  },
  win(): void {
    play((c, t) => {
      [C5, E5, G5].forEach((s, i) => tone(c, t + i * 0.09, hz(s), 0.35, 0.2, 0.45));
      tone(c, t + 0.27, hz(C6), 0.8, 0.22, 0.5);
    });
  },
  lose(): void {
    play((c, t) => {
      tone(c, t, hz(E4), 0.4, 0.18, 0.3, 0.08, 'sine');
      tone(c, t + 0.22, hz(C4), 0.65, 0.18, 0.3, 0.08, 'sine');
    });
  },
  coin(): void {
    play((c, t) => {
      tone(c, t, hz(B5), 0.08, 0.16, 0.2, 0.35);
      tone(c, t + 0.065, hz(E6), 0.32, 0.16, 0.3, 0.35);
      click(c, t, 6000, 3, 0.015, 0.1);
    });
  },
  buy(): void {
    play((c, t) => {
      click(c, t, 1400, 2, 0.06, 0.4);
      body(c, t, 260, 120, 0.1, 0.5);
      tone(c, t + 0.05, hz(B5), 0.08, 0.15, 0.2, 0.35);
      tone(c, t + 0.11, hz(E6), 0.3, 0.15, 0.3, 0.35);
      bell(c, t + 0.16, hz(C7), 0.5, 0.08);
    });
  },
  error(): void {
    play((c, t) => {
      tone(c, t, hz(-22), 0.12, 0.22, 0, 0.1);
      tone(c, t + 0.09, hz(-23), 0.15, 0.2, 0, 0.1);
    });
  },
  unlockFanfare(): void {
    play((c, t) => {
      [G4, C5, E5, G5].forEach((s, i) => tone(c, t + i * 0.08, hz(s), 0.25, 0.17, 0.4));
      body(c, t + 0.36, 140, 50, 0.25, 0.6);
      chord(c, t + 0.36, [C5, E5, G5, C6], 1.1, 0.12, 0, 0.5);
      bell(c, t + 0.4, hz(C7), 0.9, 0.1);
    });
  },
};
