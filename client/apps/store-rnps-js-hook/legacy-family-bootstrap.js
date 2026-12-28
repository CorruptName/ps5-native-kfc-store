/* One bounded Store entry observer for the legacy BGS family.
 * It is evaluated only in a validated Store RunScript prelude. The observer
 * derives loader geometry from a natural Webpack factory call, then waits for
 * a naturally cached, unique BGS export. It never requires a module or uses
 * firmware, entry, or module-number constants. The original call is delegated
 * exactly once, including when the native factory throws.
 */
(function (root) {
  'use strict';
  if (!root || root.KfcLegacyFamilyBootstrap) return;

  var MAX_MODULES = 4096, MAX_CALLS = 8192, UNKNOWN = 99999;
  var state = 0; // idle, armed, entry seen, handed off, expired, refused, stopped
  var reason = 0, timer = null, originalCall = null, callObserver = null;
  var req = null, entryId = UNKNOWN, moduleCount = UNKNOWN;
  var calls = 0, factoryCalls = 0, candidates = 0, handoffs = 0;
  var errors = 0;

  function bump(value) { return value < 65535 ? value + 1 : value; }
  function own(value, key) {
    if (!value || (typeof value !== 'object' &&
        typeof value !== 'function')) return undefined;
    try {
      var descriptor = Object.getOwnPropertyDescriptor(value, key);
      return descriptor && Object.prototype.hasOwnProperty.call(
        descriptor, 'value') ? descriptor.value : undefined;
    } catch (_) { return undefined; }
  }
  function stopTimer() {
    if (timer !== null) {
      try { root.clearTimeout(timer); }
      catch (_) { errors = bump(errors); }
      timer = null;
    }
  }
  function restoreCall() {
    try {
      if (callObserver && Function.prototype.call === callObserver)
        Function.prototype.call = originalCall;
      return !callObserver || Function.prototype.call === originalCall;
    } catch (_) { errors = bump(errors); return false; }
  }
  function refuse(code) {
    reason = code;
    state = 5;
    restoreCall();
    stopTimer();
  }
  function factoryCall(factory, thisArg, module, exports, activeRequire) {
    var id = own(module, 'i');
    if (!Number.isInteger(id) || id < 0 || id >= moduleCount ||
        typeof activeRequire !== 'function' ||
        activeRequire !== req ||
        own(module, 'exports') !== exports || thisArg !== exports ||
        own(activeRequire.c, String(id)) !== module ||
        own(activeRequire.m, String(id)) !== factory) return UNKNOWN;
    return id;
  }
  function entryCall(factory, thisArg, module, exports, activeRequire) {
    if (typeof activeRequire !== 'function' ||
        !Array.isArray(activeRequire.m) ||
        !activeRequire.c || typeof activeRequire.c !== 'object') return false;
    var count = activeRequire.m.length, id = activeRequire.s;
    if (!Number.isInteger(count) || count < 1 || count > MAX_MODULES ||
        !Number.isInteger(id) || id < 0 || id >= count ||
        own(module, 'i') !== id ||
        own(module, 'exports') !== exports || thisArg !== exports ||
        own(activeRequire.c, String(id)) !== module ||
        own(activeRequire.m, String(id)) !== factory) return false;
    req = activeRequire;
    entryId = id;
    moduleCount = count;
    state = 2;
    return true;
  }
  function bgsShape(exports) {
    var klass = own(exports, 'default');
    var prototype = own(klass, 'prototype');
    return typeof own(prototype, 'loadBgsExperience') === 'function';
  }
  function handoff(candidate) {
    var resolver = root.KfcLegacyBgsRoleResolver;
    var dynamic = root.KfcDynamicBgsExperience;
    if (!resolver || typeof resolver.inspect !== 'function' ||
        !dynamic || typeof dynamic.armCaptured !== 'function') {
      refuse(6); return;
    }
    var roles = resolver.inspect(req);
    if (!roles || roles.state !== 2 || !roles.roles ||
        !roles.roles.bgs ||
        roles.roles.bgs.moduleId !== candidate ||
        roles.entryId !== entryId ||
        roles.moduleCount !== moduleCount) {
      refuse(3); return;
    }
    if (!restoreCall()) { refuse(7); return; }
    stopTimer();
    if (!dynamic.armCaptured(req, {
      activeBundle: true, entryId: entryId,
      moduleCount: moduleCount, bgsCandidates: [candidate], roles: roles
    })) { refuse(8); return; }
    handoffs = bump(handoffs);
    state = 3;
  }
  function inspectCachedBgs(candidate) {
    if (state !== 2 || candidate === entryId ||
        !Number.isInteger(candidate) || candidate < 0 ||
        candidate >= moduleCount) return;
    var module = own(req.c, String(candidate));
    var exports = own(module, 'exports');
    if (!module || own(module, 'i') !== candidate ||
        typeof own(req.m, String(candidate)) !== 'function' ||
        !bgsShape(exports)) return;
    candidates = bump(candidates);
    handoff(candidate);
  }
  function arm(options) {
    if (state !== 0 || !options ||
        options.activeStorePrelude !== true ||
        !root.KfcLegacyBgsRoleResolver ||
        typeof root.KfcLegacyBgsRoleResolver.inspect !== 'function' ||
        !root.KfcDynamicBgsExperience ||
        typeof root.KfcDynamicBgsExperience.armCaptured !== 'function' ||
        !root.Reflect || typeof root.Reflect.apply !== 'function' ||
        typeof root.setTimeout !== 'function' ||
        typeof root.clearTimeout !== 'function') return false;
    originalCall = Function.prototype.call;
    callObserver = function (thisArg, module, exports, activeRequire) {
      var argc = arguments.length;
      var id = UNKNOWN;
      var entered = false;
      if (calls < MAX_CALLS) calls = bump(calls);
      else if (state === 1 || state === 2) refuse(4);
      if (state === 1 && argc === 4) {
        try { entered = entryCall(this, thisArg, module, exports,
                                  activeRequire); }
        catch (_) { errors = bump(errors); refuse(2); }
        if (state === 2) {
          // A preloaded BGS export can be decorated before entry proceeds.
          try {
            var roles = root.KfcLegacyBgsRoleResolver.inspect(req);
            if (roles && roles.state === 2 && roles.roles &&
                roles.roles.bgs)
              handoff(roles.roles.bgs.moduleId);
            else if (roles && roles.state === 3) refuse(3);
          } catch (_) { errors = bump(errors); refuse(3); }
        }
      } else if (state === 2 && argc === 4) {
        try { id = factoryCall(this, thisArg, module, exports,
                               activeRequire); }
        catch (_) { errors = bump(errors); refuse(2); }
      }
      // Native exceptions propagate unchanged. Inspection happens only after
      // a successful natural factory return, while its require call is paused.
      var result;
      try { result = Reflect.apply(originalCall, this, arguments); }
      catch (error) {
        // A failed native factory may abort the Store event loop before the
        // timeout runs. Release the global observer before propagating the
        // exact same exception to the Store.
        if (entered && handoffs) {
          try {
            var dynamic = root.KfcDynamicBgsExperience;
            if (dynamic && typeof dynamic.uninstall === 'function')
              dynamic.uninstall();
          } catch (_) { errors = bump(errors); }
        }
        refuse(9);
        throw error;
      }
      if (state === 2 && id !== UNKNOWN) {
        factoryCalls = bump(factoryCalls);
        try { inspectCachedBgs(id); }
        catch (_) { errors = bump(errors); refuse(3); }
      }
      if (state === 2 && entered) {
        try {
          var finalRoles = root.KfcLegacyBgsRoleResolver.inspect(req);
          if (finalRoles && finalRoles.state === 2 &&
              finalRoles.roles && finalRoles.roles.bgs)
            handoff(finalRoles.roles.bgs.moduleId);
          else if (finalRoles && finalRoles.state === 3) refuse(3);
        } catch (_) { errors = bump(errors); refuse(3); }
      }
      return result;
    };
    try {
      state = 1;
      Function.prototype.call = callObserver;
      if (Function.prototype.call !== callObserver) throw Error();
      timer = root.setTimeout(function () {
        if (state === 1 || state === 2) {
          reason = 5;
          state = 4;
          restoreCall();
        }
        timer = null;
      }, 3000);
      return true;
    } catch (_) {
      errors = bump(errors);
      refuse(1);
      return false;
    }
  }
  function finishBundle() {
    // The Store may defer entry until after RunScript returns. The timer then
    // bounds the sole observer rather than assuming a synchronous entry.
  }
  function uninstall() {
    state = 6;
    restoreCall();
    stopTimer();
    if (handoffs) {
      try {
        var dynamic = root.KfcDynamicBgsExperience;
        if (dynamic && typeof dynamic.uninstall === 'function')
          dynamic.uninstall();
      } catch (_) { errors = bump(errors); }
    }
    req = null;
  }
  function status() {
    return {state: state, reason: reason, entryId: entryId,
      moduleCount: moduleCount, calls: calls,
      factoryCalls: factoryCalls, candidates: candidates,
      handoffs: handoffs, errors: errors};
  }
  Object.defineProperty(root, 'KfcLegacyFamilyBootstrap', {
    value: Object.freeze({arm: arm, finishBundle: finishBundle,
      uninstall: uninstall, status: status}),
    configurable: false, writable: false
  });
})(typeof globalThis === 'object' ? globalThis : this);
