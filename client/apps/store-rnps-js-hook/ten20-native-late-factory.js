/* Observe naturally loaded Webpack modules without requiring any module ID.
 * Each unloaded factory is wrapped once. Its slot is restored before the
 * original runs, and the post-load callback runs before Webpack require
 * returns to the Store's Search/Cart press handler.
 */
(function (root) {
  'use strict';
  if (!root || root.KfcTen20NativeLateFactory) return;

  var active = null;
  var MAX_MODULES = 4096;
  // When no observer can be installed, kfcdyn5 reports this code in its
  // rejected field with installed=0, errors=1, active=0.
  var lastAttempt = {active: false, installed: 0, observed: 0,
    notified: 0, rejected: 0, errors: 0};
  function refused(reason) {
    lastAttempt = {active: false, installed: 0, observed: 0,
      notified: 0, rejected: reason, errors: 1};
    return null;
  }

  function ownData(value, key) {
    if (!value || (typeof value !== 'object' &&
        typeof value !== 'function')) return null;
    var descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && Object.prototype.hasOwnProperty.call(
      descriptor, 'value') ? descriptor : null;
  }
  function snapshot(held) {
    return {active: !held.closed, installed: held.records.length,
      observed: Math.min(MAX_MODULES, held.observed),
      notified: Math.min(MAX_MODULES, held.notified),
      rejected: Math.min(MAX_MODULES, held.rejected),
      errors: Math.min(MAX_MODULES, held.errors)};
  }
  function stopHeld(held) {
    if (!held || held.closed) return;
    held.closed = true;
    if (active === held) active = null;
    for (var i = 0; i < held.records.length; ++i) {
      var record = held.records[i];
      try {
        if (held.modules[record.id] === record.wrapper)
          Object.defineProperty(held.modules, String(record.id),
            record.descriptor);
      } catch (_) {}
    }
    // A stopped observer cannot report itself through a later natural load.
    // The callback is diagnostic only and must not affect Webpack execution.
    if (typeof held.onStop === 'function')
      try { held.onStop(snapshot(held)); } catch (_) {}
  }
  function attach(req, onLoaded, onStop) {
    if (active) return refused(1);
    if (typeof req !== 'function' ||
        typeof onLoaded !== 'function' || !root.Reflect ||
        typeof root.Reflect.apply !== 'function' ||
        !Array.isArray(req.m) || !req.m.length ||
        req.m.length > MAX_MODULES || !req.c ||
        typeof req.c !== 'object') return refused(2);
    var modules = req.m, cache = req.c;
    try { if (Object.keys(cache).length > MAX_MODULES)
      return refused(3); }
    catch (_) { return refused(3); }
    var candidates = [], skipped = 0;
    for (var id = 0; id < modules.length; ++id) {
      var key = String(id);
      // An own cache entry means Webpack has already loaded this module.
      // Never touch it, even if its value is undefined or is an accessor.
      if (Object.prototype.hasOwnProperty.call(cache, key)) continue;
      var descriptor;
      try { descriptor = ownData(modules, key); }
      catch (_) { ++skipped; continue; }
      if (!descriptor) continue;
      if (typeof descriptor.value !== 'function') continue;
      if (!descriptor.writable || !descriptor.configurable) {
        ++skipped; continue;
      }
      candidates.push({id: id, descriptor: descriptor,
        original: descriptor.value, wrapper: null});
    }
    if (!candidates.length) return refused(skipped ? 5 : 4);
    var held = {req: req, modules: modules, cache: cache,
      callback: onLoaded, records: [], closed: false,
      onStop: null, observed: 0, notified: 0,
      rejected: skipped, errors: 0};
    active = held;
    function wrap(record) {
      var id = record.id, original = record.original;
      return function (module, exports, innerRequire) {
        var moduleExports = null;
        var natural = false;
        try {
          var entry = ownData(cache, String(id));
          moduleExports = ownData(module, 'exports');
          natural = active === held && !held.closed &&
            req.m === modules && req.c === cache &&
            modules[id] === record.wrapper &&
            arguments.length >= 3 && innerRequire === req &&
            entry && entry.value === module &&
            module && module.i === id && moduleExports &&
            moduleExports.value === exports;
        } catch (_) { natural = false; }
        if (!natural) {
          if (held.rejected < MAX_MODULES) ++held.rejected;
          return root.Reflect.apply(original, this, arguments);
        }
        // Restore before calling the factory so recursive require and any
        // later wrapper see the original slot, even when the factory throws.
        try {
          Object.defineProperty(modules, String(id), record.descriptor);
          if (modules[id] !== original) throw new TypeError('factory restore');
        } catch (_) {
          ++held.errors;
          stopHeld(held);
          return root.Reflect.apply(original, this, arguments);
        }
        ++held.observed;
        var result;
        try { result = root.Reflect.apply(original, this, arguments); }
        catch (error) { stopHeld(held); throw error; }
        // The callback is observational. Its failure must never alter the
        // Store factory's result or throw into Webpack's loader.
        try {
          var finalExports = ownData(module, 'exports');
          var currentEntry = ownData(cache, String(id));
          if (active === held && !held.closed &&
              currentEntry && currentEntry.value === module &&
              finalExports) {
            ++held.notified;
            held.callback({id: id, exports: finalExports.value});
          }
        } catch (_) {
          ++held.errors;
          stopHeld(held);
        }
        return result;
      };
    }
    for (var i = 0; i < candidates.length; ++i) {
      var item = candidates[i];
      item.wrapper = wrap(item);
      try {
        Object.defineProperty(modules, String(item.id), {
          value: item.wrapper, writable: true, configurable: true,
          enumerable: item.descriptor.enumerable
        });
        if (modules[item.id] !== item.wrapper)
          throw new TypeError('factory hook');
        held.records.push(item);
      } catch (_) {
        ++held.errors;
        if (held.rejected < MAX_MODULES) ++held.rejected;
        try {
          if (modules[item.id] === item.wrapper)
            Object.defineProperty(modules, String(item.id),
              item.descriptor);
        } catch (_) {
          stopHeld(held);
          return refused(6);
        }
      }
    }
    if (!held.records.length) {
      stopHeld(held);
      return refused(6);
    }
    lastAttempt = {active: true, installed: held.records.length,
      observed: 0, notified: 0, rejected: held.rejected,
      errors: held.errors};
    held.onStop = typeof onStop === 'function' ? onStop : null;
    return {
      stop: function () { stopHeld(held); },
      status: function () { return snapshot(held); }
    };
  }
  root.KfcTen20NativeLateFactory = {attach: attach,
    lastStatus: function () { return lastAttempt; }};
})(typeof globalThis !== 'undefined' ? globalThis : this);
