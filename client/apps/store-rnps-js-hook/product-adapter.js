/* Opt-in visual-only product detail candidate for NPXS40047 OTA module #364.
 * It shares the BGS shim's exact #606 loader capture. Evaluation is inert;
 * only an installed Store-safe projection can answer synthetic KFC IDs.
 * It never supplies a purchase, download, or install action.
 */
(function (root) {
  'use strict';

  var slot = '__kfcStoreProductAdapterV1';
  if (!root || root[slot]) return;

  var otaSha256 = '88dedcf23c9ad601a65ba4e7aabcee8b10ad5c1abef0751dba48261e534f31fb';
  var maxArmMs = 2000;
  // 0 idle, 1 armed, 2 factory captured, 3 ready, 4 missed,
  // 5 expired, 6 unsupported shape, 7 stopped, 8 factory failed.
  var state = 0;
  // 0 none, 1 verified active HBC digest, 2 OTA loader shape only.
  var gateMode = 0;
  var moduleTable = null;
  var originalFactory = null;
  var factoryShim = null;
  var exportObject = null;
  var originalGetProduct = null;
  var wrappedGetProduct = null;
  var timer = null;
  var captures = 0;
  var syntheticCalls = 0;
  var delegatedCalls = 0;
  var nonStringCalls = 0;
  var rejectedCalls = 0;
  var errors = 0;

  function bump(number) { return number < 65535 ? number + 1 : 65535; }
  function own(object, key) {
    return Reflect.apply(Object.prototype.hasOwnProperty, object, [key]);
  }
  function stopTimer() {
    if (timer !== null) {
      root.clearTimeout(timer);
      timer = null;
    }
  }
  function restoreFactory() {
    if (moduleTable && factoryShim && moduleTable[364] === factoryShim) {
      try { moduleTable[364] = originalFactory; }
      catch (_) { errors = bump(errors); }
    }
  }
  function restoreExport() {
    if (exportObject && wrappedGetProduct &&
        exportObject.getProduct === wrappedGetProduct) {
      try { exportObject.getProduct = originalGetProduct; }
      catch (_) { errors = bump(errors); }
    }
  }
  function unavailable(message) {
    rejectedCalls = bump(rejectedCalls);
    return root.Promise.reject(new Error(message));
  }

  function decorate(exports) {
    var descriptor = exports &&
      Object.getOwnPropertyDescriptor(exports, 'getProduct');
    if (!descriptor || !descriptor.writable ||
        typeof descriptor.value !== 'function') {
      state = 6;
      return;
    }
    var prior = descriptor.value;
    var next = function (productId) {
      if (typeof productId !== 'string') {
        nonStringCalls = bump(nonStringCalls);
        delegatedCalls = bump(delegatedCalls);
        return Reflect.apply(prior, this, arguments);
      }
      var adapter = root.__kfcStoreFetchAdapterV1;
      if (!adapter || !adapter.isSyntheticProductId(productId)) {
        delegatedCalls = bump(delegatedCalls);
        return Reflect.apply(prior, this, arguments);
      }
      syntheticCalls = bump(syntheticCalls);
      if (state !== 3 || !adapter.status().installed) {
        return unavailable('KFC product unavailable');
      }
      try {
        var detail = adapter.syntheticProductDetail(productId);
        if (detail && detail.id === productId) {
          return root.Promise.resolve(detail);
        }
      } catch (_) { errors = bump(errors); }
      return unavailable('KFC product detail unavailable');
    };
    try {
      exports.getProduct = next;
      if (exports.getProduct !== next) throw new Error('readonly');
      exportObject = exports;
      originalGetProduct = prior;
      wrappedGetProduct = next;
      state = 3;
    } catch (_) {
      errors = bump(errors);
      state = 6;
    }
  }

  function armWithMode(options, mode) {
    var adapter = root.__kfcStoreFetchAdapterV1;
    var bgs = root.__kfcStoreBgsAdapterV1;
    if (state !== 0 ||
        (mode === 1 && (!options ||
          options.verifiedHbcSha256 !== otaSha256)) ||
        (mode !== 1 && mode !== 2) ||
        !adapter || typeof adapter.isSyntheticProductId !== 'function' ||
        typeof adapter.syntheticProductDetail !== 'function' ||
        !adapter.status().installed ||
        !bgs || typeof bgs.armVisualOnly !== 'function' ||
        !root.Reflect || typeof root.Reflect.apply !== 'function' ||
        !root.Promise || typeof root.Promise.resolve !== 'function' ||
        typeof root.Promise.reject !== 'function' ||
        typeof root.setTimeout !== 'function' ||
        typeof root.clearTimeout !== 'function') return false;
    gateMode = mode;
    state = 1;
    try {
      timer = root.setTimeout(function () {
        if (state === 1 || state === 2) state = 5;
        restoreFactory();
        timer = null;
      }, maxArmMs);
      return true;
    } catch (_) {
      errors = bump(errors);
      state = 6;
      return false;
    }
  }

  function arm(options) { return armWithMode(options, 1); }
  function armVisualOnly() { return armWithMode(null, 2); }

  // Called only by bgs-adapter.js after its strict #606 entry capture.
  function captureLoader(req, mode) {
    if (state !== 1 || gateMode !== mode || !req ||
        typeof req !== 'function' || req.s !== 606 ||
        !Array.isArray(req.m) || req.m.length !== 1774 ||
        typeof req.m[606] !== 'function' ||
        typeof req.m[364] !== 'function' ||
        typeof req.m[1105] !== 'function' ||
        typeof req.m[1107] !== 'function' || !req.c ||
        !req.c[606] || req.c[606].i !== 606 ||
        own(req.c, 364)) return false;
    captures = bump(captures);
    moduleTable = req.m;
    originalFactory = moduleTable[364];
    factoryShim = function (module, exports, innerRequire) {
      restoreFactory();
      stopTimer();
      var result;
      try {
        result = Reflect.apply(originalFactory, this,
                               [module, exports, innerRequire]);
      } catch (error) {
        state = 8;
        throw error;
      }
      if (state === 2) decorate(module && module.exports);
      return result;
    };
    try {
      moduleTable[364] = factoryShim;
      state = moduleTable[364] === factoryShim ? 2 : 6;
      return state === 2;
    } catch (_) {
      errors = bump(errors);
      state = 6;
      return false;
    }
  }

  function captureVerifiedLoader(req, digest) {
    return digest === otaSha256 && captureLoader(req, 1);
  }
  function captureVisualLoader(req) { return captureLoader(req, 2); }
  function finishBundle() {
    if (state === 1) state = 4;
    if (state === 4) {
      restoreFactory();
      stopTimer();
    }
  }
  function uninstall() {
    restoreFactory();
    restoreExport();
    stopTimer();
    state = 7;
  }
  function status() {
    return {state: state, gateMode: gateMode, captures: captures,
      syntheticCalls: syntheticCalls, delegatedCalls: delegatedCalls,
      nonStringCalls: nonStringCalls, rejectedCalls: rejectedCalls,
      errors: errors};
  }

  root[slot] = {arm: arm, armVisualOnly: armVisualOnly,
                captureVerifiedLoader: captureVerifiedLoader,
                captureVisualLoader: captureVisualLoader,
                finishBundle: finishBundle, uninstall: uninstall,
                status: status};
})(typeof globalThis !== 'undefined' ? globalThis : this);
