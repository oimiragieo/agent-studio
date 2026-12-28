// Text that arrives like a signal being decoded. The words are real; only the arrival is a show.
import { still } from './world.js';

const GLYPHS = '⌁⏚⎔⌬◬△▽◇○∴∷≡≋⊕⊗⊙';

export function decode(element, text) {
  clearInterval(element.decoding);
  element.removeAttribute('aria-label');
  if (element.textContent === text) return;
  if (still || document.hidden) {
    element.textContent = text;
    return;
  }
  element.setAttribute('aria-label', text);
  const letters = Array.from(text);
  const steps = 9;
  let step = 0;
  element.decoding = setInterval(() => {
    if (++step >= steps) {
      clearInterval(element.decoding);
      element.textContent = text;
      element.removeAttribute('aria-label');
      return;
    }
    const known = (letters.length * step) / steps;
    element.textContent = letters
      .map((c, i) =>
        c === ' ' || i < known
          ? c
          : i < known + 9
            ? GLYPHS[(i * 7 + step * 5) % GLYPHS.length]
            : ' '
      ) // prettier-ignore
      .join('');
  }, 34);
}
