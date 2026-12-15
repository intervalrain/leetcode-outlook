import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { fakeStorage, load } from './load.mjs';

let now, tick, storage, seen, timer;

// A clock the test moves by hand. `tick` is the timer's interval callback while it runs, else null.
function create() {
  const { LCOTimer } = load('src/timer.js', {
    localStorage: storage,
    Date: { now: () => now },
    setInterval: (fn) => ((tick = fn), 1),
    clearInterval: () => (tick = null),
  });
  return LCOTimer.create((time) => (seen = time));
}

function advance(seconds) {
  for (let i = 0; i < seconds; i++) {
    now += 1000;
    tick?.();
  }
}

beforeEach(() => {
  now = 1_000_000;
  tick = null;
  seen = undefined;
  storage = fakeStorage();
  timer = create();
});

test('counts while a problem is open and reports each second', () => {
  timer.open('two-sum');
  advance(5);
  assert.equal(timer.elapsed(), 5000);
  assert.equal(seen.ms, 5000);
  assert.equal(seen.running, true);
});

test('keeps a separate time per problem, also after a page reload', () => {
  timer.open('two-sum');
  advance(5);
  timer.open('add-two-numbers');
  advance(2);
  assert.equal(timer.elapsed(), 2000);
  timer.close();
  assert.equal(seen, null);

  timer = create();
  timer.open('two-sum');
  assert.equal(timer.elapsed(), 5000);
});

test('stays paused when the problem is reopened', () => {
  timer.open('two-sum');
  advance(3);
  timer.toggle();
  advance(10);
  timer.open('two-sum');
  advance(10);
  assert.equal(timer.elapsed(), 3000);
  assert.equal(seen.running, false);
  timer.toggle();
  advance(1);
  assert.equal(timer.elapsed(), 4000);
});

test('reset starts again from zero', () => {
  timer.open('two-sum');
  advance(3);
  timer.toggle();
  timer.reset();
  assert.equal(timer.elapsed(), 0);
  assert.equal(seen.running, true);
});

test('the boss key stops the clock without pausing the problem', () => {
  timer.open('two-sum');
  advance(3);
  timer.setAway(true);
  advance(10);
  timer.setAway(false);
  advance(1);
  assert.equal(timer.elapsed(), 4000);
});

test('counts at most 90 seconds for a gap, such as when the computer sleeps', () => {
  timer.open('two-sum');
  now += 3_600_000;
  tick();
  assert.equal(timer.elapsed(), 90_000);
});

test('finish freezes the submitted problem, not the one opened since', () => {
  timer.open('two-sum');
  advance(8);
  timer.open('add-two-numbers');
  timer.finish('two-sum', 8000);
  advance(2);
  assert.equal(timer.elapsed(), 2000);
  assert.equal(seen.running, true);

  timer.open('two-sum');
  advance(5);
  assert.equal(timer.elapsed(), 8000);
  assert.equal(seen.running, false);
});

test('corrupted saved data counts as zero', () => {
  storage.setItem('lco:time:two-sum', '{oops');
  timer.open('two-sum');
  assert.equal(timer.elapsed(), 0);
});
