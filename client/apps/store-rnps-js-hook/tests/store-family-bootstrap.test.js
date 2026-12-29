'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function read(name) {
  return fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
}
const scripts = [
  'native-capability-classifier.js',
  'legacy-bgs-capability-classifier.js',
  'legacy-bgs-role-resolver.js',
  'store-runtime-family-selector.js',
  'native-delivery-captured.js',
  'store-family-bootstrap.js'
].map(read);

function harness({entry = 605, count = 1764, bgs = 1108,
  owner = 49, client = 854, delivery = 367, facade = 95,
  family = 'native', requestEarly = false, duplicate = false,
  throwEntry = false, unrelatedCalls = 0} = {}) {
  const timers = new Map();
  let nextTimer = 9;
  const context = vm.createContext({
    setTimeout(fn, delay) {
      const id = nextTimer++;
      timers.set(id, {fn, delay});
      return id;
    },
    clearTimeout(id) { timers.delete(id); }
  });
  for (const source of scripts) vm.runInContext(source, context);
  vm.runInContext(`
    var calls = {entry: 0, native: 0, bgs: 0, companion: 0, arm: 0,
      attach: 0, require: 0, stop: 0, fullUninstall: 0,
      adapterUninstall: 0, restoredAtCompanion: false};
    __kfcStoreRuntimeFamilyStatusV1 = {emit() {
      calls.emitted = KfcStoreFamilyBootstrap.status().state;
      calls.emittedReason = KfcStoreFamilyBootstrap.status().reason;
      calls.emittedBeforeCleanup = calls.adapterUninstall === 0;
    }};
    var initialCall = Function.prototype.call;
    var initialFetch = function () { return 'native-fetch'; };
    fetch = function () { return 'kfc-fetch'; };
    KfcFullOverlay = {uninstall() { ++calls.fullUninstall; }};
    __kfcStoreFetchAdapterV1 = {uninstall() {
      ++calls.adapterUninstall; fetch = initialFetch;
    }};
    __kfcStoreVisualJsonV1 = '{}';
    KfcTen20NativeSeed = {
      makeSeed() { return {experience: {}, profile: {}}; },
      validSeed() { return true; },
      armDelivery() { ++calls.arm; return {stop() { ++calls.stop; }}; },
      attachSearch() { ++calls.attach; }
    };
    KfcDynamicBgsExperience = {
      armCaptured() { ++calls.bgs; return true; },
      uninstall() { ++calls.stop; }
    };
    KfcLegacyCompanions = {
      armCaptured() {
        ++calls.companion;
        calls.restoredAtCompanion = Function.prototype.call === initialCall;
        return true;
      },
      uninstall() { ++calls.stop; }
    };
    var modules = new Array(${count}), cache = {};
    function req(id) {
      ++calls.require;
      if (cache[id]) return cache[id].exports;
      var module = cache[id] = {i: id, exports: {}};
      modules[id].call(module.exports, module, module.exports, req);
      return module.exports;
    }
    req.s = ${entry}; req.m = modules; req.c = cache;
    modules[${client}] = function (module, exports) {
      class Client { getExperience() {} getView() {} }
      exports.default = Client;
    };
    modules[${delivery}] = function (module, exports) {
      class Delivery { getExperience() {} getProfile() {} }
      exports.default = Delivery;
    };
    modules[${owner}] = function (module, exports, innerRequire) {
      var Client = innerRequire(${client}).default;
      var Delivery = innerRequire(${delivery}).default;
      var made = new Client(); made.clientID = 'live';
      made.delivery = new Delivery(); made.currentExperience = null;
      exports.client = made;
    };
    modules[${facade}] = function (module, exports) {
      exports.fetchExperience = function (options) {
        ++calls.native; return {options: options};
      };
      exports.fetchView = function () { ++calls.native; return {}; };
    };
    modules[${bgs}] = function (module, exports) {
      class Source {
        constructor() { this._cache = null; }
        loadBgsExperience() { return Promise.resolve(); }
      }
      exports.default = Source;
    };
    ${duplicate ? `modules[${bgs + 1}] = function (module, exports) {
      class Other { loadBgsExperience() {} }
      exports.default = Other;
    };` : ''}
    modules[${entry}] = function (module, exports, innerRequire) {
      ++calls.entry;
      ${throwEntry ? `throw Error('entry exploded');` :
    family === 'native' ? `
      var facade = innerRequire(${facade});
      ${requestEarly ? 'facade.fetchExperience({});' : ''}
      for (var unrelated = 0; unrelated < ${unrelatedCalls}; ++unrelated)
        Object.prototype.hasOwnProperty.call(exports, 'absent');
      innerRequire(${owner});
      exports.facade = facade;
    ` : family === 'native-late-owner' ? `
      var facade = innerRequire(${facade});
      for (var unrelated = 0; unrelated < ${unrelatedCalls}; ++unrelated)
        Object.prototype.hasOwnProperty.call(exports, 'absent');
      exports.facade = facade;
    ` : family === 'legacy' || family === 'legacy-throw' ? `
      ${duplicate ? `innerRequire(${bgs + 1});` : ''}
      exports.Source = innerRequire(${bgs}).default;
      ${family === 'legacy-throw' ? `throw Error('after handoff');` : ''}
    ` : family === 'mixed' ? `
      innerRequire(${owner});
      exports.Source = innerRequire(${bgs}).default;
      exports.facade = innerRequire(${facade});
    ` : family === 'mixed-bgs-first' ? `
      exports.Source = innerRequire(${bgs}).default;
      innerRequire(${owner});
      exports.facade = innerRequire(${facade});
    ` : 'exports.value = 1;'}
    };
  `, context);
  return {
    context,
    api: context.KfcStoreFamilyBootstrap,
    native: context.KfcNativeDeliveryCaptured,
    originalCall: vm.runInContext('Function.prototype.call', context),
    currentCall: () => vm.runInContext('Function.prototype.call', context),
    runEntry: () => vm.runInContext(`req(${entry})`, context),
    fireTimer() {
      const match = [...timers].find(([, item]) => item.delay === 3000);
      assert.ok(match, 'three-second bound is armed');
      timers.delete(match[0]); match[1].fn();
    },
    fireRescan(delay) {
      const match = [...timers].find(([, item]) => item.delay === delay);
      assert.ok(match, `rescan ${delay} is armed`);
      timers.delete(match[0]); match[1].fn();
    },
    timerArmed: () => [...timers.values()].some(item =>
      item.delay === 3000)
  };
}

test('one observer captures shifted native facade before its first fetch', () => {
  for (const ids of [
    {entry: 17, count: 311, owner: 72, client: 74,
      delivery: 75, facade: 76, bgs: 81},
    {entry: 718, count: 1911, owner: 1103, client: 302,
      delivery: 1711, facade: 71, bgs: 79}
  ]) {
    const h = harness(ids);
    assert.equal(h.api.arm({activeStorePrelude: true}), true);
    const exports = h.runEntry();
    assert.equal(h.api.status().family, 2);
    assert.equal(h.api.status().handoffs, 1);
    assert.equal(h.currentCall(), h.originalCall);
    assert.equal(h.context.calls.arm, 0);
    const value = exports.facade.fetchExperience({});
    assert.equal(value.options.age, 18);
    assert.equal(h.context.calls.arm, 1);
    assert.equal(h.context.calls.attach, 1);
    assert.equal(h.context.calls.native, 1);
    assert.equal(h.native.status().state, 3);
    assert.equal(h.context.calls.entry, 1);
  }
});

test('native request before owner proof passes through; later proof still gates delivery', () => {
  const h = harness({requestEarly: true});
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  assert.equal(h.api.status().family, 2);
  assert.equal(h.context.calls.arm, 0);
  assert.equal(h.native.status().state, 2);
  exports.facade.fetchExperience({});
  assert.equal(h.context.calls.arm, 1);
  assert.equal(h.context.calls.native, 2);
  assert.equal(h.native.status().state, 3);
  assert.equal(h.currentCall(), h.originalCall);
});

test('preloaded shifted native facade is decorated before entry executes', () => {
  const h = harness({entry: 718, count: 1911, owner: 1103,
    client: 302, delivery: 1711, facade: 71, bgs: 79});
  vm.runInContext('req(71)', h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  assert.equal(h.api.status().family, 2);
  assert.equal(h.currentCall(), h.originalCall);
  exports.facade.fetchExperience({});
  assert.equal(h.context.calls.arm, 1);
});

test('visual-only native handoff arms delivery without Search action hook', () => {
  const h = harness();
  vm.runInContext('__kfcStoreRuntimeFamilyVisualOnlyV1 = true', h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  assert.equal(h.api.status().family, 2);
  exports.facade.fetchExperience({});
  assert.equal(h.context.calls.arm, 1);
  assert.equal(h.context.calls.attach, 0);
});

function armRuntimeActionStubs(h) {
  vm.runInContext(`
    __kfcStoreRuntimeFamilyVisualOnlyV1 = true;
    __kfcStoreRuntimeFamilyActionCandidateV1 = true;
    __kfcNativeDynamicCandidateV1 = true;
    calls.searchDisarmed = calls.accountDisarmed =
      calls.installDisarmed = calls.accountDetached = 0;
    KfcTen20NativeInstall = {status() { return {state: 'idle'}; }};
    KfcTen20NativeSearch = {detach() { ++calls.accountDetached; }};
    KfcLegacyRuntimeSearch = {
      prepareNative() { return true; },
      switchToNative() { ++calls.searchDisarmed; return true; }
    };
    KfcLegacyRuntimeAccount = {
      prepareNative() { return true; },
      switchToNative() { ++calls.accountDisarmed; return true; }
    };
    KfcLegacyRuntimeInstall = {
      uninstall() { ++calls.installDisarmed; }
    };
    __kfcStoreInstallPressObserverV1 = KfcLegacyRuntimeInstall;
  `, h.context);
}

test('runtime actions dispatch only after the live native family proof', () => {
  const h = harness();
  armRuntimeActionStubs(h);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  assert.equal(h.api.status().family, 2);
  assert.equal(h.context.calls.attach, 0);
  assert.equal(h.context.calls.searchDisarmed, 0);
  assert.equal(h.context.calls.accountDisarmed, 0);
  assert.equal(h.context.calls.installDisarmed, 0);
  exports.facade.fetchExperience({});
  assert.equal(h.native.status().state, 3);
  assert.equal(h.context.calls.attach, 1);
  assert.equal(h.context.calls.searchDisarmed, 1);
  assert.equal(h.context.calls.accountDisarmed, 1);
  assert.equal(h.context.calls.installDisarmed, 1);
  assert.equal(h.context.__kfcStoreInstallPressObserverV1,
    h.context.KfcTen20NativeInstall);
  assert.equal(h.context.__kfcTen20NativeInstallCandidateV1, true);
});

test('native action handoff fails closed when a nonce transfer fails', () => {
  const h = harness();
  armRuntimeActionStubs(h);
  vm.runInContext(`KfcLegacyRuntimeAccount.prepareNative = function () {
    return false;
  };`, h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  exports.facade.fetchExperience({});
  assert.equal(h.native.status().state, 3);
  // Account refusal occurs before native Search is prepared, so no partial
  // Search adapter needs detaching and the legacy action state stays intact.
  assert.equal(h.context.calls.accountDetached, 0);
  assert.equal(h.context.calls.installDisarmed, 0);
  assert.equal(h.context.calls.attach, 0);
  assert.equal(h.context.__kfcTen20NativeInstallCandidateV1, undefined);
  assert.equal(h.context.__kfcStoreInstallPressObserverV1,
    h.context.KfcLegacyRuntimeInstall);
});

test('native action handoff retries a transient Account preparation refusal', () => {
  const h = harness();
  armRuntimeActionStubs(h);
  vm.runInContext(`
    calls.accountPrepares = 0;
    KfcLegacyRuntimeAccount.prepareNative = function () {
      return ++calls.accountPrepares > 1;
    };
  `, h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  exports.facade.fetchExperience({});
  assert.equal(h.native.status().state, 3);
  assert.equal(h.native.status().actionAttempt, 1);
  assert.equal(h.native.status().actionReason, 3);
  assert.equal(h.context.calls.searchDisarmed, 0);
  assert.equal(h.context.calls.accountDisarmed, 0);
  assert.equal(h.context.calls.attach, 0);
  h.fireRescan(0);
  assert.equal(h.native.status().actionAttempt, 2);
  assert.equal(h.native.status().actionReady, 1);
  assert.equal(h.context.calls.searchDisarmed, 1);
  assert.equal(h.context.calls.accountDisarmed, 1);
  assert.equal(h.context.calls.installDisarmed, 1);
  assert.equal(h.context.calls.attach, 1);
});

test('runtime action opt-in cannot attach on a legacy family', () => {
  const legacy = harness({family: 'legacy'});
  armRuntimeActionStubs(legacy);
  assert.equal(legacy.api.arm({activeStorePrelude: true}), true);
  legacy.runEntry();
  assert.equal(legacy.api.status().family, 3);
  assert.equal(legacy.context.calls.attach, 0);
  assert.equal(legacy.context.calls.searchDisarmed, 0);
  assert.equal(legacy.context.calls.installDisarmed, 0);
  assert.equal(legacy.context.__kfcStoreInstallPressObserverV1,
    legacy.context.KfcLegacyRuntimeInstall);

  const ambiguous = harness({family: 'mixed'});
  armRuntimeActionStubs(ambiguous);
  assert.equal(ambiguous.api.arm({activeStorePrelude: true}), true);
  const mixed = ambiguous.runEntry();
  assert.equal(ambiguous.api.status().state, 5,
    JSON.stringify(ambiguous.api.status()));
  assert.equal(ambiguous.api.status().family, 0);
  mixed.facade.fetchExperience({});
  assert.equal(ambiguous.context.calls.attach, 0);
  assert.equal(ambiguous.context.calls.searchDisarmed, 0);
});

test('late duplicate facade before the first request rejects delivery', () => {
  const h = harness();
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  vm.runInContext(`modules[96] = function () {};
    cache[96] = {i: 96, exports: {
      fetchExperience() {}, fetchView() {}
    }};`, h.context);
  exports.facade.fetchExperience({});
  assert.equal(h.context.calls.arm, 0);
  assert.equal(h.context.calls.native, 1);
  assert.equal(h.native.status().state, 4);
  assert.equal(h.currentCall(), h.originalCall);
});

test('one observer hands a shifted legacy BGS export to its guarded method', () => {
  for (const ids of [
    {entry: 606, count: 1774, bgs: 1107},
    {entry: 605, count: 1764, bgs: 1108}
  ]) {
    const h = harness({...ids, family: 'legacy'});
    assert.equal(h.api.arm({activeStorePrelude: true}), true);
    h.runEntry();
    assert.equal(h.api.status().family, 3);
    assert.equal(h.context.calls.bgs, 1);
    assert.equal(h.context.calls.companion, 1);
    assert.equal(h.context.calls.restoredAtCompanion, true);
    assert.equal(h.api.status().companions, 1);
    assert.equal(h.context.calls.arm, 0);
    assert.equal(h.currentCall(), h.originalCall);
    assert.equal(h.context.calls.entry, 1);
  }
});

test('duplicate optional role does not prevent a unique BGS handoff', () => {
  const h = harness({family: 'legacy'});
  vm.runInContext(`for (const id of [1200, 1201]) {
    modules[id] = function () {};
    class Category { getCategory() {} }
    cache[id] = {i: id,
      exports: {CatalogServerDataSource: Category}};
  }`, h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  h.runEntry();
  assert.equal(h.api.status().family, 3,
    JSON.stringify(h.api.status()));
  assert.equal(h.api.status().handoffs, 1);
  assert.equal(h.context.calls.bgs, 1);
  assert.equal(h.context.calls.companion, 1);
  assert.equal(h.currentCall(), h.originalCall);
  const roles = h.context.KfcLegacyBgsRoleResolver.inspect(h.context.req);
  assert.equal(roles.state, 2);
  assert.equal(roles.roles.catalog, null);
  assert.equal(roles.ambiguousMask & 2, 2);
});

test('duplicate legacy exports refuse before handoff', () => {
  const h = harness({family: 'legacy', duplicate: true});
  vm.runInContext('req(1108); req(1109)', h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  h.runEntry();
  assert.equal(h.api.status().state, 5, JSON.stringify(h.api.status()));
  assert.equal(h.api.status().handoffs, 0);
  assert.equal(h.context.calls.bgs, 0);
  assert.equal(h.currentCall(), h.originalCall);
});

test('duplicate native facades refuse before handoff', () => {
  const h = harness();
  vm.runInContext(`req(95);
    modules[96] = function () {};
    cache[96] = {i: 96, exports: {
      fetchExperience() {}, fetchView() {}
    }};`, h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  h.runEntry();
  assert.equal(h.api.status().state, 5);
  assert.equal(h.api.status().handoffs, 0);
  assert.equal(h.context.calls.arm, 0);
  assert.equal(h.currentCall(), h.originalCall);
});

test('native entry exception, timeout and uninstall release the sole observer', () => {
  const throwing = harness({throwEntry: true});
  assert.equal(throwing.api.arm({activeStorePrelude: true}), true);
  assert.throws(throwing.runEntry, /entry exploded/);
  assert.equal(throwing.currentCall(), throwing.originalCall);
  assert.equal(throwing.timerArmed(), false);
  assert.equal(throwing.context.calls.fullUninstall, 1);
  assert.equal(throwing.context.calls.adapterUninstall, 1);
  assert.equal(throwing.context.calls.emitted, 5);
  assert.equal(throwing.context.calls.emittedBeforeCleanup, true);
  assert.equal(vm.runInContext('fetch === initialFetch', throwing.context), true);

  const noRoles = harness({family: 'none'});
  assert.equal(noRoles.api.arm({activeStorePrelude: true}), true);
  noRoles.runEntry();
  assert.equal(noRoles.api.status().state, 2);
  noRoles.fireTimer();
  assert.equal(noRoles.api.status().state, 4);
  assert.equal(noRoles.currentCall(), noRoles.originalCall);
  assert.equal(noRoles.context.calls.fullUninstall, 1);
  assert.equal(noRoles.context.calls.adapterUninstall, 1);
  assert.equal(noRoles.context.calls.emitted, 4);
  assert.equal(noRoles.context.calls.emittedReason, 12);
  assert.equal(noRoles.context.calls.emittedBeforeCleanup, true);
  assert.equal(vm.runInContext('fetch === initialFetch', noRoles.context), true);

  const uninstalled = harness({family: 'none'});
  assert.equal(uninstalled.api.arm({activeStorePrelude: true}), true);
  uninstalled.api.uninstall();
  assert.equal(uninstalled.currentCall(), uninstalled.originalCall);
  assert.equal(uninstalled.timerArmed(), false);
  assert.equal(uninstalled.context.calls.adapterUninstall, 1);
});

test('unrelated natural factories do not trigger full cache classification', () => {
  const h = harness({family: 'none'});
  vm.runInContext(`modules[req.s] = function (m,e,innerRequire) {
    for (var id = 100; id < 1101; ++id)
      if (id !== req.s) innerRequire(id);
  };
  for (var id = 100; id < 1101; ++id)
    if (id !== req.s) modules[id] = function (m,e) { e.value = 1; };`, h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  h.runEntry();
  const status = h.api.status();
  assert.ok(status.factories >= 1);
  assert.ok(status.scans <= 3, `full cache scans: ${status.scans}`);
  assert.equal(h.context.calls.require, 1001);
  assert.equal(status.reason, 0);
  assert.equal(status.validatedCalls, 1001);
  assert.equal(h.timerArmed(), true);
  h.fireTimer();
  assert.equal(h.currentCall(), h.originalCall);
});

test('more than 8192 unrelated calls cannot reject a late 10.20 owner', () => {
  const h = harness({entry: 600, count: 1778, owner: 49,
    client: 854, delivery: 367, facade: 1268, bgs: 1108,
    family: 'native-late-owner', unrelatedCalls: 9000});
  vm.runInContext(`
    modules[855] = function (module, exports) {
      class OtherClient { getExperience() {} getView() {} }
      exports.default = OtherClient;
    };
    modules[368] = function (module, exports) {
      class OtherDelivery { getExperience() {} getProfile() {} }
      exports.default = OtherDelivery;
    };
    req(854); req(855); req(367); req(368);
  `, h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  assert.equal(h.api.status().state, 2);
  assert.equal(h.api.status().reason, 0);
  assert.equal(h.api.status().family, 0);
  assert.ok(h.api.status().calls > 8192);
  assert.ok(h.api.status().validatedCalls < 20);
  vm.runInContext(`
    var Client = cache[854].exports.default;
    var Delivery = cache[367].exports.default;
    var live = new Client();
    live.clientID = 'live';
    live.delivery = new Delivery();
    live.currentExperience = null;
    cache[49] = {i: 49, exports: {client: live}};
    if (KfcNativeCapabilityClassifier.inspect(req).state !== 2)
      throw Error('late owner relationship missing');
  `, h.context);
  h.fireRescan(50);
  assert.equal(h.api.status().family, 2);
  assert.equal(h.api.status().reason, 0);
  assert.equal(h.api.status().handoffs, 1);
  exports.facade.fetchExperience({});
  assert.equal(h.native.status().state, 3);
  assert.equal(h.context.calls.arm, 1);
});

test('validated factory budget still refuses repeated Store factories', () => {
  const h = harness({family: 'none'});
  vm.runInContext(`
    modules[100] = function (module, exports) { exports.value = 1; };
    modules[req.s] = function (module, exports, innerRequire) {
      ++calls.entry;
      var cached = cache[100] = {i: 100, exports: {}};
      for (var i = 0; i < 8300; ++i)
        modules[100].call(cached.exports, cached,
          cached.exports, innerRequire);
    };
  `, h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  h.runEntry();
  assert.equal(h.api.status().state, 5);
  assert.equal(h.api.status().reason, 10);
  assert.equal(h.api.status().validatedCalls, 8193);
  assert.equal(h.api.status().handoffs, 0);
  assert.equal(h.currentCall(), h.originalCall);
});

test('an entry exception after legacy handoff releases both method adapters', () => {
  const h = harness({family: 'legacy-throw'});
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  assert.throws(h.runEntry, /after handoff/);
  assert.equal(h.api.status().state, 5);
  assert.equal(h.context.calls.stop, 2);
  assert.equal(h.currentCall(), h.originalCall);
});

test('simultaneous proved native and unique BGS roles refuse handoff', () => {
  const h = harness({family: 'mixed'});
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  assert.equal(h.api.status().state, 5);
  assert.equal(h.api.status().family, 0);
  exports.facade.fetchExperience({});
  assert.equal(h.context.calls.arm, 0);
  assert.equal(h.context.calls.native, 1);
});

test('BGS-shaped export with native class hints cannot preempt native owner', () => {
  const h = harness({family: 'mixed-bgs-first'});
  vm.runInContext('req(854); req(367)', h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  assert.equal(h.api.status().state, 5);
  assert.equal(h.api.status().family, 0);
  assert.equal(h.context.calls.bgs, 0);
  assert.equal(h.context.calls.arm, 0);
  exports.facade.fetchExperience({});
  assert.equal(h.context.calls.native, 1);
});

test('partial native class duplicates wait for the unique live owner relation', () => {
  const h = harness();
  vm.runInContext(`
    modules[855] = function (module, exports) {
      class OtherClient { getExperience() {} getView() {} }
      exports.default = OtherClient;
    };
    modules[368] = function (module, exports) {
      class OtherDelivery { getExperience() {} getProfile() {} }
      exports.default = OtherDelivery;
    };
    req(854); req(855); req(367); req(368);
    cache[req.s] = {i: req.s, exports: {}};
    var partialState = KfcNativeCapabilityClassifier.inspect(req).state;
    delete cache[req.s];
    if (partialState !== 4)
      throw Error('fixture must start ambiguous');
  `, h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  assert.equal(h.api.status().family, 2);
  assert.equal(h.api.status().reason, 0);
  assert.equal(h.api.status().handoffs, 1);
  exports.facade.fetchExperience({});
  assert.equal(h.context.calls.arm, 1);
  assert.equal(h.native.status().state, 3);
});

test('classifier introspection cannot consume the Store loader call budget', () => {
  const h = harness();
  vm.runInContext(`
    for (var id = 200; id < 900; ++id) {
      if (id === req.s || id === 854 || id === 367) continue;
      modules[id] = function (module, exports) { exports.value = 1; };
      cache[id] = {i: id, exports: {value: 1}};
    }
  `, h.context);
  assert.equal(h.api.arm({activeStorePrelude: true}), true);
  const exports = h.runEntry();
  assert.equal(h.api.status().family, 2);
  assert.ok(h.api.status().calls < 100,
    `loader calls included classifier work: ${h.api.status().calls}`);
  exports.facade.fetchExperience({});
  assert.equal(h.native.status().state, 3);
});
