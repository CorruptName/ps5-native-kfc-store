/* Opt-in CTA candidate for the exact OTA 13.4.1 NPXS40047 HBC.
 * The host must hash the *active* decrypted HBC before calling arm().
 * This script is inert on evaluation and never starts an install.
 */
(function (root) {
  'use strict';

  var slot = '__kfcStoreCtaAdapterV1';
  if (!root || root[slot]) return;

  var otaSha256 = '88dedcf23c9ad601a65ba4e7aabcee8b10ad5c1abef0751dba48261e534f31fb';
  var syntheticProduct = /^KF0000-KFCB00000_00-[A-F0-9]{16}$/;
  var maxProducts = 1000;
  var maxArmMs = 2000;
  var state = 'idle';
  var allow = null;
  var originalCall = null;
  var guardedCall = null;
  var timer = null;
  var moduleTable = null;
  var originalFactory = null;
  var factoryShim = null;
  var core = null;
  var originalType = null;
  var wrappedType = null;
  var ctas = null;
  var captures = 0;
  var decorated = 0;
  var presses = 0;

  function own(object, key) {
    return Reflect.apply(Object.prototype.hasOwnProperty, object, [key]);
  }

  function restoreCall() {
    if (guardedCall && Function.prototype.call === guardedCall) {
      Function.prototype.call = originalCall;
    }
    if (timer !== null) {
      root.clearTimeout(timer);
      timer = null;
    }
  }

  function restoreFactory() {
    if (moduleTable && factoryShim && moduleTable[139] === factoryShim) {
      try { moduleTable[139] = originalFactory; } catch (_) { /* fail closed */ }
    }
  }

  function noOpCta(productId) {
    if (!own(ctas, productId)) {
      ctas[productId] = [{
        id: 'kfc-install',
        title: 'Install from KFC Store',
        icon: 'download',
        onPress: function () {
          if (state === 'ready') ++presses;
          return undefined;
        }
      }];
    }
    return ctas[productId][0];
  }

  function withKfcCta(props) {
    if (state !== 'ready' || !props || typeof props !== 'object' ||
        typeof props.productId !== 'string' ||
        !own(allow, props.productId)) return props;
    if (props.productData && props.productData.id &&
        props.productData.id !== props.productId) return props;
    var prior = props.customCtas;
    if (prior != null && (!Array.isArray(prior) || prior.length > 8)) return props;
    var extra = prior || [];
    for (var i = 0; i < extra.length; ++i) {
      if (extra[i] && extra[i].id === 'kfc-install') return props;
    }
    var next = {};
    var keys = Object.keys(props);
    for (var j = 0; j < keys.length; ++j) next[keys[j]] = props[keys[j]];
    next.customCtas = extra.concat([noOpCta(props.productId)]);
    return next;
  }

  function decorate(exports) {
    var candidate = exports && exports.GameCTACore;
    if (!candidate || typeof candidate !== 'object' ||
        typeof candidate.type !== 'function') {
      state = 'unsupported_export';
      return;
    }
    var descriptor = Object.getOwnPropertyDescriptor(candidate, 'type');
    if (!descriptor || !descriptor.writable) {
      state = 'unsupported_export';
      return;
    }
    var prior = candidate.type;
    var next = function (props) {
      var effective = props;
      try { effective = withKfcCta(props); } catch (_) { /* stock props */ }
      return Reflect.apply(prior, this, [effective]);
    };
    try {
      candidate.type = next;
      if (candidate.type !== next) {
        state = 'unsupported_export';
        return;
      }
    } catch (_) {
      state = 'unsupported_export';
      return;
    }
    core = candidate;
    originalType = prior;
    wrappedType = next;
    ++decorated;
    state = 'ready';
  }

  function capture(req) {
    ++captures;
    moduleTable = req.m;
    originalFactory = moduleTable[139];
    factoryShim = function (module, exports, innerRequire) {
      restoreFactory();
      var result;
      try {
        result = Reflect.apply(originalFactory, originalFactory,
                               [module, exports, innerRequire]);
      } catch (error) {
        state = 'factory_failed';
        throw error;
      }
      if (state !== 'stopped') decorate(module && module.exports);
      return result;
    };
    try {
      moduleTable[139] = factoryShim;
      if (moduleTable[139] === factoryShim) {
        state = 'factory_captured';
      } else {
        state = 'unsupported_table';
      }
    } catch (_) {
      state = 'unsupported_table';
    }
  }

  function matchingEntry(factory, thisArg, args) {
    if (args.length !== 3) return false;
    var module = args[0];
    var exports = args[1];
    var req = args[2];
    return !!(module && module.i === 606 && module.exports === exports &&
      thisArg === exports &&
      typeof req === 'function' && req.s === 606 &&
      Array.isArray(req.m) && req.m.length === 1774 &&
      req.m[606] === factory && typeof req.m[139] === 'function' &&
      req.c && req.c[606] === module && !own(req.c, 139));
  }

  function arm(options) {
    if (state !== 'idle' || !options ||
        options.verifiedHbcSha256 !== otaSha256 ||
        !Array.isArray(options.productIds) ||
        options.productIds.length < 1 ||
        options.productIds.length > maxProducts ||
        !root.Reflect || typeof root.Reflect.apply !== 'function' ||
        typeof root.setTimeout !== 'function' ||
        typeof root.clearTimeout !== 'function') return false;
    var selected = Object.create(null);
    for (var i = 0; i < options.productIds.length; ++i) {
      var id = options.productIds[i];
      if (typeof id !== 'string' || !syntheticProduct.test(id) || own(selected, id)) {
        return false;
      }
      selected[id] = true;
    }
    allow = selected;
    ctas = Object.create(null);
    originalCall = Function.prototype.call;
    guardedCall = function (thisArg) {
      var args = Reflect.apply(Array.prototype.slice, arguments, [1]);
      var match = false;
      if (state === 'armed') {
        try { match = matchingEntry(this, thisArg, args); }
        catch (_) { state = 'shape_error'; restoreCall(); }
      }
      if (match) {
        restoreCall();
        capture(args[2]);
      }
      return Reflect.apply(this, thisArg, args);
    };
    state = 'armed';
    try {
      Function.prototype.call = guardedCall;
      if (Function.prototype.call !== guardedCall) throw new Error('call is readonly');
      timer = root.setTimeout(function () {
        if (state === 'armed') state = 'expired';
        restoreCall();
      }, maxArmMs);
      return true;
    } catch (_) {
      restoreCall();
      state = 'arm_failed';
      return false;
    }
  }

  function finishBundle() {
    if (state === 'armed') state = 'entry_missed';
    restoreCall();
  }

  function uninstall() {
    restoreCall();
    restoreFactory();
    try {
      if (core && core.type === wrappedType) core.type = originalType;
    } catch (_) { /* a later owner changed the export */ }
    state = 'stopped';
  }

  function status() {
    return {state: state, captures: captures,
            decorated: decorated, presses: presses};
  }

  root[slot] = {arm: arm, finishBundle: finishBundle,
                uninstall: uninstall, status: status};
})(typeof globalThis !== 'undefined' ? globalThis : this);
