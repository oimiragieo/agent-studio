// Where each star stands. Notes of one project make a constellation, and linked notes stand close.
const GOLDEN = 2.399963;

/** Settle one project's notes inside a circle: links pull, crowding pushes. */
function settle(members, links) {
  const at = new Map();
  const degree = i => links.get(i).length;
  // The notes that most others lead to start in the middle.
  members
    .toSorted((a, b) => degree(b) - degree(a) || a - b)
    .forEach((i, k) => {
      const r = Math.sqrt(k + 0.5);
      at.set(i, { x: Math.cos(k * GOLDEN) * r, y: Math.sin(k * GOLDEN) * r });
    });
  const radius = Math.sqrt(members.length) * 1.1 + 0.5;
  const move = (a, b, by) => {
    const [x, y] = [b.x - a.x, b.y - a.y];
    const d = Math.hypot(x, y) || 0.001;
    const push = by(d) / d;
    a.x -= x * push;
    a.y -= y * push;
    b.x += x * push;
    b.y += y * push;
  };
  const all = [...at.values()];
  for (let round = 0; round < 60; round++) {
    for (const i of members)
      for (const j of links.get(i)) if (j > i) move(at.get(i), at.get(j), d => (1 - d) * 0.06);
    // shortcut: compares every pair, fine for a thousand notes in one project, a grid beyond that
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++)
        if (Math.abs(all[i].x - all[j].x) < 1.2 && Math.abs(all[i].y - all[j].y) < 1.2)
          move(all[i], all[j], d => Math.max(0, 1.2 - d) * 0.3);
  }
  // Keep the direction, but share out the distance: no clump in the middle, no ring at the edge.
  const from = p => Math.hypot(p.x, p.y);
  all
    .toSorted((a, b) => from(a) - from(b))
    .forEach((p, k) => {
      const r = (radius * ((k + 0.5) / all.length) ** 0.58) / (from(p) || 1);
      [p.x, p.y] = [p.x * r, p.y * r];
    });
  return { at, radius };
}

/**
 * Lay notes out in a sky of the given size, centred on 0, 0.
 * Returns a place for every note, in the same order, and a circle for every project, largest first.
 */
export function constellations(notes, width, height) {
  const links = new Map(notes.map((_, i) => [i, []]));
  notes.forEach((note, i) => {
    for (const j of note.links) {
      if (notes[j].project !== note.project || links.get(i).includes(j)) continue;
      links.get(i).push(j);
      links.get(j).push(i);
    }
  });
  const groups = [...Map.groupBy(notes.keys(), i => notes[i].project)]
    .map(([name, members]) => ({ name, members, ...settle(members, links) }))
    .sort((a, b) => b.radius - a.radius || a.name.localeCompare(b.name));
  // The largest in the middle, each next one in the first gap on a spiral as wide as the sky.
  groups.forEach((group, n) => {
    for (let k = 0; ; k++) {
      const r = Math.sqrt(k) * 0.6;
      group.x = (Math.cos(k * GOLDEN) * r * width) / height;
      group.y = Math.sin(k * GOLDEN) * r;
      const clear = other =>
        Math.hypot(group.x - other.x, group.y - other.y) > group.radius + other.radius + 1.5;
      if (groups.slice(0, n).every(clear)) break;
    }
  });
  const reach = (axis, size) =>
    Math.max(...groups.map(g => Math.abs(g[axis]) + g.radius), 1) / (size / 2);
  // A handful of notes should not be blown up to fill the sky.
  const scale = Math.min(1 / Math.max(reach('x', width), reach('y', height)), 1.6);
  const stars = [];
  for (const { at, x, y } of groups)
    for (const [i, p] of at) stars[i] = { x: (x + p.x) * scale, y: (y + p.y) * scale };
  return {
    stars,
    groups: groups.map(({ name, members, x, y, radius }) => ({
      name,
      members,
      x: x * scale,
      y: y * scale,
      radius: radius * scale,
    })),
  };
}
