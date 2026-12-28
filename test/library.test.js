import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { listingCost, pick } from '../src/pick.js';
import { frontmatter, readSkills, ROOT, shelves } from '../src/shelf.js';

const LIBRARY = join(ROOT, 'library');
const books = readSkills(LIBRARY, 'library');

test('every playbook is one short, complete file that says where it came from', () => {
  const folders = readdirSync(LIBRARY, { withFileTypes: true }).filter(f => f.isDirectory());
  assert.equal(books.length, folders.length);
  for (const { name, description, path } of books) {
    const text = readFileSync(path, 'utf8');
    const head = frontmatter(text);
    assert.deepEqual(readdirSync(join(LIBRARY, name)), ['SKILL.md'], name);
    assert.equal(head.name, name);
    assert.match(description, /^Use (when|before|for)/, name);
    assert.ok(description.length <= 420, `${name}: the description is ${description.length} long`);
    assert.match(
      head.from,
      /^(ecc|agent-studio|noca)\/[\w-]+(, (ecc|agent-studio|noca)\/[\w-]+)*$/,
      name
    );
    assert.ok(text.split('\n').length <= 125, `${name} is too long`);
    assert.match(text, /^## Prove it$/m, name);
    // Other files, or machinery of the collections these came from, would be a dead end here.
    assert.doesNotMatch(
      text,
      /\]\((?!https?:|#)|CLAUDE_PLUGIN_ROOT|\.claude\/context|TaskUpdate\(/,
      name
    );
  }
});

test('the library costs nothing to have, and is on the shelves', () => {
  assert.ok(books.every(b => listingCost(b) === 0));
  const mine = shelves({ project: LIBRARY }).filter(s => s.shelf === 'library');
  assert.ok(mine.length > 0);
});

test('of two that fit equally, the free one comes first', () => {
  const description = 'Use when making a phone app.';
  const twins = [
    { name: 'app-mine', description, shelf: 'yours' },
    { name: 'app-free', description, shelf: 'library' },
  ];
  assert.equal(pick('a phone app', twins)[0].name, 'app-free');
});

// How people say it, and the playbook they need.
const ASKED = {
  'write down what we want before building it': 'spec',
  'should we split this into microservices': 'architecture',
  'get a second opinion on a hard decision': 'council',
  'understand this old codebase': 'codebase-onboarding',
  'make my website look less generic': 'visual-design',
  'can blind people use this form': 'accessibility',
  'it works on my machine but crashes sometimes': 'debugging',
  'clean up messy old code without changing what it does': 'refactoring',
  'the page is slow': 'performance',
  'people log in with Google': 'sign-in',
  'is this safe, can it be hacked': 'security-review',
  'our live site is down': 'incident',
  'delete my account and GDPR': 'personal-data',
  'undo my last commit': 'git',
  'run it in a container': 'docker',
  'a tool I run in the terminal': 'command-line-tools',
  'take card payments for a subscription': 'payments',
  'sell my candles online': 'online-shop',
  'why do these two numbers differ': 'data-analysis',
  'borrow checker error': 'rust',
  'SwiftUI screen freezes': 'swift',
  'Spring Boot app': 'jvm',
  'a chatbot that answers from our documents': 'retrieval',
  'write a better prompt': 'prompting',
  'connect Claude to our API': 'mcp-server',
  'make a 3D browser game': 'games',
  'teach kids fractions': 'learning-experience',
  'a presentation for investors': 'slides',
  'an iPhone app': 'mobile-app',
  'show up on Google': 'seo',
  'interview our users': 'user-research',
  'nobody comes to our new product': 'launch',
  'click around in a desktop app for me': 'driving-a-computer',
  'make my private repo public': 'open-source-release',
};

// Claude is shown five and chooses, so near the top is found.
test('everyday words find the right playbook', () => {
  for (const [words, name] of Object.entries(ASKED)) {
    const found = pick(words, books, { limit: 3 }).map(b => b.name);
    assert.ok(found.includes(name), `${words}: ${found}`);
  }
});
