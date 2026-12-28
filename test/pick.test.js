import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listingCost, pick, terms } from '../src/pick.js';

const shelf = Object.entries({
  'postgres-patterns':
    'Use when PostgreSQL or postgres queries are slow, or when designing indexes.',
  'mysql-patterns': 'Use when MySQL queries are slow, or when designing indexes.',
  'django-patterns': 'Use when building a Django app: models, views and queries.',
  'auth-review': 'Use when adding authentication, login or sessions.',
  'checkout-flow': 'Use when adding a payment or checkout page.',
  'privacy-basics': 'Use when an app stores personal data and needs privacy and security.',
  'web-pages': 'Use when building a website or any web frontend.',
  'online-learning-rates': 'Use when tuning online gradient updates.',
  'blog-writer': 'Use when writing a post. Do not use for payment pages or django apps.',
  'mint-curriculum': 'Use when turning a video course into lessons.',
}).map(([name, description]) => ({ name, description }));
const names = (goal, options) => pick(goal, shelf, options).map(p => p.name);

test('finds skills through inflection', () => {
  assert.deepEqual(terms('deploying Deploys'), terms('deploy deploy'));
  assert.equal(names('speed up slow postgres queries in a django app')[0], 'postgres-patterns');
});

test('understands plain wording', () => {
  const picks = names('a course site where people sign in and pay, with private student details');
  for (const name of ['auth-review', 'checkout-flow', 'privacy-basics'])
    assert.ok(picks.includes(name), `${name} missing from ${picks}`);
});

test('a description in everyday words is found as well as one in trade words', () => {
  const both = [
    { name: 'pocket', description: 'Use when someone wants a phone app.' },
    { name: 'compose', description: 'Use when writing Android views.' },
  ];
  assert.deepEqual(
    pick('a phone app', both).map(p => p.name),
    ['pocket', 'compose']
  );
});

test('a shop is a website that takes money, and "online" says nothing', () => {
  assert.deepEqual(names('an online shop').toSorted(), ['checkout-flow', 'web-pages']);
  assert.ok(!names('store files in the cloud').includes('checkout-flow'));
});

test('a skill is not matched by what it says it is not for', () => {
  assert.ok(!names('payment page').includes('blog-writer'));
});

test('returns nothing rather than something irrelevant', () => {
  assert.deepEqual(names('knit a jumper'), []);
  assert.deepEqual(pick('anything', []), []);
});

test('respects the limit and explains each pick', () => {
  const [first, ...rest] = pick('slow postgres queries', shelf, { limit: 1 });
  assert.equal(rest.length, 0);
  assert.ok(first.because.length > 1);
  assert.equal(first.cost, listingCost(first));
});
