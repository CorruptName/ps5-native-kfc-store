/* 10.20 Store startup gate diagnostic. Counters only; no account, URL, or
 * response data is logged. Wrapped functions return or throw unchanged.
 */
(function (root) {
  'use strict';
  if (!root || root.__kfcTen20GateProbeV1) return;

  var names = [
    'phase', 'loader',
    'appConfigFactory', 'appConfigWrapped', 'appConfigCalls',
    'appConfigReturned', 'appConfigThrown',
    'configResourceFactory', 'configResourceWrapped',
    'configResourceCalls', 'configResourceReturned',
    'configResourceSuspended', 'configResourceThrown',
    'hubProviderFactory', 'hubProviderWrapped', 'hubProviderCalls',
    'storeProviderFactory', 'storeProviderWrapped',
    'storeProviderCalls', 'storeProviderReturned', 'storeProviderThrown',
    'createEmsFactory', 'createEmsWrapped', 'createEmsCalls',
    'createEmsReturned', 'createEmsThrown',
    'storeComponentFactory', 'storeComponentWrapped', 'storeComponentCalls',
    'fetchExperienceFactory', 'fetchExperienceWrapped',
    'fetchExperienceCalls', 'fetchExperienceResolved',
    'fetchExperienceRejected', 'prefetchFactory', 'prefetchWrapped',
    'prefetchCalls', 'prefetchReturned', 'prefetchThrown',
    'fetchUserInfoWrapped', 'fetchUserInfoCalls',
    'fetchUserInfoResolved', 'fetchUserInfoRejected', 'cachedTargets',
    'storeConnectedYes', 'storeConnectedNo', 'storeConnectedOther',
    'storeSignedInYes', 'storeSignedInNo', 'storeSignedInOther',
    'clientFactory', 'clientWrapped', 'clientCalls',
    'clientReturned', 'clientThrown', 'originalLogValid',
    'secondEntrySeen'
  ];
  var values = new Array(names.length);
  for (var i = 0; i < values.length; ++i) values[i] = 0;
  var targets = [602, 659, 73, 49, 1340, 1263, 1268, 1218, 853];
  var originalCall = null;
  var guardedCall = null;
  var moduleTable = null;
  var originals = {};
  var restores = [];
  var armTimer = null;
  var cleanupTimer = null;
  var emitting = false;
  // Store entry #601 saves the original log in global._console, then makes
  // global.console.log a no-op. Keep the pre-entry bridge for later counters.
  var logOwner = root.console;
  var originalLog = logOwner && logOwner.log;
  values[55] = typeof originalLog === 'function' ? 1 : 0;

  function emit() {
    if (emitting) return;
    emitting = true;
    try {
      if (typeof originalLog === 'function')
        Reflect.apply(originalLog, logOwner, ['kfct20g|' + values.join('|')]);
    } catch (_) {}
    emitting = false;
  }

  function bump(index) {
    if (values[index] < 99) values[index] += 1;
    emit();
  }

  function isSuspense(value) {
    if (!value || (typeof value !== 'object' &&
                   typeof value !== 'function')) return false;
    try { return typeof value.then === 'function'; } catch (_) { return false; }
  }

  function recordNetworkState(props) {
    if (!props || typeof props !== 'object') return;
    var connected, signedIn;
    try {
      connected = Object.getOwnPropertyDescriptor(props, 'connected');
      signedIn = Object.getOwnPropertyDescriptor(props, 'signedIn');
    } catch (_) { return; }
    var value = connected && connected.value;
    bump(value === 'yes' ? 44 : value === 'no' ? 45 : 46);
    value = signedIn && signedIn.value;
    bump(value === 'yes' ? 47 : value === 'no' ? 48 : 49);
  }

  function observe(owner, key, wrappedIndex, callIndex,
                   returnedIndex, thrownIndex, suspendedIndex) {
    if (!owner) return;
    var descriptor;
    try { descriptor = Object.getOwnPropertyDescriptor(owner, key); }
    catch (_) { return; }
    if (!descriptor || !descriptor.configurable ||
        typeof descriptor.value !== 'function') return;
    var prior = descriptor.value;
    var wrapper = function () {
      bump(callIndex);
      if (callIndex === 28) {
        try { recordNetworkState(arguments[0]); } catch (_) {}
      }
      try {
        var result = Reflect.apply(prior, this, arguments);
        var then = null;
        if (callIndex === 31 || callIndex === 40) {
          try { then = result && result.then; } catch (_) {}
        }
        if (typeof then === 'function') {
          try {
            Reflect.apply(then, result, [
              function () { bump(callIndex + 1); },
              function () { bump(callIndex + 2); }
            ]);
          } catch (_) {}
        } else if (returnedIndex >= 0) bump(returnedIndex);
        return result;
      } catch (error) {
        if (suspendedIndex >= 0 && isSuspense(error))
          bump(suspendedIndex);
        else if (thrownIndex >= 0)
          bump(thrownIndex);
        throw error;
      }
    };
    try { wrapper.prototype = prior.prototype; } catch (_) { return; }
    try {
      Object.defineProperty(owner, key, {
        configurable: descriptor.configurable,
        enumerable: descriptor.enumerable,
        writable: descriptor.writable,
        value: wrapper
      });
      if (owner[key] !== wrapper) return;
      values[wrappedIndex] = 1;
      restores.push(function () {
        try {
          if (owner[key] === wrapper)
            Object.defineProperty(owner, key, descriptor);
        } catch (_) {}
      });
      emit();
    } catch (_) {}
  }

  function observeMemo(exports, wrappedIndex, callIndex,
                       returnedIndex, thrownIndex, suspendedIndex) {
    var descriptor;
    try { descriptor = Object.getOwnPropertyDescriptor(exports, 'default'); }
    catch (_) { return; }
    var memo = descriptor && descriptor.value;
    if (memo && typeof memo === 'object')
      observe(memo, 'type', wrappedIndex, callIndex,
              returnedIndex, thrownIndex, suspendedIndex);
  }

  function decorate(index, exports) {
    if (!exports) return;
    if (index === 602) {
      bump(2);
      observe(exports, 'AppConfig', 3, 4, 5, 6, -1);
    } else if (index === 659) {
      bump(7);
      observeMemo(exports, 8, 9, 10, 12, 11);
    } else if (index === 73) {
      bump(13);
      observe(exports, 'HubAppContextProvider', 14, 15, -1, -1, -1);
    } else if (index === 49) {
      bump(16);
      observe(exports, 'default', 17, 18, 19, 20, -1);
    } else if (index === 1340) {
      bump(21);
      observe(exports, 'createEmsClient', 22, 23, 24, 25, -1);
    } else if (index === 1263) {
      bump(26);
      observeMemo(exports, 27, 28, -1, -1, -1);
    } else if (index === 1268) {
      bump(29);
      observe(exports, 'fetchExperience', 30, 31, -1, -1, -1);
    } else if (index === 1218) {
      bump(34);
      observe(exports, 'prefetchUserInfo', 35, 36, 37, 38, -1);
      observe(exports, 'fetchUserInfo', 39, 40, 41, 42, -1);
    } else if (index === 853) {
      bump(50);
      observe(exports, 'default', 51, 52, 53, 54, -1);
    }
  }

  function restoreCall() {
    try {
      if (guardedCall && Function.prototype.call === guardedCall)
        Function.prototype.call = originalCall;
    } catch (_) {}
    guardedCall = null;
    originalCall = null;
  }

  function restoreFactory(index) {
    var held = originals[index];
    if (!moduleTable || !held) return;
    try {
      if (moduleTable[index] === held.wrapper)
        moduleTable[index] = held.original;
    } catch (_) {}
    delete originals[index];
  }

  function wrapFactory(index) {
    var prior = moduleTable[index];
    if (typeof prior !== 'function') return false;
    var wrapper = function () {
      restoreFactory(index);
      var result = Reflect.apply(prior, this, arguments);
      try { decorate(index, arguments[0] && arguments[0].exports); }
      catch (_) {}
      return result;
    };
    originals[index] = { original: prior, wrapper: wrapper };
    moduleTable[index] = wrapper;
    return moduleTable[index] === wrapper;
  }

  function capture(req) {
    moduleTable = req.m;
    values[0] = 2;
    bump(1);
    for (var j = 0; j < targets.length; ++j) {
      var id = targets[j];
      if (req.c[id]) {
        bump(43);
        try { decorate(id, req.c[id].exports); } catch (_) {}
      } else if (!wrapFactory(id)) {
        values[0] = 4;
        for (var k = 0; k <= j; ++k) restoreFactory(targets[k]);
        emit();
        return;
      }
    }
    // Keep the optimized entry watcher briefly to detect a second system/OTA
    // bundle. It never requires or changes the second module table.
    if (armTimer !== null) root.clearTimeout(armTimer);
    armTimer = root.setTimeout(function () {
      restoreCall();
      emit();
    }, 1500);
    cleanupTimer = root.setTimeout(stop, 60000);
  }

  function matchingEntry(factory, thisArg, args) {
    if (args.length !== 3) return false;
    var module = args[0], exports = args[1], req = args[2];
    if (!(module && module.i === 600 && module.exports === exports &&
          thisArg === exports && typeof req === 'function' &&
          req.s === 600 && Array.isArray(req.m) &&
          req.m.length === 1778 && req.m[600] === factory &&
          req.c && req.c[600] === module)) return false;
    for (var j = 0; j < targets.length; ++j)
      if (typeof req.m[targets[j]] !== 'function') return false;
    return true;
  }

  function arm() {
    if (values[0] !== 0 || typeof root.setTimeout !== 'function' ||
        !root.Reflect || typeof root.Reflect.apply !== 'function')
      return false;
    originalCall = Function.prototype.call;
    guardedCall = function (thisArg) {
      var priorCall = originalCall;
      if ((values[0] === 1 || values[0] === 2) &&
          arguments.length === 4) {
        var args = [arguments[1], arguments[2], arguments[3]];
        var matched = false;
        try { matched = matchingEntry(this, thisArg, args); } catch (_) {}
        if (matched) {
          if (values[0] === 1) {
            try { capture(args[2]); }
            catch (_) { values[0] = 4; stop(); }
          } else if (args[2].m !== moduleTable) {
            bump(56);
            restoreCall();
          }
        }
      }
      return Reflect.apply(priorCall, this, arguments);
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
    for (var j = 0; j < targets.length; ++j) restoreFactory(targets[j]);
    for (var k = restores.length - 1; k >= 0; --k) restores[k]();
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

  root.__kfcTen20GateProbeV1 = { arm: arm, status: status, stop: stop };
  arm();
})(typeof globalThis !== 'undefined' ? globalThis : this);
