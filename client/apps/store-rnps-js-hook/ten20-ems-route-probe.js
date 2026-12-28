/* Count-only diagnostic for the captured 10.20 NPXS40047 bundle.
 * It checks observer attachment and whether the EMS Client is constructed.
 * Calls, return values, errors, and EMS data pass through unchanged.
 */
(function (root) {
  'use strict';
  if (!root || root.__kfcTen20EmsRouteV2) return;

  var names = [
    'phase', 'loader', 'factory853', 'factory854', 'factory367',
    'clientProfileOwn', 'clientProfileConfigurable', 'clientProfileWrapped',
    'clientExperienceOwn', 'clientExperienceConfigurable',
    'clientExperienceWrapped',
    'deliveryProfileOwn', 'deliveryProfileConfigurable',
    'deliveryProfileWrapped',
    'deliveryExperienceOwn', 'deliveryExperienceConfigurable',
    'deliveryExperienceWrapped',
    'createClientExport', 'createClientWrapped', 'createClientCalls',
    'createClientReturned', 'instanceProfileMethod',
    'instanceExperienceMethod', 'clientProfileCalls',
    'clientExperienceCalls', 'deliveryProfileCalls',
    'deliveryExperienceCalls'
  ];
  var values = new Array(names.length);
  for (var i = 0; i < values.length; ++i) values[i] = 0;
  var originalCall = null;
  var guardedCall = null;
  var moduleTable = null;
  var originalFactories = {};
  var restores = [];
  var armTimer = null;
  var cleanupTimer = null;
  var emitting = false;
  // Entry #601 replaces console.log after imports. Keep the original bridge
  // so later client calls remain visible in the trace.
  var logOwner = root.console;
  var originalLog = logOwner && logOwner.log;

  function emit() {
    if (emitting) return;
    emitting = true;
    try {
      if (typeof originalLog === 'function')
        Reflect.apply(originalLog, logOwner, ['kfct20v2|' + values.join('|')]);
    } catch (_) {}
    emitting = false;
  }

  function bump(index) {
    if (values[index] < 99) values[index] += 1;
    emit();
  }

  function restoreCall() {
    if (guardedCall && Function.prototype.call === guardedCall)
      Function.prototype.call = originalCall;
    guardedCall = null;
    originalCall = null;
  }

  function restoreFactory(index) {
    var held = originalFactories[index];
    if (!moduleTable || !held) return;
    if (moduleTable[index] === held.wrapper)
      moduleTable[index] = held.original;
    delete originalFactories[index];
  }

  function observe(proto, name, ownIndex, configurableIndex,
                   wrappedIndex, calledIndex) {
    if (!proto) return;
    var descriptor;
    try { descriptor = Object.getOwnPropertyDescriptor(proto, name); }
    catch (_) { return; }
    if (!descriptor || typeof descriptor.value !== 'function') return;
    values[ownIndex] = 1;
    if (!descriptor.configurable) { emit(); return; }
    values[configurableIndex] = 1;
    var prior = descriptor.value;
    var wrapper = function () {
      bump(calledIndex);
      return Reflect.apply(prior, this, arguments);
    };
    try {
      Object.defineProperty(proto, name, {
        configurable: descriptor.configurable,
        enumerable: descriptor.enumerable,
        writable: descriptor.writable,
        value: wrapper
      });
      if (proto[name] !== wrapper) return;
      values[wrappedIndex] = 1;
      restores.push(function () {
        if (proto[name] === wrapper)
          Object.defineProperty(proto, name, descriptor);
      });
      emit();
    } catch (_) { emit(); }
  }

  function wrapCreateClient(exports) {
    var descriptor;
    try { descriptor = Object.getOwnPropertyDescriptor(exports, 'default'); }
    catch (_) { return; }
    if (!descriptor || typeof descriptor.value !== 'function') return;
    values[17] = 1;
    if (!descriptor.configurable) { emit(); return; }
    var prior = descriptor.value;
    var wrapper = function () {
      bump(19);
      var result = Reflect.apply(prior, this, arguments);
      if (result && typeof result === 'object') {
        bump(20);
        try {
          if (typeof result.getProfile === 'function') values[21] = 1;
        } catch (_) {}
        try {
          if (typeof result.getExperience === 'function') values[22] = 1;
        } catch (_) {}
        emit();
      }
      return result;
    };
    try { wrapper.prototype = prior.prototype; }
    catch (_) { emit(); return; }
    try {
      Object.defineProperty(exports, 'default', {
        configurable: descriptor.configurable,
        enumerable: descriptor.enumerable,
        writable: descriptor.writable,
        value: wrapper
      });
      if (exports.default !== wrapper) return;
      values[18] = 1;
      restores.push(function () {
        if (exports.default === wrapper)
          Object.defineProperty(exports, 'default', descriptor);
      });
      emit();
    } catch (_) { emit(); }
  }

  function decorate(index, exports) {
    if (index === 853) {
      bump(2);
      if (exports) wrapCreateClient(exports);
      return;
    }
    var ctor = exports && exports.default;
    var proto = ctor && ctor.prototype;
    if (index === 854) {
      bump(3);
      observe(proto, 'getProfile', 5, 6, 7, 23);
      observe(proto, 'getExperience', 8, 9, 10, 24);
    } else if (index === 367) {
      bump(4);
      observe(proto, 'getProfile', 11, 12, 13, 25);
      observe(proto, 'getExperience', 14, 15, 16, 26);
    }
  }

  function wrapFactory(index) {
    var prior = moduleTable[index];
    if (typeof prior !== 'function') return false;
    var wrapper = function (module) {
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
    if (!wrapFactory(853) || !wrapFactory(854) || !wrapFactory(367)) {
      values[0] = 4;
      restoreFactory(853);
      restoreFactory(854);
      restoreFactory(367);
      emit();
      return;
    }
    cleanupTimer = root.setTimeout(stop, 60000);
  }

  function matchingEntry(factory, thisArg, args) {
    if (args.length !== 3) return false;
    var module = args[0], exports = args[1], req = args[2];
    return !!(module && module.i === 600 &&
      module.exports === exports && thisArg === exports &&
      typeof req === 'function' && req.s === 600 &&
      Array.isArray(req.m) && req.m.length === 1778 &&
      req.m[600] === factory && req.c && req.c[600] === module &&
      !req.c[853] && !req.c[854] && !req.c[367] &&
      typeof req.m[853] === 'function' &&
      typeof req.m[854] === 'function' &&
      typeof req.m[367] === 'function');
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
            restoreFactory(853);
            restoreFactory(854);
            restoreFactory(367);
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

  function stop() {
    restoreCall();
    restoreFactory(853);
    restoreFactory(854);
    restoreFactory(367);
    for (var j = restores.length - 1; j >= 0; --j) {
      try { restores[j](); } catch (_) {}
    }
    restores.length = 0;
    if (armTimer !== null) root.clearTimeout(armTimer);
    if (cleanupTimer !== null) root.clearTimeout(cleanupTimer);
    emit();
  }

  function status() {
    var copy = {};
    for (var j = 0; j < names.length; ++j) copy[names[j]] = values[j];
    return copy;
  }

  root.__kfcTen20EmsRouteV2 = { arm: arm, status: status, stop: stop };
  arm();
})(typeof globalThis !== 'undefined' ? globalThis : this);
