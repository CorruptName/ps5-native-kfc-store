'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function read(name) {
  return fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
}
const classifierNative = read('native-capability-classifier.js');
const classifierLegacy = read('legacy-bgs-capability-classifier.js');
const selector = read('store-runtime-family-selector.js');

function harness({entry = 37, count = 311, bgs = 81,
  owner = 72, client = 74, delivery = 75, facade = 76} = {}) {
  const context = vm.createContext({});
  vm.runInContext(classifierNative, context);
  vm.runInContext(classifierLegacy, context);
  vm.runInContext(selector, context);
  vm.runInContext(`
    var required = 0, modules = new Array(${count}), cache = {};
    function req() { ++required; throw Error('selector invoked a module'); }
    req.s = ${entry}; req.m = modules; req.c = cache;
    modules[${entry}] = function () {};
    cache[${entry}] = {i: ${entry}, exports: {}};
    function addLegacy() {
      modules[${bgs}] = function () {};
      class BgsSource {
        constructor() { this._cache = {id: '', views: []}; }
        loadBgsExperience() {}
      }
      cache[${bgs}] = {i: ${bgs}, exports: {default: BgsSource}};
      return new BgsSource();
    }
    function addNative() {
      for (const id of [${owner}, ${client}, ${delivery}, ${facade}])
        modules[id] = function () {};
      class Client {
        getExperience() {}
        getView() {}
      }
      class Delivery {
        getExperience() {}
        getProfile() {}
      }
      var made = new Client();
      made.clientID = 'live-client';
      made.delivery = new Delivery();
      made.currentExperience = {};
      cache[${owner}] = {i: ${owner}, exports: {client: made}};
      cache[${client}] = {i: ${client}, exports: {default: Client}};
      cache[${delivery}] = {i: ${delivery}, exports: {default: Delivery}};
      cache[${facade}] = {i: ${facade},
        exports: {fetchExperience() {}, fetchView() {}}};
      return made;
    }
  `, context);
  return {context, api: context.KfcStoreRuntimeFamilySelector};
}

test('selects renumbered native delivery only after owner, client, delivery and facade relate', () => {
  for (const ids of [
    {entry: 17, count: 301, owner: 92, client: 93,
      delivery: 94, facade: 95},
    {entry: 718, count: 1911, owner: 1103, client: 302,
      delivery: 1711, facade: 71}
  ]) {
    const h = harness(ids);
    assert.equal(h.api.inspect(h.context.req).state, 1);
    vm.runInContext('addNative()', h.context);
    const result = h.api.inspect(h.context.req);
    assert.equal(result.state, 2);
    assert.equal(result.entryId, ids.entry);
    assert.equal(result.moduleCount, ids.count);
    assert.equal(result.ownerCount, 1);
    assert.equal(result.bgsCount, 0);
    assert.equal(vm.runInContext('required', h.context), 0);
    assert.match(h.api.line(result), /^kfcfam1\|2\|0\|/);
  }
});

test('selects a renumbered legacy BGS family only with its live source relationship', () => {
  for (const ids of [
    {entry: 606, count: 1774, bgs: 1107},
    {entry: 605, count: 1764, bgs: 1108}
  ]) {
    const h = harness(ids);
    assert.equal(h.api.inspect(h.context.req).state, 1);
    vm.runInContext('var source = addLegacy()', h.context);
    const candidate = h.api.inspect(h.context.req);
    assert.equal(candidate.state, 1);
    assert.equal(candidate.reason, 9, 'BGS export alone is not a live source');
    const result = h.api.inspect(h.context.req,
      {source: h.context.source});
    assert.equal(result.state, 3);
    assert.equal(result.sourceState, 2,
      'empty native cache does not block family identification');
    assert.equal(result.entryId, ids.entry);
    assert.equal(result.moduleCount, ids.count);
    assert.equal(vm.runInContext('required', h.context), 0);
  }
});

test('refuses a loader exposing both native relationship and BGS source', () => {
  const h = harness();
  vm.runInContext('addNative(); var source = addLegacy()', h.context);
  const result = h.api.inspect(h.context.req,
    {source: h.context.source});
  assert.equal(result.state, 4);
  assert.equal(result.reason, 7);
  assert.equal(vm.runInContext('required', h.context), 0);
});

test('unique BGS source remains selected when optional catalog shape is ambiguous', () => {
  const h = harness({entry: 605, count: 1764, bgs: 1108});
  vm.runInContext(`var source = addLegacy();
    for (const id of [1200, 1201]) {
      modules[id] = function () {};
      class Category { getCategory() {} }
      cache[id] = {i: id,
        exports: {CatalogServerDataSource: Category}};
    }`, h.context);
  const report = h.api.inspect(h.context.req, {source: h.context.source});
  assert.equal(report.state, 3);
  assert.equal(report.bgsCount, 1);
  assert.equal(report.sourceState, 2);
  assert.equal(vm.runInContext('required', h.context), 0);
});

test('native relationship is not blocked by duplicate unrelated category shapes', () => {
  const h = harness();
  vm.runInContext(`addNative();
    for (const id of [100, 101]) {
      modules[id] = function () {};
      class Category { getCategory() {} }
      cache[id] = {i: id,
        exports: {CatalogServerDataSource: Category}};
    }`, h.context);
  const result = h.api.inspect(h.context.req);
  assert.equal(result.legacyState, 1);
  assert.equal(result.bgsCount, 0);
  assert.equal(result.state, 2);
  assert.equal(vm.runInContext('required', h.context), 0);
});

test('duplicate BGS exports and unrelated source do not select legacy', () => {
  const h = harness();
  vm.runInContext(`var source = addLegacy();
    modules[82] = function () {};
    class OtherBgs { loadBgsExperience() {} }
    cache[82] = {i: 82, exports: {default: OtherBgs}};`, h.context);
  assert.equal(h.api.inspect(h.context.req,
    {source: h.context.source}).state, 4);
  vm.runInContext('delete cache[82]', h.context);
  const unrelated = h.api.inspect(h.context.req,
    {source: {_cache: {id: '', views: []}}});
  assert.equal(unrelated.state, 4);
  assert.equal(unrelated.reason, 8);
  assert.equal(vm.runInContext('required', h.context), 0);
});

test('an incomplete native owner relation remains pending', () => {
  const h = harness();
  vm.runInContext(`var made = addNative();
    Object.setPrototypeOf(made.delivery, {});`, h.context);
  const report = h.api.inspect(h.context.req);
  assert.equal(report.state, 1);
  assert.equal(report.ownerCount, 1);
  assert.equal(vm.runInContext('required', h.context), 0);
});

test('malformed loader and missing classifier fail closed', () => {
  const h = harness();
  assert.equal(h.api.inspect({}).state, 0);
  const isolated = vm.createContext({});
  vm.runInContext(selector, isolated);
  assert.equal(isolated.KfcStoreRuntimeFamilySelector.inspect(
    h.context.req).state, 0);
});
