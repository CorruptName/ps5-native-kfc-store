/* Bounded, read-only loader observation for an unsupported Store bundle.
 * The wrapper delegates every call unchanged. It never requires a module,
 * changes a Store return value, or selects a compatibility adapter.
 */
(function (root) {
  'use strict';
  if (!root || root.__kfcStoreFirmwareDiagnosticV1) return;
  var classifier = root.KfcNativeCapabilityClassifier;
  // The native prelude sets this only after hashing the active 13.60
  // RunScript argument against the pinned system HBC. Installed files alone
  // never authorize this extra observation.
  var systemProbe = root.__kfcStoreDiagnosticSystem1360ExactV1 === 1 ?
    root.__kfcStoreSystemExperienceShapeProbeV1 : null;
  var logOwner = root.console;
  var originalLog = logOwner && logOwner.log;
  var originalCall = Function.prototype.call;
  var requirements = [];
  var wrapper = null;
  var restoreTimer = null;
  var sampleTimer = null;
  var samples = 0;
  var best = null;
  var lastCapability = null;
  var lastRelation = null;
  var lastDiscovery = null;
  var finished = false;
  var lastSystem = null;
  // Count-only legacy timing probe. The original Store methods and Promise
  // objects are always returned unchanged. No module is required to find a
  // candidate, and no executor name, key, view ID or cache body is logged.
  var activeRequire = null;
  var entryExecuting = false;
  var bgsPrototype = null, bgsLoadDescriptor = null, bgsViewDescriptor = null;
  var bgsIdDescriptor = null;
  var bgsLoadWrapper = null, bgsViewWrapper = null, bgsIdWrapper = null;
  var bgsTimer = null;
  var sectionId = null;
  var bgs = {
    entryCaptures: 0, nestedCalls: 0, nestedBgsExports: 0,
    cachedBgsBefore: 0, bgsCandidates: 0, bgsWrapped: 0,
    bgsCalls: 0, storeKeyCalls: 0, resolved: 0, rejected: 0,
    thrown: 0, cacheBefore: 0, cacheAfter: 0,
    experienceIdCalls: 0, viewCalls: 0, viewLocalHits: 0,
    viewMisses: 0, sectionCandidates: 0, sectionMatch: 0,
    firstCallBeforeEntryReturn: 0, entryReturned: 0,
    callRestored: 0, directPrototype: 0, writableOwnCache: 0,
    errors: 0
  };
  var lastBgs = null;

  function log(line) {
    if (typeof line !== 'string' || line.length > 128 ||
        typeof originalLog !== 'function') return;
    try { Reflect.apply(originalLog, logOwner, [line]); } catch (_) {}
  }
  function bump(value) { return value < 999 ? value + 1 : value; }
  function cacheState(source) {
    try {
      var cache = own(source, '_cache');
      if (!cache || typeof cache !== 'object') return 0;
      var id = own(cache, 'id'), views = own(cache, 'views');
      var navTree = own(cache, 'navTree');
      if (id === '' && Array.isArray(views) && views.length === 0 &&
          navTree === undefined) return 1; // Exact cold shape.
      if (typeof id === 'string' && id.length > 0 &&
          Array.isArray(views) && navTree) return 2; // Loaded shape.
      return 3; // Own cache present, but neither expected shape.
    } catch (_) { bgs.errors = bump(bgs.errors); return 0; }
  }
  function bgsLine() {
    var names = ['entryCaptures', 'nestedCalls', 'nestedBgsExports',
      'cachedBgsBefore', 'bgsCandidates', 'bgsWrapped', 'bgsCalls',
      'storeKeyCalls', 'resolved', 'rejected', 'thrown', 'cacheBefore',
      'cacheAfter', 'experienceIdCalls', 'viewCalls', 'viewLocalHits',
      'viewMisses', 'sectionCandidates', 'sectionMatch',
      'firstCallBeforeEntryReturn', 'entryReturned', 'callRestored',
      'directPrototype', 'writableOwnCache', 'errors'];
    var values = [];
    for (var i = 0; i < names.length; ++i) values.push(bgs[names[i]]);
    return 'kfcbgst1|' + values.join('|');
  }
  function logBgs() {
    var line = bgsLine();
    if (line !== lastBgs) { lastBgs = line; log(line); }
  }
  function validRequire(factory, receiver, args) {
    if (args.length !== 4 || requirements.length >= (systemProbe ? 8 : 3))
      return null;
    try {
      var mod = args[1], exports = args[2], req = args[3];
      if (!mod || typeof mod !== 'object' ||
          !Number.isInteger(mod.i) || mod.i < 0 || mod.i >= 4096 ||
          mod.exports !== exports || receiver !== exports ||
          typeof req !== 'function' || req.s !== mod.i ||
          !Array.isArray(req.m) || req.m.length < 1 ||
          req.m.length > 4096 || req.m[mod.i] !== factory ||
          !req.c || typeof req.c !== 'object' || req.c[mod.i] !== mod)
        return null;
      for (var i = 0; i < requirements.length; ++i)
        if (requirements[i] === req) return null;
      return req;
    } catch (_) { return null; }
  }
  function rank(report) {
    return report.state === 2 ? 5 : report.state === 3 ? 4 :
      report.state === 4 ? 3 : report.state === 1 ? 2 :
      report.state === 5 ? 1 : 0;
  }
  function own(value, key) {
    if (!value || (typeof value !== 'object' &&
        typeof value !== 'function')) return undefined;
    var descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && Object.prototype.hasOwnProperty.call(
      descriptor, 'value') ? descriptor.value : undefined;
  }
  function moduleExports(req, id) {
    if (typeof req.m[id] !== 'function') return null;
    var module = own(req.c, String(id));
    return module && module.i === id ? own(module, 'exports') : null;
  }
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function inspectSectionId(req) {
    if (!req || !req.c) return;
    try {
      var keys = Object.keys(req.c);
      if (keys.length > 4096) return;
      var found = [];
      function consider(value) {
        var id = own(value, 'sectionId');
        if (typeof id !== 'string' || !UUID.test(id) ||
            found.indexOf(id) !== -1) return;
        if (found.length < 999) found.push(id);
      }
      for (var i = 0; i < keys.length; ++i) {
        var id = Number(keys[i]);
        if (!Number.isInteger(id) || id < 0 || id >= req.m.length)
          continue;
        var module = own(req.c, keys[i]);
        if (!module || own(module, 'i') !== id) continue;
        var exports = own(module, 'exports');
        consider(exports);
        if (!exports || typeof exports !== 'object') continue;
        var members = Object.keys(exports);
        if (members.length > 16) continue;
        for (var j = 0; j < members.length; ++j)
          consider(own(exports, members[j]));
      }
      bgs.sectionCandidates = found.length;
      sectionId = found.length === 1 ? found[0] : null;
    } catch (_) { bgs.errors = bump(bgs.errors); }
  }
  function restoreBgs() {
    if (!bgsPrototype) return;
    try {
      if (own(bgsPrototype, 'loadBgsExperience') === bgsLoadWrapper)
        Object.defineProperty(bgsPrototype, 'loadBgsExperience',
          bgsLoadDescriptor);
      if (own(bgsPrototype, 'getView') === bgsViewWrapper)
        Object.defineProperty(bgsPrototype, 'getView', bgsViewDescriptor);
      if (own(bgsPrototype, 'getExperienceId') === bgsIdWrapper)
        Object.defineProperty(bgsPrototype, 'getExperienceId',
          bgsIdDescriptor);
    } catch (_) { bgs.errors = bump(bgs.errors); }
  }
  function stopBgsTimer() {
    if (bgsTimer !== null) {
      try { root.clearTimeout(bgsTimer); }
      catch (_) { bgs.errors = bump(bgs.errors); }
      bgsTimer = null;
    }
  }
  function cacheHasView(source, id) {
    try {
      var cache = own(source, '_cache');
      var views = own(cache, 'views');
      if (!Array.isArray(views) || views.length > 2000) return false;
      for (var i = 0; i < views.length; ++i)
        if (own(views[i], 'id') === id) return true;
    } catch (_) { bgs.errors = bump(bgs.errors); }
    return false;
  }
  function decorateBgs(exports, fromNested, req) {
    try {
      var constructor = own(exports, 'default');
      var prototype = own(constructor, 'prototype');
      var load = prototype && Object.getOwnPropertyDescriptor(
        prototype, 'loadBgsExperience');
      var view = prototype && Object.getOwnPropertyDescriptor(
        prototype, 'getView');
      var experienceId = prototype && Object.getOwnPropertyDescriptor(
        prototype, 'getExperienceId');
      if (!load || !view || !experienceId ||
          typeof load.value !== 'function' ||
          typeof view.value !== 'function' ||
          typeof experienceId.value !== 'function') return;
      if (prototype === bgsPrototype) return;
      bgs.bgsCandidates = bump(bgs.bgsCandidates);
      if (fromNested) bgs.nestedBgsExports = bump(bgs.nestedBgsExports);
      else bgs.cachedBgsBefore = bump(bgs.cachedBgsBefore);
      if (bgs.bgsCandidates !== 1) {
        restoreBgs();
        stopBgsTimer();
        bgs.bgsWrapped = 0;
        logBgs();
        return;
      }
      if (!load.configurable || !view.configurable ||
          !experienceId.configurable || !load.writable ||
          !view.writable || !experienceId.writable) return;
      bgsPrototype = prototype;
      activeRequire = req;
      bgsLoadDescriptor = load;
      bgsViewDescriptor = view;
      bgsIdDescriptor = experienceId;
      bgsLoadWrapper = function () {
        bgs.bgsCalls = bump(bgs.bgsCalls);
        var storeKey = arguments[0] === 'storeExperience';
        if (storeKey) {
          bgs.storeKeyCalls = bump(bgs.storeKeyCalls);
          if (bgs.storeKeyCalls === 1) {
            bgs.cacheBefore = cacheState(this);
            bgs.firstCallBeforeEntryReturn = entryExecuting ? 1 : 0;
            try {
              bgs.directPrototype =
                Object.getPrototypeOf(this) === bgsPrototype ? 1 : 0;
              var cacheDescriptor = Object.getOwnPropertyDescriptor(
                this, '_cache');
              bgs.writableOwnCache = cacheDescriptor &&
                Object.prototype.hasOwnProperty.call(cacheDescriptor, 'value') &&
                cacheDescriptor.writable ? 1 : 0;
            } catch (_) { bgs.errors = bump(bgs.errors); }
          }
        }
        var source = this, result;
        try { result = Reflect.apply(load.value, source, arguments); }
        catch (error) {
          if (storeKey) {
            bgs.thrown = bump(bgs.thrown);
            bgs.cacheAfter = cacheState(source);
          }
          logBgs();
          throw error;
        }
        if (result && typeof result.then === 'function') {
          try {
            result.then(function () {
              if (storeKey) {
                bgs.resolved = bump(bgs.resolved);
                bgs.cacheAfter = cacheState(source);
              }
              logBgs();
            }, function () {
              if (storeKey) {
                bgs.rejected = bump(bgs.rejected);
                bgs.cacheAfter = cacheState(source);
              }
              logBgs();
            });
          } catch (_) { bgs.errors = bump(bgs.errors); }
        }
        logBgs();
        return result;
      };
      bgsViewWrapper = function (id) {
        bgs.viewCalls = bump(bgs.viewCalls);
        if (bgs.viewCalls === 1 && !sectionId)
          inspectSectionId(activeRequire);
        if (cacheHasView(this, id))
          bgs.viewLocalHits = bump(bgs.viewLocalHits);
        else bgs.viewMisses = bump(bgs.viewMisses);
        if (bgs.viewCalls === 1 && sectionId && sectionId === id)
          bgs.sectionMatch = 1;
        logBgs();
        return Reflect.apply(view.value, this, arguments);
      };
      bgsIdWrapper = function () {
        bgs.experienceIdCalls = bump(bgs.experienceIdCalls);
        logBgs();
        return Reflect.apply(experienceId.value, this, arguments);
      };
      Object.defineProperty(prototype, 'loadBgsExperience',
        {value: bgsLoadWrapper, writable: load.writable,
          enumerable: load.enumerable, configurable: load.configurable});
      Object.defineProperty(prototype, 'getView',
        {value: bgsViewWrapper, writable: view.writable,
          enumerable: view.enumerable, configurable: view.configurable});
      Object.defineProperty(prototype, 'getExperienceId',
        {value: bgsIdWrapper, writable: experienceId.writable,
          enumerable: experienceId.enumerable,
          configurable: experienceId.configurable});
      bgs.bgsWrapped = 1;
      stopBgsTimer();
      bgsTimer = root.setTimeout(function () {
        bgsTimer = null;
        restoreBgs();
        bgs.bgsWrapped = 0;
        logBgs();
      }, 20000);
      logBgs();
    } catch (_) {
      bgs.errors = bump(bgs.errors);
      restoreBgs();
      bgs.bgsWrapped = 0;
      logBgs();
    }
  }
  function inspectCachedBgs(req) {
    try {
      var keys = Object.keys(req.c);
      if (keys.length > 4096) return;
      for (var i = 0; i < keys.length; ++i) {
        var id = Number(keys[i]);
        if (!Number.isInteger(id) || id < 0 || id >= req.m.length)
          continue;
        decorateBgs(moduleExports(req, id), false, req);
      }
    } catch (_) { bgs.errors = bump(bgs.errors); }
  }
  function validNested(factory, receiver, args) {
    if (args.length !== 4 ||
        bgs.nestedCalls >= 999) return false;
    try {
      var module = args[1], exports = args[2], req = args[3];
      return requirements.indexOf(req) !== -1 && module &&
        Number.isInteger(module.i) && module.i >= 0 &&
        module.i < req.m.length && module.i !== req.s &&
        receiver === exports && module.exports === exports &&
        req.m[module.i] === factory && req.c[module.i] === module;
    } catch (_) { bgs.errors = bump(bgs.errors); return false; }
  }
  function inspectSystem(req) {
    if (!systemProbe || typeof systemProbe.attach !== 'function' ||
        typeof systemProbe.status !== 'function' ||
        systemProbe.status().state !== 0 ||
        req.s !== 638 || req.m.length !== 1904 ||
        !moduleExports(req, 638)) return;
    // These are the saved system_13_0 module roles. #44 exports the actual
    // client only after the Store itself creates it during React render.
    // Never call #1503.createEmsClient or require an uncached module.
    var owner = moduleExports(req, 44);
    var sdk = moduleExports(req, 893);
    var creator = moduleExports(req, 1503);
    var client = own(owner, 'client');
    var klass = own(sdk, 'default');
    var prototype = own(klass, 'prototype');
    if (!client || !prototype || typeof prototype !== 'object' ||
        !Object.prototype.isPrototypeOf.call(prototype, client) ||
        typeof own(creator, 'createEmsClient') !== 'function' ||
        typeof own(client, 'clientID') !== 'string' ||
        !own(client, 'delivery')) return;
    try {
      systemProbe.attach({entryId: 638, moduleCount: 1904,
        sdkModuleId: 893}, client);
    } catch (_) {}
  }
  function logSystem() {
    if (!systemProbe || typeof systemProbe.report !== 'function') return;
    try {
      var line = systemProbe.report();
      if (line !== lastSystem) { lastSystem = line; log(line); }
    } catch (_) {}
  }
  function inspect() {
    if (!classifier || typeof classifier.inspect !== 'function' ||
        typeof classifier.line !== 'function') return;
    for (var i = 0; i < requirements.length; ++i) {
      try {
        var report = classifier.inspect(requirements[i]);
        if (!best || rank(report) >= rank(best)) best = report;
        inspectSystem(requirements[i]);
      } catch (_) {}
    }
    var line = best && classifier.line(best);
    if (line && line !== lastCapability) {
      lastCapability = line;
      log(line);
    }
    if (best && typeof classifier.relationLine === 'function') {
      var relation = classifier.relationLine(best);
      if (relation && relation !== lastRelation) {
        lastRelation = relation;
        log(relation);
      }
    }
    if (typeof classifier.inspectDiscovery === 'function' &&
        typeof classifier.discoveryLine === 'function') {
      for (var j = 0; j < requirements.length; ++j) {
        try {
          var discovery = classifier.discoveryLine(
            classifier.inspectDiscovery(requirements[j]));
          if (discovery && discovery !== lastDiscovery) {
            lastDiscovery = discovery;
            log(discovery);
          }
        } catch (_) {}
      }
    }
    logSystem();
  }
  function restore() {
    try {
      if (wrapper && Function.prototype.call === wrapper) {
        Function.prototype.call = originalCall;
        bgs.callRestored = 1;
        logBgs();
      }
    } catch (_) {}
  }
  function clear() {
    if (restoreTimer !== null) root.clearTimeout(restoreTimer);
    if (sampleTimer !== null) root.clearTimeout(sampleTimer);
    restoreTimer = null;
    sampleTimer = null;
    if (systemProbe && typeof systemProbe.uninstall === 'function') {
      try { systemProbe.uninstall(); } catch (_) {}
      logSystem();
    }
    requirements.length = 0;
    best = null;
  }
  function sample() {
    sampleTimer = null;
    inspect();
    if (activeRequire) inspectSectionId(activeRequire);
    logBgs();
    if (++samples < (systemProbe ? 30 : 6))
      sampleTimer = root.setTimeout(sample, 400);
    else clear();
  }
  function finish() {
    if (finished) return;
    finished = true;
    restore();
    if (restoreTimer !== null) root.clearTimeout(restoreTimer);
    restoreTimer = null;
    if (sampleTimer === null) sample();
    logBgs();
  }
  if (classifier && typeof classifier.inspect === 'function' &&
      typeof Reflect !== 'undefined' && typeof Reflect.apply === 'function' &&
      typeof root.setTimeout === 'function' &&
      typeof root.clearTimeout === 'function' &&
      typeof originalCall === 'function') {
    wrapper = function (receiver) {
      var candidate = validRequire(this, receiver, arguments);
      if (candidate) {
        requirements.push(candidate);
        bgs.entryCaptures = bump(bgs.entryCaptures);
        inspectCachedBgs(candidate);
        entryExecuting = true;
        logBgs();
      }
      var nested = validNested(this, receiver, arguments);
      if (nested) bgs.nestedCalls = bump(bgs.nestedCalls);
      var result;
      try { result = Reflect.apply(originalCall, this, arguments); }
      catch (error) {
        if (candidate) {
          entryExecuting = false;
          bgs.entryReturned = 1;
        }
        logBgs();
        throw error;
      }
      if (nested) decorateBgs(arguments[1].exports, true, arguments[3]);
      if (candidate) {
        entryExecuting = false;
        bgs.entryReturned = 1;
        if (activeRequire === candidate) inspectSectionId(candidate);
      }
      logBgs();
      // The actual client is installed during Store render, which may start
      // soon after the entry returns. Poll cached exports only; never invoke
      // a Store factory or method to make the client appear.
      if (systemProbe && candidate && sampleTimer === null && samples === 0)
        sampleTimer = root.setTimeout(sample, 100);
      return result;
    };
    try {
      Function.prototype.call = wrapper;
      if (Function.prototype.call === wrapper) {
        restoreTimer = root.setTimeout(finish, 3000);
        root.__kfcStoreFirmwareDiagnosticV1 = { armed: true, finish: finish };
        logBgs();
        return;
      }
    } catch (_) {}
    restore();
    clear();
  }
  throw new Error('firmware-diagnostic-observer-unavailable');
})(typeof globalThis !== 'undefined' ? globalThis : this);
