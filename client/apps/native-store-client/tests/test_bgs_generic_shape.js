const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname,
  '../../store-rnps-js-hook/bgs-adapter.js'), 'utf8');
const pending = [];
const context = vm.createContext({
  setTimeout(callback) { pending.push(callback); return pending.length; },
  clearTimeout() {},
});
vm.runInContext(source, context);
vm.runInContext(`
  globalThis.__kfcStoreFetchAdapterV1 = {
    overlayExperience: function (value) { return value; },
    status: function () { return {installed: true}; }
  };
  globalThis.originalCallForTest = Function.prototype.call;
  if (!globalThis.__kfcStoreBgsAdapterV1.armVisualOnly())
    throw new Error('arm failed');
  var entry = function (module, exports, req) {};
  var req = function (id) { throw new Error('must not require ' + id); };
  req.s = 600;
  req.m = new Array(1778);
  req.m[600] = entry;
  req.c = {};
  var exports = {};
  var module = {i: 600, exports: exports};
  req.c[600] = module;
  entry.call(exports, module, exports, req);
  var delivery = function () {};
  delivery.prototype.getExperience = function () {};
  delivery.prototype.getProfile = function () {};
  req.c[868] = {i: 868, exports: {default: delivery}};
`, context);
assert.equal(pending.length, 1);
pending[0]();
const result = vm.runInContext(`({
  status: globalThis.__kfcStoreBgsAdapterV1.status(),
  restored: Function.prototype.call === globalThis.originalCallForTest
})`, context);
assert.equal(result.restored, true);
assert.equal(result.status.captures, 0);
assert.equal(result.status.state, 5);
assert.equal(result.status.genericEntry, 600);
assert.equal(result.status.genericModules, 1778);
assert.equal(result.status.genericCached, 2);
assert.equal(result.status.genericDeliveryCount, 1);
assert.equal(result.status.genericDeliveryModule, 868);
assert.equal(result.status.genericLegacyCount, 0);
assert.equal(result.status.genericFlags, 6);
assert.equal(result.status.genericScans, 1);
