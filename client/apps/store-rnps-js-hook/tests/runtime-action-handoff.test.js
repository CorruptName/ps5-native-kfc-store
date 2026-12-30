'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function fixture(family = 2) {
  const calls = {searchNonce: '', loginNonce: '', statusNonce: '',
    searchArms: 0, accountArms: 0};
  const context = vm.createContext({
    fetch() {},
    setTimeout() { return 1; },
    clearTimeout() {},
    __kfcNativeDynamicCandidateV1: true,
    __kfcStoreRuntimeFamilyActionCandidateV1: true,
    __kfcStoreNativeLoginArmedV1: true,
    __kfcStoreSearchMailboxClientV1: {
      status() { return {state: 1}; }
    },
    KfcLegacyCompanions: {},
    KfcFullOverlay: {},
    KfcStoreFamilyBootstrap: {status() { return {state: 3, family}; }},
    KfcNativeDeliveryCaptured: {status() { return {state: 3}; }},
    KfcTen20NativeSearch: {arm({nonce}) {
      ++calls.searchArms; calls.searchNonce = nonce; return true;
    }},
    KfcTen20NativeAccount: {arm({nonce, statusNonce}) {
      ++calls.accountArms;
      calls.loginNonce = nonce; calls.statusNonce = statusNonce;
      return true;
    }}
  });
  for (const name of ['legacy-runtime-search.js',
    'legacy-runtime-account.js']) {
    const source = fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
    vm.runInContext(source, context, {filename: name});
  }
  return {context, calls};
}

test('exact native family transfers existing Search and Account nonces', () => {
  const {context, calls} = fixture();
  const searchNonce = 'a'.repeat(32);
  const loginNonce = 'b'.repeat(32);
  const statusNonce = 'c'.repeat(32);
  assert.equal(context.KfcLegacyRuntimeSearch.arm({nonce: searchNonce}), true);
  assert.equal(context.KfcLegacyRuntimeAccount.arm({nonce: loginNonce,
    statusNonce}), true);
  assert.equal(context.KfcLegacyRuntimeAccount.switchToNative(), true);
  assert.equal(context.KfcLegacyRuntimeSearch.switchToNative(), true);
  assert.equal(calls.searchNonce, searchNonce);
  assert.equal(calls.loginNonce, loginNonce);
  assert.equal(calls.statusNonce, statusNonce);
  assert.equal(context.KfcLegacyRuntimeSearch.status().armed, false);
  assert.equal(context.KfcLegacyRuntimeAccount.status().armed, false);
  assert.equal(context.__kfcStoreUtilityAdapterV1, null);
});

test('preparing both native observers leaves legacy actions active until commit',
  () => {
    const {context, calls} = fixture();
    assert.equal(context.KfcLegacyRuntimeSearch.arm({nonce: 'a'.repeat(32)}),
      true);
    assert.equal(context.KfcLegacyRuntimeAccount.arm({nonce: 'b'.repeat(32),
      statusNonce: 'c'.repeat(32)}), true);
    assert.equal(context.KfcLegacyRuntimeSearch.prepareNative(), true);
    assert.equal(context.KfcLegacyRuntimeAccount.prepareNative(), true);
    assert.equal(calls.searchArms, 1);
    assert.equal(calls.accountArms, 1);
    assert.equal(context.KfcLegacyRuntimeSearch.status().armed, true);
    assert.equal(context.KfcLegacyRuntimeAccount.status().armed, true);
    assert.equal(typeof context.__kfcStoreUtilityAdapterV1.submitSearchQuery,
      'function');
  });

test('legacy BGS family cannot transfer a nonce or disarm its actions', () => {
  const {context, calls} = fixture(3);
  assert.equal(context.KfcLegacyRuntimeSearch.arm({nonce: 'a'.repeat(32)}), true);
  assert.equal(context.KfcLegacyRuntimeAccount.arm({nonce: 'b'.repeat(32),
    statusNonce: 'c'.repeat(32)}), true);
  assert.equal(context.KfcLegacyRuntimeSearch.switchToNative(), false);
  assert.equal(context.KfcLegacyRuntimeAccount.switchToNative(), false);
  assert.equal(calls.searchArms, 0);
  assert.equal(calls.accountArms, 0);
  assert.equal(context.KfcLegacyRuntimeSearch.status().armed, true);
  assert.equal(context.KfcLegacyRuntimeAccount.status().armed, true);
  assert.equal(typeof context.__kfcStoreUtilityAdapterV1.submitSearchQuery,
    'function');
});

test('native arm refusal preserves legacy nonces and observers', () => {
  const {context, calls} = fixture();
  context.KfcTen20NativeSearch.arm = () => false;
  context.KfcTen20NativeAccount.arm = () => false;
  assert.equal(context.KfcLegacyRuntimeSearch.arm({nonce: 'a'.repeat(32)}), true);
  assert.equal(context.KfcLegacyRuntimeAccount.arm({nonce: 'b'.repeat(32),
    statusNonce: 'c'.repeat(32)}), true);
  assert.equal(context.KfcLegacyRuntimeSearch.switchToNative(), false);
  assert.equal(context.KfcLegacyRuntimeAccount.switchToNative(), false);
  assert.equal(context.KfcLegacyRuntimeSearch.status().armed, true);
  assert.equal(context.KfcLegacyRuntimeAccount.status().armed, true);
  assert.equal(calls.searchNonce, '');
  assert.equal(calls.loginNonce, '');
});
