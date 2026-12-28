// Finds the few skills that fit a goal. Pure: the CLI, the skill and the yard all run this.

const STOP = new Set(
  'a about above after against all an and any are as at be because been before being below between both but by can check claude code did do does doing during each few for from further get had has have having help how i if in into is it its just like make me more most my need new no nor not of off on once one only or other our out over own project same should so some such than that the their them then there these they this those through to too under until up use used user using very want was we were what when where which while who why will with work working would write you your small big online'.split(
    ' '
  )
);

/** A light stemmer: enough to match "deploying" with "deploys", and never clever. */
function stem(word) {
  for (const [suffix, minimum] of [
    ['ations', 5],
    ['ation', 5],
    ['ings', 4],
    ['ing', 4],
    ['ies', 4],
    ['ed', 4],
    ['es', 4],
    ['s', 3],
  ])
    if (word.endsWith(suffix) && word.length - suffix.length >= minimum - 1) {
      const base = word.slice(0, -suffix.length);
      return suffix === 'ies' ? base + 'y' : base.replace(/([b-df-hj-np-tv-z])\1$/, '$1');
    }
  return word;
}

export const terms = text =>
  (text.toLowerCase().match(/[a-z][a-z0-9+#]*|\d+[a-z]+/g) ?? [])
    .filter(w => w.length > 1 && !STOP.has(w))
    .map(w => stem(w).replace(/e$/, ''));

/** People name what they want, most skills name the trade. Search for both, in goals only. */
const TRADE = [
  [/\b(sign(?:ing)?|log(?:ging)?)[ -]?(in|up)s?\b/gi, 'authentication login'],
  [/\b(pay|pays|paying|paid|sell|selling|buy|checkout)\b/gi, 'payment checkout billing'],
  [/\b(shop|(?:an?|my|our|online|web) store)\b/gi, 'website web frontend payment checkout pricing'],
  [
    /\b(private|personal|confidential) (\w+ )?(details|data|information|records)\b/gi,
    'privacy security',
  ],
  [/\b(phone|mobile|ios|android) app\b/gi, 'mobile ios android'],
  [/\b(book|booking|bookings|appointments?)\b/gi, 'booking scheduling'],
  [/\b(web ?site|site|web page)\b/gi, 'website web frontend'],
  [/\b(put (?:it|this) online|go live|publish(?:ing)?)\b/gi, 'deploy deployment hosting'],
  [/\b(looks?|prettier|beautiful)\b/gi, 'design ui visual'],
  [/\bcommand[ -]line\b/gi, 'cli terminal command'],
  [/\b(slow|faster|speed(?: up)?)\b/gi, 'slow performance'],
];
const inTrade = goal => TRADE.reduce((g, [lay, trade]) => g.replace(lay, `$& ${trade}`), goal);

/** What a description rules out must not count as a match for it. */
const positive = text =>
  text.replace(
    /\b(do not use|don't use|not for|skip (?:this |it )?(?:for|when)|never use)\b[^.]*/gi,
    ' '
  );

/** Tokens a skill costs in every session, used or not. The library is never listed, so it is free. */
export const listingCost = ({ name, description, shelf }) =>
  shelf === 'library' ? 0 : Math.ceil((name.length + description.length + 12) / 4);

/**
 * Rank skills for a goal (BM25), then keep a set that covers it rather than ten near-copies:
 * each pick makes the words it covers worth less to the next one.
 * @param {string} goal
 * @param {{name: string, description: string}[]} skills
 */
export function pick(goal, skills, { limit = 8 } = {}) {
  const docs = skills.map(skill => {
    const counts = new Map();
    const name = terms(skill.name.replace(/[-_:]/g, ' '));
    const body = terms(positive(skill.description));
    for (const t of [...name, ...name, ...body]) counts.set(t, (counts.get(t) ?? 0) + 1);
    return { skill, counts, length: name.length * 2 + body.length };
  });
  const average = docs.reduce((n, d) => n + d.length, 0) / (docs.length || 1);
  const wanted = new Map();
  for (const t of new Set(terms(inTrade(goal)))) {
    const df = docs.filter(d => d.counts.has(t)).length;
    if (df) wanted.set(t, Math.log(1 + (docs.length - df + 0.5) / (df + 0.5)));
  }
  const score = doc => {
    const hits = [];
    let total = 0;
    for (const [t, weight] of wanted) {
      const n = doc.counts.get(t);
      if (!n) continue;
      const value = (weight * n * 2.2) / (n + 1.2 * (0.25 + (0.75 * doc.length) / average));
      total += value;
      hits.push(t);
    }
    // Of two that fit about equally, the one that costs nothing comes first.
    const free = doc.skill.shelf === 'library' ? 1.4 : 1;
    // One rare word in common is a coincidence, several are a match.
    return { total: (free * total * hits.length) / (hits.length + 1), hits };
  };

  const picks = [];
  let floor = 0;
  while (picks.length < limit && docs.length) {
    const ranked = docs.map(doc => ({ doc, ...score(doc) }));
    const best = ranked.reduce((a, b) => (b.total > a.total ? b : a));
    floor ||= best.total * 0.2;
    if (best.total <= 0 || best.total < floor) break;
    picks.push({
      ...best.doc.skill,
      score: Number(best.total.toFixed(2)),
      because: best.hits,
      cost: listingCost(best.doc.skill),
    });
    docs.splice(docs.indexOf(best.doc), 1);
    for (const t of best.hits) wanted.set(t, wanted.get(t) * 0.45);
  }
  return picks;
}
