// Dials, glow tubes and the trace of the last ten minutes. Each shows a real number.
import { KINDS, TROUBLE } from './core.js';

const SVG = 'http://www.w3.org/2000/svg';
const draw = (tag, attributes, parent) => {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  parent?.append(node);
  return node;
};
const SWEEP = 250;
const at = (degrees, r) => {
  const a = ((degrees - 90) * Math.PI) / 180;
  return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r];
};
const arc = (from, to, r) => {
  const [x1, y1] = at(from, r);
  const [x2, y2] = at(to, r);
  return `M${x1} ${y1}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};

/** A brass dial. `danger` is where its red begins. Returns a function that sets it. */
export function dial(figure, { max, danger, marks = 5, unit = '' }) {
  const turn = value => (Math.min(value, max * 1.04) / max) * SWEEP - SWEEP / 2;
  const svg = draw('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
  draw('circle', { cx: 50, cy: 50, r: 48, class: 'bezel' }, svg);
  draw('circle', { cx: 50, cy: 50, r: 43, class: 'face' }, svg);
  draw('path', { d: arc(-SWEEP / 2, turn(danger), 36), class: 'safe' }, svg);
  draw('path', { d: arc(turn(danger), SWEEP / 2, 36), class: 'danger' }, svg);
  for (let i = 0; i <= marks * 4; i++) {
    const angle = (i / (marks * 4)) * SWEEP - SWEEP / 2;
    const [[x1, y1], [x2, y2]] = [at(angle, 40), at(angle, i % 4 ? 37 : 33)];
    draw('line', { x1, y1, x2, y2, class: 'mark' }, svg);
    if (i % 4) continue;
    const [x, y] = at(angle, 26.5);
    draw('text', { x, y: y + 2.6, class: 'figure' }, svg).textContent = (max / marks) * (i / 4);
  }
  const needle = draw('g', { class: 'needle' }, svg);
  draw('path', { d: 'M50 15L52 50L50 60L48 50Z' }, needle);
  draw('circle', { cx: 50, cy: 50, r: 5.5, class: 'pin' }, svg);
  const caption = figure.querySelector('figcaption');
  const reading = document.createElement('output');
  figure.prepend(svg);
  caption.after(reading);
  let shown;
  return value => {
    const rounded = Math.round(value);
    needle.style.transform = `rotate(${turn(value)}deg)`;
    if (rounded === shown) return;
    shown = rounded;
    reading.textContent = `${rounded}${unit}`;
    figure.classList.toggle('hot', value >= danger);
  };
}

/** Glow tubes, one for each digit. */
export function tubes(element, digits) {
  const glasses = Array.from({ length: digits }, () => document.createElement('i'));
  element.append(...glasses);
  element.setAttribute('role', 'img');
  let shown;
  return value => {
    if (value === shown) return;
    shown = value;
    const text = String(Math.min(value, 10 ** digits - 1)).padStart(digits, '0');
    element.setAttribute('aria-label', String(value));
    glasses.forEach((glass, i) => {
      if (glass.textContent === text[i]) return;
      glass.textContent = text[i];
      glass.classList.toggle('dim', i < digits - String(value).length);
      glass.animate?.([{ opacity: 0.2 }, { opacity: 1 }, { opacity: 0.5 }, { opacity: 1 }], 260);
    });
  };
}

const MINUTES = 10;
const BINS = 60;
/** Tool calls over the last ten minutes, one bar for each ten seconds, in the colour of the tool. */
export function trace(canvas) {
  const calls = [];
  const ctx = canvas.getContext('2d');
  return {
    add: (time, kind, stopped) =>
      calls.push({ time, color: stopped ? TROUBLE : KINDS[kind].color }),
    /** How many calls in the last so many milliseconds. */
    since: (ms, now = Date.now()) => calls.filter(c => c.time > now - ms).length,
    draw(now = Date.now()) {
      const span = MINUTES * 60_000;
      while (calls.length && calls[0].time < now - span) calls.shift();
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      const wide = width / BINS;
      const heights = new Array(BINS).fill(0);
      const bins = calls.map(c => BINS - 1 - Math.floor(((now - c.time) / span) * BINS));
      const counts = new Array(BINS).fill(0);
      for (const b of bins) counts[b]++;
      const unit = Math.min(8, (height - 2) / Math.max(1, ...counts));
      calls.forEach((c, i) => {
        const b = bins[i];
        if (!(b >= 0 && b < BINS)) return;
        heights[b] += unit;
        ctx.fillStyle = c.color;
        ctx.fillRect(b * wide + 1, height - heights[b], wide - 2, Math.max(1, unit - 1));
      });
      ctx.fillStyle = '#d99a3e';
      for (let b = 0; b < BINS; b++) if (!counts[b]) ctx.fillRect(b * wide + wide / 2 - 1, height - 2, 2, 2); // prettier-ignore
    },
  };
}
