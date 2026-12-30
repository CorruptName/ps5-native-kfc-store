/* Count-only diagnostic for the captured 10.20 NPXS40047 Webpack shape.
 * No EMS response, account value, request, or Promise result is changed.
 */
(function (root) {
  'use strict';
  if (!root || root.__kfcTen20EmsShapeV1) return;

  var values = new Array(21);
  for (var i = 0; i < values.length; ++i) values[i] = 0;
  var originalCall = null;
  var guardedCall = null;
  var moduleTable = null;
  var originalFactories = {};
  var methodRestores = [];
  var armTimer = null;
  var cleanupTimer = null;
  var emitting = false;
  var keys = [
    'phase', 'loader', 'deliveryFactory', 'clientFactory',
    'clientProfileCalls', 'clientProfileResolved', 'clientProfileRejected',
    'clientExperienceCalls', 'clientExperienceResolved',
    'clientExperienceRejected', 'deliveryProfileCalls',
    'deliveryProfileResolved', 'deliveryProfileRejected',
    'deliveryExperienceCalls', 'deliveryExperienceResolved',
    'deliveryExperienceRejected', 'rawId', 'rawNavTree', 'rawViews',
    'rawTabs', 'rawSource'
  ];

  function bump(index) {
    if (values[index] < 99) values[index] += 1;
    emit();
  }

  function emit() {
    if (emitting) return;
    emitting = true;
    try {
      if (root.console && typeof root.console.log === 'function')
        root.console.log('kfct20|' + values.join('|'));
    } catch (_) {
      // A diagnostic must never affect the original Store call.
    }
    emitting = false;
  }

  function inspectRaw(value) {
    if (!value || typeof value !== 'object') return;
    try {
      values[16] = typeof value.id === 'string' && value.id.length ? 1 : 0;
      values[17] = value.navTree && typeof value.navTree === 'object' ? 1 : 0;
      values[18] = Array.isArray(value.views) ?
        Math.min(value.views.length, 99) : 0;
      values[19] = values[17] && Array.isArray(value.navTree.items) ?
        Math.min(value.navTree.items.length, 99) : 0;
      values[20] = value.dataSource === 'BGS' ? 1 :
        value.dataSource === 'PSN' ? 2 : 0;
    } catch (_) {
      // A Store getter must not turn the discarded observer into a rejection.
    }
  }

  function observeMethod(proto, name, callIndex, resolvedIndex,
                         rejectedIndex, raw) {
    if (!proto) return false;
    var descriptor = Object.getOwnPropertyDescriptor(proto, name);
    if (!descriptor || typeof descriptor.value !== 'function' ||
        !descriptor.configurable) return false;
    var prior = descriptor.value;
    var wrapper = function () {
      bump(callIndex);
      var result;
      try {
        result = Reflect.apply(prior, this, arguments);
      } catch (error) {
        bump(rejectedIndex);
        throw error;
      }
      var then = null;
      try { then = result && result.then; } catch (_) {}
      if (typeof then === 'function') {
        try {
          Reflect.apply(then, result, [function (value) {
            if (raw) inspectRaw(value);
            bump(resolvedIndex);
          }, function () {
            bump(rejectedIndex);
          }]);
        } catch (_) {
          // Return the original result even if observation cannot attach.
        }
      } else {
        if (raw) inspectRaw(result);
        bump(resolvedIndex);
      }
      return result;
    };
    try {
      Object.defineProperty(proto, name, {
        configurable: descriptor.configurable,
        enumerable: descriptor.enumerable,
        writable: descriptor.writable,
        value: wrapper
      });
      if (proto[name] !== wrapper) return false;
      methodRestores.push(function () {
        if (proto[name] === wrapper)
          Object.defineProperty(proto, name, descriptor);
      });
      return true;
    } catch (_) { return false; }
  }

  function restoreMethods() {
    for (var i = methodRestores.length - 1; i >= 0; --i) {
      try { methodRestores[i](); } catch (_) {}
    }
    methodRestores.length = 0;
  }

  function restoreCall() {
    if (guardedCall && Function.prototype.call === guardedCall)
      Function.prototype.call = originalCall;
    guardedCall = null;
    originalCall = null;
  }

  function restoreFactory(index) {
    if (!moduleTable || !originalFactories[index]) return;
    var held = originalFactories[index];
    if (moduleTable[index] === held.wrapper)
      moduleTable[index] = held.original;
    delete originalFactories[index];
  }

  function decorate(index, exports) {
    var constructor = exports && exports.default;
    var proto = constructor && constructor.prototype;
    if (!proto || typeof proto !== 'object') return;
    if (index === 367) {
      bump(2);
      observeMethod(proto, 'getProfile', 10, 11, 12, false);
      observeMethod(proto, 'getExperience', 13, 14, 15, true);
    } else if (index === 854) {
      bump(3);
      observeMethod(proto, 'getProfile', 4, 5, 6, false);
      observeMethod(proto, 'getExperience', 7, 8, 9, false);
    }
  }

  function wrapFactory(index) {
    var prior = moduleTable[index];
    if (typeof prior !== 'function') return false;
    var wrapper = function (module, exports, req) {
      restoreFactory(index);
      var result = Reflect.apply(prior, this, arguments);
      try { decorate(index, module && module.exports); } catch (_) {}
      return result;
    };
    originalFactories[index] = { original: prior, wrapper: wrapper };
    moduleTable[index] = wrapper;
    return moduleTable[index] === wrapper;
  }

  function capture(req) {
    moduleTable = req.m;
    values[0] = 2;
    bump(1);
    if (!wrapFactory(367) || !wrapFactory(854)) {
      values[0] = 4;
      restoreFactory(367);
      restoreFactory(854);
      emit();
      return;
    }
    cleanupTimer = root.setTimeout(function () {
      restoreFactory(367);
      restoreFactory(854);
      restoreMethods();
      emit();
    }, 60000);
  }

  function matchingEntry(factory, thisArg, args) {
    if (args.length !== 3) return false;
    var module = args[0], exports = args[1], req = args[2];
    return !!(module && module.i === 600 &&
      module.exports === exports && thisArg === exports &&
      typeof req === 'function' && req.s === 600 &&
      Array.isArray(req.m) && req.m.length === 1778 &&
      req.m[600] === factory &&
      typeof req.m[367] === 'function' &&
      typeof req.m[854] === 'function' && req.c &&
      req.c[600] === module && !req.c[367] && !req.c[854]);
  }

  function arm() {
    if (values[0] !== 0 || typeof root.setTimeout !== 'function' ||
        !root.Reflect || typeof root.Reflect.apply !== 'function')
      return false;
    originalCall = Function.prototype.call;
    guardedCall = function (thisArg) {
      var args = Reflect.apply(Array.prototype.slice, arguments, [1]);
      if (values[0] === 1) {
        var matched = false;
        try { matched = matchingEntry(this, thisArg, args); } catch (_) {}
        if (matched) {
          restoreCall();
          try { capture(args[2]); } catch (_) {
            values[0] = 4;
            restoreFactory(367);
            restoreFactory(854);
            emit();
          }
        }
      }
      return Reflect.apply(this, thisArg, args);
    };
    try {
      Function.prototype.call = guardedCall;
      if (Function.prototype.call !== guardedCall) throw new Error('readonly');
      values[0] = 1;
      armTimer = root.setTimeout(function () {
        if (values[0] === 1) values[0] = 3;
        restoreCall();
        emit();
      }, 3000);
      emit();
      return true;
    } catch (_) {
      values[0] = 4;
      restoreCall();
      emit();
      return false;
    }
  }

  function status() {
    var copy = {};
    for (var i = 0; i < keys.length; ++i) copy[keys[i]] = values[i];
    return copy;
  }

  function stop() {
    restoreCall();
    restoreFactory(367);
    restoreFactory(854);
    restoreMethods();
    if (armTimer !== null) root.clearTimeout(armTimer);
    if (cleanupTimer !== null) root.clearTimeout(cleanupTimer);
  }

  root.__kfcTen20EmsShapeV1 = { arm: arm, status: status, stop: stop };
  arm();
})(typeof globalThis !== 'undefined' ? globalThis : this);
