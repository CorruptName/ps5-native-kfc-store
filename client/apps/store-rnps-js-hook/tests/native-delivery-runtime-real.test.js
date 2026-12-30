'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const load = (context, name) => vm.runInContext(
  fs.readFileSync(path.join(__dirname, '..', name), 'utf8'), context,
  {filename: name});

test('real runtime action modules hand off after native proof and notify a late cache',
  async () => {
    let resolveCurrent;
    const currentPromise = new Promise(resolve => { resolveCurrent = resolve; });
    const current = {cache: new Map()};
    const calls = {attach: 0, notify: 0, diagnostic: 0};
    const client = {clientID: 'test', delivery: {},
      currentExperience: currentPromise};
    const owner = {client};
    const facade = {
      fetchExperience() { return Promise.resolve({menuItems: []}); },
      fetchView() { return Promise.resolve({id: 'kfc-view'}); }
    };
    function req() {}
    req.s = 0;
    req.m = [function () {}, function () {}];
    req.c = {0: {i: 0, exports: owner},
      1: {i: 1, exports: facade}};
    const bindings = {state: 2, entryId: 0, moduleCount: 2,
      ownerCount: 1, ownerModule: 0, facadeCount: 1,
      facadeModule: 1, flags: 32};
    const context = vm.createContext({
      fetch() { return Promise.resolve({status: 204}); },
      setTimeout() { return 1; }, clearTimeout() {},
      console: {warn() {}},
      __kfcNativeDynamicCandidateV1: true,
      __kfcStoreRuntimeFamilyVisualOnlyV1: true,
      __kfcStoreRuntimeFamilyActionCandidateV1: true,
      __kfcStoreNativeLoginArmedV1: false,
      __kfcStoreNativeSearchArmedV1: false,
      __kfcTen20NativeInstallCandidateV1: false,
      __kfcStoreVisualJsonV1: '{}',
      __kfcStoreRuntimeFamilyStatusV1: {
        nativeHandoff() { ++calls.diagnostic; }
      },
      KfcLegacyCompanions: {}, KfcFullOverlay: {},
      KfcStoreFamilyBootstrap: {
        status() { return {state: 3, family: 2}; }
      },
      KfcStoreRuntimeFamilySelector: {
        inspect() { return {state: 2, entryId: 0, moduleCount: 2}; }
      },
      KfcNativeCapabilityClassifier: {
        inspect() { return bindings; }
      },
      KfcTen20NativeSeed: {
        makeSeed() { return {experience: {views: [{id: 'kfc-view'}]}}; },
        validSeed() { return true; },
        armDelivery() { return {stop() {}}; },
        attachSearch() {
          ++calls.attach;
          context.__kfcTen20NativeActionStatusV1 = {optionalReady: false};
          return true;
        },
        notifyNativeCache(value) {
          assert.equal(value, current);
          ++calls.notify;
          context.__kfcTen20NativeActionStatusV1.optionalReady = true;
          return true;
        }
      }
    });
    for (const file of ['search-mailbox-client.js',
      'ten20-native-search.js', 'ten20-native-account.js',
      'ten20-native-install.js', 'legacy-runtime-search.js',
      'legacy-runtime-account.js', 'legacy-runtime-install.js',
      'native-delivery-captured.js']) load(context, file);
    const searchNonce = 'a'.repeat(32);
    const loginNonce = 'b'.repeat(32);
    const statusNonce = 'c'.repeat(32);
    assert.equal(context.__kfcStoreSearchMailboxClientV1.arm(
      {nonce: searchNonce}), true);
    assert.equal(context.KfcLegacyRuntimeSearch.arm(
      {nonce: searchNonce}), true);
    context.__kfcStoreNativeLoginArmedV1 = true;
    assert.equal(context.KfcLegacyRuntimeAccount.arm({nonce: loginNonce,
      statusNonce}), true);
    assert.equal(context.KfcNativeDeliveryCaptured.armCaptured(req,
      {activeBundle: true, entryId: 0, moduleCount: 2, facadeModule: 1}),
      true);
    const original = facade.fetchExperience({});
    assert.equal(typeof original.then, 'function');
    const status = context.KfcNativeDeliveryCaptured.status();
    assert.equal(status.state, 3);
    assert.equal(status.actionReady, 1, `handoff refused at ${status.actionStage}/${status.actionReason}`);
    assert.equal(status.optionalAttachReady, 0);
    assert.equal(calls.attach, 1);
    assert.equal(context.__kfcStoreInstallPressObserverV1,
      context.KfcTen20NativeInstall);
    assert.equal(context.KfcLegacyRuntimeSearch.status().armed, false);
    assert.equal(context.KfcLegacyRuntimeAccount.status().armed, false);
    // The Store may replace its pending promise with the resolved object.
    client.currentExperience = current;
    resolveCurrent(current);
    await currentPromise;
    await original;
    await Promise.resolve();
    assert.equal(calls.notify, 0, 'a partial native cache stays uncommitted');
    current.cache.set('kfc-view', {});
    await facade.fetchView();
    await Promise.resolve();
    assert.equal(calls.notify, 1);
    assert.equal(context.KfcNativeDeliveryCaptured.status().cacheNotifyReady, 1);
    assert.equal(context.KfcNativeDeliveryCaptured.status().optionalAttachReady, 1);
    // A later pending callback must not reject its sidecar promise when a
    // Store-owned currentExperience getter begins throwing during teardown.
    client.currentExperience = Promise.resolve(current);
    const later = facade.fetchView();
    Object.defineProperty(client, 'currentExperience', {
      configurable: true, get() { throw Error('Store getter changed'); }
    });
    await later;
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.notify, 1);
    assert.ok(calls.diagnostic >= 2);
  });
