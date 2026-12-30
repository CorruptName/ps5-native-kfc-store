'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..',
  'legacy-runtime-install.js'), 'utf8');
const ONE = 'KF0000-KFCB00000_00-0123456789ABCDEF';
const TWO = 'KF0000-KFCB00000_00-FEDCBA9876543210';
const CAP = '0123456789abcdef0123456789abcdef';
const NONCE = 'fedcba9876543210fedcba9876543210';

function native(state = 'ready', productId = '', queue = []) {
  return {v: 1, state, productId, progress: 0, bytes: 0, total: 0,
    queueOpen: state !== 'unavailable', queue,
    completedProductIds: [], reinstallableProductIds: []};
}

function accountArm(accountState = 'signed_in', grant = {
  v: 1, capability: CAP, epochHex: '0123456789abcdef',
  productIds: [ONE, TWO]
}) {
  return {v: 1, revision: 1, mode: 'sign_in',
    usernameEntered: false, passwordEntered: false,
    confirmEntered: false, signedOut: accountState !== 'signed_in',
    phase: 'idle', message: '', account: {state: accountState},
    installArm: grant, queue: null};
}

function fixture(actionsReady = true, productIds = [ONE, TWO]) {
  const logs = [], dispatches = [], refreshes = [], delays = [];
  const timers = new Map();
  let nextTimer = 0;
  function detailId(id) { return id === ONE ? 'detail-one' : id === TWO ?
    'detail-two' : 'detail-' + id.slice(-16); }
  function confirmationId(id) { return id === ONE ? 'confirm-one' :
    id === TWO ? 'confirm-two' : 'confirm-' + id.slice(-16); }
  const current = {routeName: 'StandaloneView', key: 'detail-1',
    params: {link: 'EMS_VIEW:detail-one'}};
  const nav = {navigatorRef: {current: {dispatch(action) {
    dispatches.push(action);
    current.params = action.params;
    return true;
  }}}, navigate() { return true; }, setParams() {},
  getCurrentRoute() { return current; }};
  const root = {
    __kfcStoreRuntimeFamilyActionCandidateV1: true,
    __kfcStoreAccountStateV1: {state: 'signed_in'},
    __kfcStoreFetchAdapterV1: {
      status() { return {installed: true, detailViewsEnabled: true}; },
      isSyntheticProductId(id) { return productIds.includes(id); },
      syntheticDetailViewId(id) { return productIds.includes(id) ?
        detailId(id) : null; }
    },
    KfcFullOverlay: {
      status() { return {active: true}; },
      detailViewId(id) { return detailId(id); },
      confirmationViewId(id) { return confirmationId(id); }
    },
    KfcDynamicBgsExperience: {roles() {
      return {state: 2, roles: {navigation: {exports: {default: nav}}}};
    }},
    KfcLegacyCompanions: {status() { return {roles: {actions: actionsReady}}; }},
    KfcColdBgsSeed: {refreshPublicViews(id) {
      refreshes.push(id); return true;
    }},
    console: {warn(line) { logs.push(line); }},
    setTimeout(fn, delay) { const id = ++nextTimer; timers.set(id, fn);
      delays.push(delay); return id; },
    clearTimeout(id) { timers.delete(id); },
    fetch() { return Promise.resolve({status: 200, json: () =>
      Promise.resolve(native())}); }
  };
  const context = vm.createContext(root);
  vm.runInContext(script, context);
  const observer = context.KfcLegacyRuntimeInstall;
  return {context, observer, logs, dispatches, refreshes, delays, current, nav,
    tick() { const id = timers.keys().next().value;
      if (id === undefined) return false;
      const fn = timers.get(id); timers.delete(id); fn(); return true; },
    tickLast() { const id = Array.from(timers.keys()).at(-1);
      if (id === undefined) return false;
      const fn = timers.get(id); timers.delete(id); fn(); return true; },
    timers() { return timers.size; },
    setActionsReady(value) { actionsReady = value; }};
}

function arm(f, productIds = [ONE, TWO]) {
  assert.equal(f.observer.armShapeAndNativeConfirmation({
    shapeAndNativeConfirmationVerified: true, capability: CAP,
    epochHex: '0123456789abcdef', productIds
  }), true);
  assert.equal(f.observer.setStatusNonce(NONCE), true);
}

test('native ready status repaints an already mounted exact detail once', () => {
  const f = fixture(); arm(f);
  assert.equal(f.observer.applyNativeStatus({
    ...native(), failedQueueItems: [], pressReceipt: null
  }), true, 'accept the full native coordinator status schema');
  assert.equal(f.context.__kfcStoreInstallStateV1.state, 'ready');
  assert.deepEqual(f.refreshes, [undefined],
    'native ready must rebuild every cold-cached product detail');
  assert.equal(f.dispatches.length, 1);
  assert.equal(f.dispatches[0].routeName, 'StandaloneView');
  assert.equal(f.dispatches[0].params.link, 'EMS_VIEW:detail-one');
  assert.equal(f.observer.applyNativeStatus(native()), true);
  assert.equal(f.dispatches.length, 1,
    'an unchanged status must not loop through detail remounts');
});

test('native ready before detail opening stays ready without remounting another route', () => {
  const f = fixture(); arm(f);
  f.current.params.link = 'EMS_VIEW:unrelated';
  assert.equal(f.observer.applyNativeStatus(native()), true);
  assert.equal(f.context.__kfcStoreInstallStateV1.state, 'ready');
  assert.equal(f.dispatches.length, 0);
  f.current.params.link = 'EMS_VIEW:detail-two';
  assert.equal(f.observer.match({type: 'NAVIGATE',
    targetType: 'EMS_VIEW', target: 'confirm-two'}), TWO,
  'a detail opened after native ready can use the already applied status');
});

test('exact detail action emits one native intent and opens progress only on receipt', () => {
  const f = fixture(); arm(f);
  assert.equal(f.logs[0], 'kfcir1|' + CAP + '|0123456789abcdef');
  assert.equal(f.observer.applyNativeStatus(native()), true);
  const action = {type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'confirm-one'};
  assert.equal(f.observer.match(action), ONE);
  assert.equal(f.observer.dispatch(ONE), true);
  assert.equal(f.logs[1], 'kfcsi3|' + CAP + '|0123456789ABCDEF|' +
    '0000000000000001');
  assert.equal(f.context.__kfcStoreInstallStateV1.state, 'dispatching');
  assert.equal(f.current.params.link, 'EMS_VIEW:detail-one');
  assert.equal(f.observer.dispatch(ONE), false);
  assert.equal(f.observer.applyNativeStatus(native('accepted', ONE)), true);
  assert.equal(f.current.params.link, 'EMS_VIEW:confirm-one');
  assert.equal(f.observer.status().pending, false);
  assert.equal(f.observer.status().emitted, 1);
  assert(f.refreshes.includes(ONE));
});

test('wrong route, unverified account, malformed native state and stale action refuse', () => {
  const f = fixture(); arm(f);
  assert.equal(f.observer.applyNativeStatus({...native(), v: 2}), false);
  const action = {type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'confirm-one'};
  assert.equal(f.observer.match(action), null);
  assert.equal(f.observer.applyNativeStatus(native()), true);
  f.current.params.link = 'EMS_VIEW:other-detail';
  assert.equal(f.observer.match(action), null);
  f.current.params.link = 'EMS_VIEW:detail-one';
  f.context.__kfcStoreAccountStateV1 = {state: 'signed_out'};
  assert.equal(f.observer.match(action), null);
  f.context.__kfcStoreAccountStateV1 = {state: 'signed_in'};
  assert.equal(f.observer.match(action), ONE);
  f.current.params.link = 'EMS_VIEW:detail-two';
  assert.equal(f.observer.dispatch(ONE), false);
  assert.equal(f.logs.filter(line => line.startsWith('kfcsi3|')).length, 0);
});

test('a committed confirmation remains identifiable after native admission goes stale', () => {
  const f = fixture(); arm(f);
  const action = {type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'confirm-two'};
  f.current.params.link = 'EMS_VIEW:detail-two';
  assert.equal(f.observer.confirmationProduct(action), TWO);
  assert.equal(f.observer.match(action), null,
    'without fresh native status the Install press is not authorized');
  const navigationBeforeRetry = f.dispatches.length;
  assert.equal(f.observer.retryConfirmationStatus(TWO), true);
  assert.equal(f.dispatches.length, navigationBeforeRetry,
    'a rejected press cannot synchronously remount during executeActions');
  assert.equal(f.logs.filter(line => line.startsWith('kfcsi3|')).length, 0,
    'status retry cannot emit a native install request');
  assert.equal(f.delays.at(-1), 0, 'read-only status is requested promptly');
  assert.equal(f.current.params.link, 'EMS_VIEW:detail-two',
    'the stale CTA does not open the confirmation page');
  assert.equal(f.observer.confirmationProduct({...action,
    target: 'sony-view'}), null);
});

test('a stale queue CTA repaints only after the read-only native reply', () => {
  const f = fixture(); arm(f);
  f.current.params.link = 'EMS_VIEW:detail-two';
  const now = Date.now();
  vm.runInContext(`Date.now = function () { return ${now}; };`, f.context);
  assert.equal(f.observer.applyNativeStatus(native('transferring', ONE)), true);
  const firstRender = f.dispatches.length;
  vm.runInContext(`Date.now = function () { return ${now + 6001}; };`,
    f.context);
  const action = {type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'confirm-two'};
  assert.equal(f.observer.match(action), null,
    'expired native proof prevents emitting the queued install');
  assert.equal(f.observer.retryConfirmationStatus(TWO), true);
  assert.equal(f.dispatches.length, firstRender,
    'the press stack never receives a nested Navigation/REPLACE');
  assert.equal(f.observer.applyNativeStatus(native('transferring', ONE)), true);
  assert.equal(f.dispatches.length, firstRender + 1,
    'the still-mounted detail repaints after a fresh native reply');
  assert.equal(f.current.params.link, 'EMS_VIEW:detail-two');
});

test('second product press becomes queued only after native active-job status', () => {
  const f = fixture(); arm(f);
  assert.equal(f.observer.applyNativeStatus(native('transferring', ONE)), true);
  f.current.params.link = 'EMS_VIEW:detail-two';
  const action = {type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'confirm-two'};
  assert.equal(f.observer.match(action), TWO);
  assert.equal(f.observer.dispatch(TWO), true);
  assert.equal(f.context.__kfcStoreInstallStateV1.pendingKind, 'queue');
  assert.equal(f.context.__kfcStoreInstallStateV1.pendingPhase, 'submitting');
  const queued = native('transferring', ONE,
    [{productId: TWO, position: 1}]);
  assert.equal(f.observer.applyNativeStatus(queued), true);
  assert.equal(f.context.__kfcStoreInstallStateV1.queue[0].productId, TWO);
  assert.equal(f.observer.status().pending, false);
  assert.equal(f.observer.status().queueLength, 1);
  assert.equal(f.observer.match(action), null);
});

test('one queue press preempts the idle status poll for prompt native feedback', async () => {
  const f = fixture(); arm(f);
  f.current.params.link = 'EMS_VIEW:detail-two';
  let fetches = 0;
  let reply = native('transferring', ONE);
  f.context.fetch = () => {
    ++fetches;
    return Promise.resolve({status: 200, json: () => Promise.resolve(reply)});
  };
  assert.equal(f.tick(), true, 'run the initial status poll');
  await new Promise(setImmediate);
  assert.equal(fetches, 1);
  assert.equal(f.delays.at(-1), 1000,
    'active transfer keeps native admission status fresh');
  const action = {type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'confirm-two'};
  assert.equal(f.observer.match(action), TWO);
  assert.equal(f.observer.dispatch(TWO), true);
  assert.equal(f.logs.filter(line => line.startsWith('kfcsi3|')).length, 1);
  assert.equal(f.delays.at(-1), 0,
    'the accepted press replaces the remaining idle timer immediately');
  reply = native('transferring', ONE,
    [{productId: TWO, position: 1}]);
  assert.equal(f.tickLast(), true, 'run the immediate receipt poll');
  await new Promise(setImmediate);
  assert.equal(fetches, 2);
  assert.equal(f.observer.status().pending, false);
  assert.equal(f.observer.status().queueLength, 1);
  assert.equal(f.logs.filter(line => line.startsWith('kfcsi3|')).length, 1,
    'feedback polling never replays the install press');
});

test('new Store executor resumes native press sequence without replaying it', () => {
  const first = fixture(); arm(first);
  assert.equal(first.observer.applyNativeStatus(native()), true);
  assert.equal(first.observer.match({type: 'NAVIGATE',
    targetType: 'EMS_VIEW', target: 'confirm-one'}), ONE);
  assert.equal(first.observer.dispatch(ONE), true);
  assert.equal(first.logs.at(-1).slice(-16), '0000000000000001');

  // A deep link starts another executor, while the native channel keeps its
  // replay counter and the last native press receipt for this bridge epoch.
  const second = fixture(); arm(second);
  second.current.params.link = 'EMS_VIEW:detail-two';
  assert.equal(second.observer.applyNativeStatus({
    ...native('transferring', ONE), pressReceipt: {
      sequence: '0000000000000001', state: 'queued'}
  }), true);
  assert.equal(second.observer.match({type: 'NAVIGATE',
    targetType: 'EMS_VIEW', target: 'confirm-two'}), TWO);
  assert.equal(second.observer.dispatch(TWO), true);
  assert.equal(second.logs.at(-1).slice(-16), '0000000000000002');
});

test('completed first Install keeps its receipt for the next Store executor', () => {
  const f = fixture(); arm(f);
  f.current.params.link = 'EMS_VIEW:detail-two';
  const completed = {...native('completed', ONE),
    completedProductIds: [ONE],
    pressReceipt: {sequence: '0000000000000001', state: 'queued'}};
  assert.equal(f.observer.applyNativeStatus({...completed,
    queueOpen: false}), true);
  const action = {type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'confirm-two'};
  assert.equal(f.observer.match(action), null,
    'a closed native scene must not enable a new press');
  assert.equal(f.observer.applyNativeStatus(completed), true);
  assert.equal(f.observer.match(action), TWO);
  assert.equal(f.observer.dispatch(TWO), true);
  assert.equal(f.logs.at(-1).slice(-16), '0000000000000002');
});

test('native sequence recovery preserves all 64 bits and queue wait is bounded', () => {
  const f = fixture(); arm(f);
  f.current.params.link = 'EMS_VIEW:detail-two';
  assert.equal(f.observer.applyNativeStatus({
    ...native('transferring', ONE), pressReceipt: {
      sequence: '0020000000000000', state: 'queued'}
  }), true);
  assert.equal(f.observer.match({type: 'NAVIGATE',
    targetType: 'EMS_VIEW', target: 'confirm-two'}), TWO);
  assert.equal(f.observer.dispatch(TWO), true);
  assert.equal(f.logs.at(-1).slice(-16), '0020000000000001');
  assert.equal(f.tick(), true, 'the queue confirmation deadline runs');
  assert.equal(f.context.__kfcStoreInstallStateV1.pendingPhase,
    'unconfirmed');
  assert.equal(f.observer.status().pending, true,
    'an unconfirmed request remains locked against duplicate presses');
  assert.equal(f.observer.match({type: 'NAVIGATE',
    targetType: 'EMS_VIEW', target: 'confirm-two'}), null);
  assert.equal(f.observer.applyNativeStatus({
    ...native('transferring', ONE,
      [{productId: TWO, position: 1}]),
    pressReceipt: {sequence: '0020000000000001', state: 'queued'}
  }), true);
  assert.equal(f.observer.status().pending, false);
  assert.equal(f.context.__kfcStoreInstallStateV1.queue[0].productId, TWO);
});

test('active transfer opens the queue action on every cached detail', () => {
  const f = fixture(); arm(f);
  assert.equal(f.observer.applyNativeStatus(native()), true);
  f.current.params.link = 'EMS_VIEW:detail-two';
  assert.equal(f.observer.applyNativeStatus(native('accepted', ONE)), true);
  assert.deepEqual(f.refreshes, [undefined, undefined],
    'ready and active transitions must rebuild all cached details');
  assert.equal(f.dispatches.at(-1).params.link, 'EMS_VIEW:detail-two',
    'an already-open second detail must repaint after queue opens');
  assert.equal(f.context.__kfcStoreInstallStateV1.queueOpen, true);
  const action = {type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'confirm-two'};
  assert.equal(f.observer.match(action), TWO);
  assert.equal(f.observer.applyNativeStatus(native('transferring', ONE)), true);
  assert.equal(f.refreshes.at(-1), undefined,
    'active phase transition refreshes the queue action once');
  const count = f.refreshes.length;
  assert.equal(f.observer.applyNativeStatus(native('transferring', ONE)), true);
  assert.equal(f.refreshes.length, count,
    'ordinary progress polls do not rebuild views while another detail is mounted');
});

test('background transfer leaves a 46-product cached experience unchanged', () => {
  const products = [ONE, TWO, ...Array.from({length: 44}, (_, index) =>
    'KF0000-KFCB00000_00-' + (index + 1).toString(16).toUpperCase()
      .padStart(16, '0'))];
  const f = fixture(true, products); arm(f, products);
  f.current.params.link = 'EMS_VIEW:catalog';
  assert.equal(f.observer.applyNativeStatus(native('transferring', ONE)), true);
  assert.deepEqual(f.refreshes, [undefined],
    'the first native state still rebuilds cached actions for all products');
  for (let tick = 1; tick <= 12; ++tick) {
    assert.equal(f.observer.applyNativeStatus({...native('transferring', ONE),
      bytes: tick * 65536, total: 20000000000}), true);
  }
  assert.equal(f.refreshes.length, 1,
    'progress-only ticks never replace the experience while browsing');
  assert.equal(f.dispatches.length, 0);
  f.current.params.link = 'EMS_VIEW:confirm-one';
  assert.equal(f.observer.applyNativeStatus({...native('transferring', ONE),
    bytes: 13 * 65536, total: 20000000000}), true);
  assert.equal(f.refreshes.at(-1), ONE,
    'a mounted progress view still receives the next progress tick');
  assert.equal(f.refreshes.length, 2);
  f.current.params.link = 'EMS_VIEW:detail-one';
  assert.equal(f.observer.applyNativeStatus({...native('transferring', ONE),
    bytes: 14 * 65536, total: 20000000000}), true);
  assert.equal(f.refreshes.at(-1), ONE,
    'a newly mounted active detail also receives the next progress tick');
  assert.equal(f.refreshes.length, 3);
});

test('runtime-family status polls every second during transfer, then backs off',
  async () => {
    const f = fixture(); arm(f);
    let reply = native('transferring', ONE);
    f.context.fetch = () => Promise.resolve({status: 200,
      json: () => Promise.resolve(reply)});
    assert.equal(f.tick(), true);
    await new Promise(setImmediate);
    assert.equal(f.delays.at(-1), 1000,
      'active transfer keeps native status proof fresh for newly opened details');
    reply = native('ready');
    assert.equal(f.tick(), true);
    await new Promise(setImmediate);
    assert.equal(f.delays.at(-1), 3000,
      'idle Store retains its lower-cost status cadence');
  });

test('late actions role reports readiness within a bounded timer', () => {
  const f = fixture(false); arm(f);
  assert.equal(f.observer.status().state, 'armed');
  assert.equal(f.logs.length, 0);
  f.setActionsReady(true);
  assert.equal(f.tick(), true);
  assert.equal(f.observer.status().state, 'ready');
  assert.equal(f.logs[0], 'kfcir1|' + CAP + '|0123456789abcdef');
  f.observer.uninstall();
  assert.equal(f.observer.status().state, 'stopped');
  assert.equal(f.timers(), 0);
  assert.equal(f.context.KfcLegacyRuntimeInstall, undefined);
  assert.equal(f.context.__kfcStoreInstallPressObserverV1, undefined);
  assert.equal(f.context.__kfcStoreLegacyInstallActionV1, undefined);
});

test('nonce-bound status poll uses only the runtime-family loopback', async () => {
  const f = fixture();
  let requested = '';
  f.context.fetch = url => {
    requested = url;
    return Promise.resolve({status: 200, json: () => Promise.resolve(native())});
  };
  arm(f);
  assert.equal(f.observer.setStatusNonce('0'.repeat(32)), false);
  assert.equal(f.tick(), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requested,
    'http://127.0.0.1:19183/kfc-store-install/v1/' + NONCE);
  assert.equal(f.observer.status().accepted, 1);
  assert.equal(f.context.__kfcStoreInstallStateV1.state, 'ready');
  f.observer.uninstall();
  assert.equal(f.timers(), 0);
});

test('early nonce polls account endpoint and arms only on signed-in native grant',
  async () => {
    const f = fixture();
    const urls = [];
    let grant = accountArm('signed_out', null);
    f.context.fetch = url => {
      urls.push(url);
      return Promise.resolve({status: 200, json: () =>
        Promise.resolve(url.includes('kfc-store-account/') ? grant : native())});
    };
    assert.equal(f.observer.setStatusNonce(NONCE), true);
    assert.equal(f.observer.status().state, 'idle');
    assert.equal(f.tick(), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(urls[0],
      'http://127.0.0.1:19183/kfc-store-account/v1/' + NONCE);
    assert.equal(f.observer.status().state, 'idle');
    assert.equal(f.logs.length, 0);
    assert.equal(f.delays.at(-1), 500,
      'a cold account grant retries briefly before steady polling');
    grant = accountArm();
    assert.equal(f.tick(), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.observer.status().armPolls, 2);
    assert.equal(f.observer.status().armRejected, 0);
    assert.equal(f.observer.status().state, 'ready');
    assert.equal(f.observer.status().armAccepted, 1);
    assert.equal(f.logs[0], 'kfcir1|' + CAP + '|0123456789abcdef');
    assert.equal(f.tick(), true);
    await new Promise(resolve => setImmediate(resolve));
    assert(urls.some(url => url ===
      'http://127.0.0.1:19183/kfc-store-install/v1/' + NONCE));
    assert.equal(f.context.__kfcStoreInstallStateV1.state, 'ready');
    f.observer.uninstall();
    assert.equal(f.timers(), 0);
  });

test('cold status errors retry promptly for three attempts, then back off',
  async () => {
    const f = fixture(); arm(f);
    f.context.fetch = () => Promise.reject(Error('temporary loopback error'));
    for (let attempt = 1; attempt <= 4; ++attempt) {
      assert.equal(f.tick(), true);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(f.delays.at(-1), attempt <= 3 ? 500 : 3000);
    }
    assert.equal(f.observer.status().pollErrors, 4);
    f.observer.uninstall();
  });

test('account grant with missing local sign-in or malformed product stays locked',
  async () => {
    const f = fixture();
    let grant = accountArm();
    f.context.__kfcStoreAccountStateV1 = {state: 'pending'};
    f.context.fetch = () => Promise.resolve({status: 200,
      json: () => Promise.resolve(grant)});
    assert.equal(f.observer.setStatusNonce(NONCE), true);
    assert.equal(f.tick(), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.observer.status().state, 'idle');
    assert.equal(f.observer.status().armRejected, 1);
    f.context.__kfcStoreAccountStateV1 = {state: 'signed_in'};
    grant = accountArm('signed_in', {...grant.installArm,
      productIds: [ONE, ONE]});
    assert.equal(f.tick(), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.observer.status().state, 'idle');
    assert.equal(f.observer.status().armRejected, 2);
    grant = accountArm();
    assert.equal(f.tick(), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.observer.status().state, 'ready');
    assert.equal(f.observer.status().armAccepted, 1);
    f.observer.uninstall();
  });

test('unknown product and duplicate queue entries cannot repaint Install', () => {
  const f = fixture(); arm(f);
  assert.equal(f.observer.applyNativeStatus(native('ready',
    'KF0000-KFCB00000_00-AAAAAAAAAAAAAAAA')), false);
  assert.equal(f.observer.applyNativeStatus(native('transferring', ONE,
    [{productId: TWO, position: 1},
      {productId: TWO, position: 2}])), false);
  assert.equal(f.context.__kfcStoreInstallStateV1, undefined);
  assert.equal(f.observer.status().rejected, 2);
});

test('module is inert without the explicit action candidate flag', () => {
  const context = vm.createContext({});
  vm.runInContext(script, context);
  assert.equal(context.KfcLegacyRuntimeInstall, undefined);
  assert.equal(context.__kfcStoreLegacyInstallActionV1, undefined);
});

test('numeric navigation mask distinguishes missing route and dispatch methods', () => {
  const f = fixture();
  assert.equal(f.observer.status().navigationMask, 15);
  arm(f);
  assert.equal(f.observer.status().navigationMask, 239);
  delete f.nav.getCurrentRoute;
  assert.equal(f.observer.status().navigationMask & 2, 0);
  assert.equal(f.observer.status().navigationMask & 16, 0);
  delete f.nav.navigatorRef.current.dispatch;
  assert.equal(f.observer.status().navigationMask & 8, 0);
  f.observer.uninstall();
});
