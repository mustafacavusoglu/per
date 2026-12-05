// Çerçevesiz arayüz için küçük DOM yardımcıları.
import { audio } from './audio.ts';

/** HTML metninden tek öğe üretir. Metinler yalnız kendi çeviri sözlüğümüzden gelir. */
export function el(html: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}

export const q = <T extends HTMLElement = HTMLElement>(root: ParentNode, sel: string): T => root.querySelector(sel) as T;

/** `data-a` taşıyan öğelere tıklamayı tek dinleyiciyle dağıtır. */
export function actions(root: HTMLElement, map: Record<string, (target: HTMLElement) => void>): void {
  root.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
    if (!target || !root.contains(target) || (target as HTMLButtonElement).disabled) return;
    audio.unlock();
    map[target.dataset.a!]?.(target);
  });
}

/** Alttan açılan pencere. Kapatma işlevini döndürür. */
export function sheet(parent: HTMLElement, html: string, map: Record<string, (target: HTMLElement) => void> = {}, cls = ''): { root: HTMLElement; close(): void } {
  const root = el(`<div class="sheet ${cls}"><div class="panel">${html}</div></div>`);
  // Kapanış animasyonunda pencere DOM'da kalır; o sırada gelen dokunuşlar (çift dokunuş) hiçbir şey yapmasın.
  // Yakalama aşamasında durdurulduğu için sonradan `actions(s.root, …)` ile eklenen işleyiciler de korunur.
  let closed = false;
  root.addEventListener('click', (e) => closed && e.stopImmediatePropagation(), true);
  const close = (): void => {
    if (closed) return;
    closed = true;
    root.classList.remove('on');
    setTimeout(() => root.remove(), 220);
  };
  actions(root, { close, ...map });
  parent.append(root);
  requestAnimationFrame(() => root.classList.add('on'));
  return { root, close };
}

/** Yukarı süzülüp kaybolan kısa yazı (puan, çarpan). */
export function pop(parent: HTMLElement, x: number, y: number, text: string, cls = ''): void {
  const p = el(`<div class="pop ${cls}">${text}</div>`);
  p.style.left = `${x}px`;
  p.style.top = `${y}px`;
  parent.append(p);
  p.addEventListener('animationend', () => p.remove());
}

/** Sayıyı eski değerden yenisine sayarak yazar. */
export function countTo(node: HTMLElement, from: number, to: number, ms: number, write: (n: number) => string): void {
  const t0 = performance.now();
  const step = (now: number): void => {
    const k = Math.min(1, (now - t0) / ms);
    node.textContent = write(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
