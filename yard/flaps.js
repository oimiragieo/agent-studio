// A split-flap departure board. Real text in a real list: the flapping is only how it arrives.
import { still } from './world.js';

const GLYPHS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-./';

export function flap(element, text) {
  clearInterval(element.flapping);
  element.removeAttribute('aria-label');
  const old = element.textContent;
  if (old === text) return;
  if (still || document.hidden) {
    element.textContent = text;
    return;
  }
  element.setAttribute('aria-label', text);
  let step = 0;
  const steps = 7 + Math.min(text.length, 40) / 4;
  element.flapping = setInterval(() => {
    if (++step >= steps) {
      clearInterval(element.flapping);
      element.textContent = text;
      element.removeAttribute('aria-label');
      return;
    }
    element.textContent = Array.from(text, (c, i) =>
      c === ' ' || i / 4 < step - 6
        ? c
        : GLYPHS[(i * 7 + step * 11 + c.charCodeAt(0)) % GLYPHS.length]
    ).join('');
  }, 38);
}
