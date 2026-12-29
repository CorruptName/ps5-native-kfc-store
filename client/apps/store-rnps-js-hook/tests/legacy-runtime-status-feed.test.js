'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname,
  '../legacy-runtime-status-feed.js'), 'utf8');
const product = 'KF0000-KFCB00000_00-0123456789ABCDEF';
const queue = progress => ({version: 1, online: true, truncated: false,
  unmappedCount: 0, items: [{productId: product, phase: 'downloading',
    bytes: progress, total: 100, progress, stalled: false}]});
const saved = {version: 1, items: [product]};
const signedIn = {v: 1, account: {state: 'signed_in'},
  queue: queue(10), saved};
const signedOut = {v: 1, account: {state: 'signed_out'},
  queue: null, saved: null};

async function run() {
  let nextId = 1, refreshes = 0, queueRefreshes = 0;
  const timers = new Map(), replies = [];
  const context = {
    Promise, JSON, Object, Number, Reflect, Array, Error,
    console: {log() {}},
    setTimeout(callback) { const id = nextId++; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); },
    fetch(url) {
      assert.match(url, /^http:\/\/127\.0\.0\.1:19183\/kfc-store-public\/v1\/[0-9a-f]{32}$/);
      const payload = replies.shift();
      assert.notEqual(payload, undefined);
      return Promise.resolve({status: 200, text: () => Promise.resolve(
        JSON.stringify(payload))});
    },
    KfcColdBgsSeed: {
      refreshPublicViews() { ++refreshes; return true; },
      refreshQueueViews() { ++queueRefreshes; return true; }
    }
  };
  context.globalThis = context;
  vm.runInNewContext(source, context);
  const feed = context.__kfcStoreRuntimePublicFeedV1;
  assert.equal(feed.arm({nonce: '00112233445566778899aabbccddeeff'}), true);
  const fire = async () => {
    const [id, callback] = timers.entries().next().value;
    timers.delete(id);
    callback();
    await new Promise(resolve => setImmediate(resolve));
  };
  replies.push(signedIn);
  await fire();
  assert.equal(context.__kfcStoreQueueStateV1.items[0].progress, 10);
  assert.equal(refreshes, 1);
  assert.equal(feed.status().accepted, 1);
  replies.push({...signedIn, queue: queue(65)});
  await fire();
  assert.equal(context.__kfcStoreQueueStateV1.items[0].progress, 65);
  assert.equal(refreshes, 1);
  assert.equal(queueRefreshes, 1);
  replies.push({...signedIn, queue: queue(65),
    saved: {version: 1, items: []}});
  await fire();
  assert.equal(refreshes, 2, 'saved items still refresh dependent views');
  assert.equal(queueRefreshes, 1);
  replies.push(signedOut);
  await fire();
  assert.equal(context.__kfcStoreAccountStateV1.state, 'signed_out');
  assert.equal(context.__kfcStoreQueueStateV1, null);
  assert.equal(context.__kfcStoreSavedStateV1, null);
  assert.equal(refreshes, 3);
  assert.equal(queueRefreshes, 1);
  replies.push({v: 1, account: {state: 'signed_in', token: 'private'},
    queue: queue(90), saved});
  await fire();
  assert.equal(context.__kfcStoreAccountStateV1.state, 'signed_out');
  assert.equal(refreshes, 3);
  assert.equal(queueRefreshes, 1);
  assert.equal(feed.status().rejected, 1);
  feed.stop();
  assert.equal(feed.status().active, false);
  assert.equal(timers.size, 0);
}

async function runColdStartRetries() {
  let now = 10000, nextId = 1, refreshes = 0;
  const timers = new Map(), outcomes = [];
  const context = {
    Promise, JSON, Object, Number, Reflect, Array, Error,
    Date: {now() { return now; }},
    console: {log() {}},
    setTimeout(callback, delay) {
      const id = nextId++;
      timers.set(id, {callback, delay});
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    fetch() {
      const outcome = outcomes.shift();
      assert.notEqual(outcome, undefined);
      if (outcome === 'fail') return Promise.reject(new Error('offline'));
      if (outcome === 'wait') return new Promise(() => {});
      return Promise.resolve({status: 200,
        text: () => Promise.resolve(JSON.stringify(outcome))});
    },
    KfcColdBgsSeed: {refreshPublicViews() { ++refreshes; return true; }}
  };
  context.globalThis = context;
  vm.runInNewContext(source, context);
  const feed = context.__kfcStoreRuntimePublicFeedV1;
  function nextDelay() {
    assert.equal(timers.size, 1);
    return timers.values().next().value.delay;
  }
  async function fire() {
    assert.equal(timers.size, 1);
    const [id, entry] = timers.entries().next().value;
    timers.delete(id);
    now += entry.delay;
    entry.callback();
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(feed.arm({nonce: '00112233445566778899aabbccddeeff'}), true);
  assert.equal(nextDelay(), 250);
  for (let i = 0; i < 3; ++i) {
    outcomes.push('fail');
    await fire();
    assert.equal(nextDelay(), 500);
  }
  outcomes.push('fail');
  await fire();
  assert.equal(nextDelay(), 5000);
  outcomes.push(signedIn);
  await fire();
  assert.equal(refreshes, 1);
  assert.equal(feed.status().firstAcceptedMs, now - 10000);
  assert.equal(feed.status().coldFailures, 3);
  assert.equal(nextDelay(), 3000);
  outcomes.push({...signedIn, queue: queue(65)});
  await fire();
  assert.equal(refreshes, 2,
    'an older seed helper keeps the full-refresh fallback');
  assert.equal(nextDelay(), 3000);
  outcomes.push('fail');
  await fire();
  assert.equal(nextDelay(), 5000);
  feed.stop();
  assert.equal(timers.size, 0);

  // A new executor gets a fresh bounded cold window. A hung request still
  // has one watchdog and one retry timer, never overlapping requests.
  assert.equal(feed.arm({nonce: 'ffeeddccbbaa99887766554433221100'}), true);
  assert.equal(nextDelay(), 250);
  outcomes.push('wait');
  await fire();
  assert.equal(nextDelay(), 2000);
  await fire();
  assert.equal(nextDelay(), 500);
  assert.equal(feed.status().coldFailures, 1);
  feed.stop();
  assert.equal(timers.size, 0);
}

async function runMountedCartRepaint() {
  const CART = '4b464355-544c-8000-8003-4b464355544c';
  let nextId = 1;
  const timers = new Map(), replies = [], dispatches = [];
  const stack = [
    {routeName: 'Store', key: 'browse', params: {}},
    {routeName: 'StandaloneView', key: 'other',
      params: {link: 'EMS_VIEW:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}}
  ];
  const navigator = {dispatch(action) {
    dispatches.push(action);
    assert.equal(action.type, 'Navigation/REPLACE');
    assert.equal(action.key, stack.at(-1).key);
    stack[stack.length - 1] = {routeName: action.routeName,
      key: action.key, params: action.params};
    return true;
  }};
  const service = {getCurrentRoute() { return stack.at(-1); },
    navigatorRef: {current: navigator}};
  const context = {
    Promise, JSON, Object, Number, Reflect, Array, Error,
    console: {log() {}},
    setTimeout(callback, delay) {
      const id = nextId++;
      timers.set(id, {callback, delay});
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    fetch() {
      const payload = replies.shift();
      assert.notEqual(payload, undefined);
      return Promise.resolve({status: 200,
        text: () => Promise.resolve(JSON.stringify(payload))});
    },
    KfcFullOverlay: {status: () => ({active: true}),
      utilityViewIds: () => ({cart: CART})},
    KfcDynamicBgsExperience: {roles: () => ({state: 2, roles:
      {navigation: {exports: {NavigationService: service}}}})},
    KfcColdBgsSeed: {
      refreshPublicViews() { return true; },
      refreshQueueViews() { return true; },
      cartViewSignature() {
        return String(context.__kfcStoreQueueStateV1?.items[0]?.progress || 0);
      }
    }
  };
  context.globalThis = context;
  vm.runInNewContext(source, context);
  const feed = context.__kfcStoreRuntimePublicFeedV1;
  async function fire(delay) {
    const entry = [...timers.entries()].find(([, timer]) =>
      timer.delay === delay);
    assert(entry, `expected a ${delay} ms timer`);
    timers.delete(entry[0]);
    entry[1].callback();
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(feed.arm({nonce: '00112233445566778899aabbccddeeff'}), true);
  replies.push(signedIn);
  await fire(250);
  assert.equal(dispatches.length, 0,
    'an offscreen queue update cannot remount a foreign route');
  stack[1] = {routeName: 'StandaloneView', key: 'cart',
    params: {link: 'EMS_VIEW:' + CART, exitOnBack: true}};
  replies.push({...signedIn, queue: queue(65)});
  await fire(3000);
  assert.equal(dispatches.length, 0,
    'fetch callback must not synchronously dispatch navigation');
  await fire(0);
  assert.equal(dispatches.length, 1);
  assert.equal(dispatches[0].params.link, 'EMS_VIEW:' + CART);
  assert.equal(dispatches[0].params.exitOnBack, true);
  assert.equal(stack.length, 2, 'Cart repaint replaces, not pushes');
  assert.equal(feed.status().cartRepaints, 1);
  replies.push({...signedIn, queue: queue(65)});
  await fire(3000);
  assert.equal(dispatches.length, 1,
    'an unchanged Cart display cannot remount');
  stack.pop();
  assert.equal(stack.at(-1).key, 'browse', 'Back returns to prior route');
  replies.push({...signedIn, queue: queue(75)});
  await fire(3000);
  assert.equal(dispatches.length, 1,
    'offscreen progress cannot remount Store navigation');
  feed.stop();
  assert.equal(timers.size, 0);
}

run().then(runColdStartRetries).then(runMountedCartRepaint).catch(error => {
  console.error(error); process.exitCode = 1;
});
