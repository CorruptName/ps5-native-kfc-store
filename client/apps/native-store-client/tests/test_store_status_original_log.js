'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const shellDir = path.join(__dirname, '..', 'source', 'shellui');

function statusTimerSource() {
  const source = fs.readFileSync(path.join(shellDir, 'main.cpp'), 'utf8');
  const start = source.indexOf('const char kStoreStatusTimerScript[] =');
  const end = source.indexOf('#endif', start);
  assert.ok(start >= 0 && end > start);
  return [...source.slice(start, end).matchAll(/"(?:\\.|[^"\\])*"/g)]
    .map((match) => JSON.parse(match[0])).join('');
}

test('delayed Store status reaches the native bridge after Store replaces console.log', () => {
  const shellSource = fs.readFileSync(path.join(shellDir, 'main.cpp'), 'utf8');
  const scheduleAt = shellSource.indexOf('const bool scheduled = eval(executor, kStoreStatusTimerScript');
  const originalAt = shellSource.indexOf('trace_script("script.original_begin")');
  assert.ok(scheduleAt > 0 && originalAt > scheduleAt,
    'status timer must capture the original logger before the Store bundle');
  const messages = [];
  const timers = [];
  const context = vm.createContext({
    console: {log: (message) => messages.push(message)},
    setTimeout: (callback) => timers.push(callback),
    __kfcStoreFetchAdapterV1: {status: () => ({
      ownsFetch: true, fetchCalls: 0, emsRequests: 0,
      syntheticEmsReplies: 0, overlayAttempts: 0, overlayHooks: 0,
      fallbacks: 0, syntheticReplies: 0,
    })},
    __kfcStoreBgsAdapterV1: {status: () => ({
      state: 5, captures: 0, bgsCalls: 0, cacheSeen: 0,
      overlayApplied: 0, overlayMissed: 0, errors: 0,
      genericEntry: 600, genericModules: 1778, genericCached: 0,
      genericEntries: 1, genericLegacyCount: 0, genericLegacyModule: -1,
      genericDeliveryCount: 1, genericDeliveryModule: 854,
      genericFlags: 6, genericScans: 1, genericErrors: 0,
    })},
  });
  vm.runInContext(statusTimerSource(), context);
  assert.equal(timers.length, 1);
  context.console.log = () => {};
  timers[0]();
  assert.deepEqual(messages.map((message) => message.split('|')[0]),
    ['kfcv1', 'kfcm1', 'kfcs1']);
});

test('Store observer emits with its saved logger after Store replaces console.log', () => {
  const messages = [];
  const context = vm.createContext({
    console: {log: (message) => messages.push(message)},
    setTimeout: () => 1,
    clearTimeout: () => {},
  });
  const source = fs.readFileSync(path.join(shellDir, 'store_bgs_observer.js'), 'utf8');
  vm.runInContext(source, context);
  context.console.log = () => {};
  assert.equal(context.__kfcStoreBgsObserverV1.emitStatus(), true);
  assert.equal(messages.length, 1);
  assert.match(messages[0], /^kfcb1\|[0-9]+(?:\|[0-9]+){4}$/);
});
