/* Opt-in, read-only Store loader capability probe.
 *
 * Observe one Webpack entry in the Store executor, then inspect only modules
 * already present in its cache. Never require a module or change an export.
 * This is a diagnostic: method names alone do not authorize an overlay.
 */
(function (root) {
  'use strict';
  var slot = '__kfcStoreRuntimeCapabilityProbeV1';
  if (!root || root[slot]) return;

  var originalCall = null;
  var wrappedCall = null;
  var requireFn = null;
  var timer = null;
  var state = 0; // 0 idle, 1 observing, 2 captured, 3 expired, 4 stopped
  var entryId = -1;
  var moduleCount = 0;
  var cacheCount = 0;
  var scans = 0;
  var legacyCount = 0;
  var deliveryCount = 0;
  var legacyModule = -1;
  var deliveryModule = -1;
  var errors = 0;
  var maxModules = 4096;
  var maxScans = 4;

  function bump(value) { return value < 65535 ? value + 1 : 65535; }
  function ownData(value, key) {
    if (!value || (typeof value !== 'object' &&
                   typeof value !== 'function')) return null;
    var descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && Object.prototype.hasOwnProperty.call(descriptor,
      'value') ? descriptor.value : null;
  }
  function ownMethod(value, key) {
    return typeof ownData(value, key) === 'function';
  }
  function methods(value) {
    if (!value || (typeof value !== 'object' &&
                   typeof value !== 'function')) return 0;
    var candidate = value;
    if (typeof value === 'function') candidate = ownData(value, 'prototype');
    var legacy = false;
    var experience = false;
    var profile = false;
    for (var depth = 0; depth < 2 && candidate; ++depth) {
      legacy = legacy || ownMethod(candidate, 'loadBgsExperience');
      experience = experience || ownMethod(candidate, 'getExperience');
      profile = profile || ownMethod(candidate, 'getProfile');
      candidate = Object.getPrototypeOf(candidate);
    }
    return (legacy ? 1 : 0) | (experience && profile ? 2 : 0);
  }
  function inspectExports(value) {
    var flags = methods(value);
    var defaultExport = ownData(value, 'default');
    if (defaultExport) flags |= methods(defaultExport);
    return flags;
  }
  function restore() {
    if (wrappedCall && Function.prototype.call === wrappedCall)
      Function.prototype.call = originalCall;
    if (timer !== null) {
      root.clearTimeout(timer);
      timer = null;
    }
  }
  function scan() {
    if (state !== 2 || !requireFn || scans >= maxScans) return;
    ++scans;
    try {
      var cache = requireFn.c;
      var keys = Object.keys(cache);
      if (keys.length > maxModules) { errors = bump(errors); return; }
      cacheCount = keys.length;
      var legacyIds = Object.create(null);
      var deliveryIds = Object.create(null);
      for (var i = 0; i < keys.length; ++i) {
        var key = keys[i];
        if (!/^(0|[1-9][0-9]{0,3})$/.test(key)) continue;
        var module = ownData(cache, key);
        if (!module || module.i !== Number(key)) continue;
        var exports = ownData(module, 'exports');
        var flags = inspectExports(exports);
        if (flags & 1) legacyIds[key] = true;
        if (flags & 2) deliveryIds[key] = true;
      }
      var legacyKeys = Object.keys(legacyIds);
      var deliveryKeys = Object.keys(deliveryIds);
      legacyCount = legacyKeys.length;
      deliveryCount = deliveryKeys.length;
      legacyModule = legacyKeys.length === 1 ? Number(legacyKeys[0]) : -1;
      deliveryModule = deliveryKeys.length === 1 ? Number(deliveryKeys[0]) : -1;
    } catch (_) { errors = bump(errors); }
    if (scans < maxScans) {
      try { timer = root.setTimeout(scan, 250); }
      catch (_) { errors = bump(errors); }
    } else {
      requireFn = null;
      timer = null;
    }
  }
  function loader(factory, receiver, args) {
    if (args.length !== 3) return null;
    var module = args[0];
    var exports = args[1];
    var req = args[2];
    if (!module || typeof module !== 'object' ||
        !Number.isInteger(module.i) || module.i < 0 ||
        module.i >= maxModules || module.exports !== exports ||
        receiver !== exports || typeof req !== 'function' ||
        req.s !== module.i || !Array.isArray(req.m) ||
        req.m.length < 1 || req.m.length > maxModules ||
        req.m[module.i] !== factory || !req.c ||
        req.c[module.i] !== module) return null;
    return req;
  }
  function arm() {
    if (state !== 0 || !root.Reflect ||
        typeof root.Reflect.apply !== 'function' ||
        typeof root.setTimeout !== 'function' ||
        typeof root.clearTimeout !== 'function') return false;
    originalCall = Function.prototype.call;
    wrappedCall = function (receiver) {
      var args = Reflect.apply(Array.prototype.slice, arguments, [1]);
      if (state === 1) {
        try {
          var req = loader(this, receiver, args);
          if (req) {
            requireFn = req;
            entryId = req.s;
            moduleCount = req.m.length;
            state = 2;
            restore();
            timer = root.setTimeout(scan, 0);
          }
        } catch (_) { errors = bump(errors); }
      }
      return Reflect.apply(this, receiver, args);
    };
    try {
      Function.prototype.call = wrappedCall;
      if (Function.prototype.call !== wrappedCall)
        throw new Error('call is read only');
      timer = root.setTimeout(function () {
        if (state === 1) state = 3;
        restore();
      }, 2000);
      state = 1;
      return true;
    } catch (_) {
      errors = bump(errors);
      restore();
      state = 4;
      return false;
    }
  }
  function stop() {
    if (state === 4) return;
    state = 4;
    restore();
    requireFn = null;
  }
  function status() {
    return {state: state, entryId: entryId,
      moduleCount: moduleCount, cacheCount: cacheCount, scans: scans,
      legacyCount: legacyCount, deliveryCount: deliveryCount,
      legacyModule: legacyModule, deliveryModule: deliveryModule,
      errors: errors};
  }
  root[slot] = {arm: arm, stop: stop, status: status};
})(typeof globalThis !== 'undefined' ? globalThis : this);
