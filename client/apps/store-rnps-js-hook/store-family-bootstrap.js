/* Opt-in, single observer for a naturally executed Store loader. It makes
 * no firmware or module-number choice. A candidate method is decorated at
 * its factory return; the family is validated again at its first request.
 */
(function (root) {
  'use strict';
  if (!root || root.KfcStoreFamilyBootstrap) return;
  var MAX_MODULES = 4096, MAX_FACTORIES = 8192, UNKNOWN = 99999;
  var state = 0, reason = 0, req = null, entryId = UNKNOWN;
  var moduleCount = UNKNOWN, originalCall = null, observer = null;
  var timer = null, calls = 0, validatedCalls = 0;
  var factories = 0, handoffs = 0, errors = 0;
  var scans = 0, family = 0, companionHandoff = 0;
  var released = false, visualReleased = false, scanning = false;
  var rescanTimers = [], rescansScheduled = false;

  function own(value, key) {
    if (!value || (typeof value !== 'object' &&
        typeof value !== 'function')) return undefined;
    try {
      var d = Object.getOwnPropertyDescriptor(value, key);
      return d && Object.prototype.hasOwnProperty.call(d, 'value') ?
        d.value : undefined;
    } catch (_) { return undefined; }
  }
  function stopTimer() {
    if (timer !== null) {
      try { root.clearTimeout(timer); } catch (_) { ++errors; }
      timer = null;
    }
    for (var i = 0; i < rescanTimers.length; ++i)
      try { root.clearTimeout(rescanTimers[i]); } catch (_) { ++errors; }
    rescanTimers = [];
  }
  function restore() {
    try {
      if (observer && Function.prototype.call === observer)
        Function.prototype.call = originalCall;
      return !observer || Function.prototype.call === originalCall;
    } catch (_) { ++errors; return false; }
  }
  function releaseHandoff() {
    if (released) return;
    released = true;
    var companions = root.KfcLegacyCompanions;
    if (companionHandoff && companions &&
        typeof companions.uninstall === 'function')
      try { companions.uninstall(); } catch (_) { ++errors; }
    var api = family === 2 ? root.KfcNativeDeliveryCaptured :
      family === 3 ? root.KfcDynamicBgsExperience : null;
    if (api && typeof api.uninstall === 'function')
      try { api.uninstall(); } catch (_) { ++errors; }
  }
  function releaseVisual() {
    if (visualReleased) return;
    visualReleased = true;
    var cold = root.KfcColdBgsSeed;
    var full = root.KfcFullOverlay;
    var adapter = root.__kfcStoreFetchAdapterV1;
    if (cold && typeof cold.stop === 'function')
      try { cold.stop(); } catch (_) { ++errors; }
    if (full && typeof full.uninstall === 'function')
      try { full.uninstall(); } catch (_) { ++errors; }
    if (adapter && typeof adapter.uninstall === 'function')
      try { adapter.uninstall(); } catch (_) { ++errors; }
    try { delete root.__kfcStoreVisualJsonV1; }
    catch (_) { ++errors; }
  }
  function emitFinalStatus() {
    var status = root.__kfcStoreRuntimeFamilyStatusV1;
    if (status && typeof status.emit === 'function')
      try { status.emit(); } catch (_) { ++errors; }
  }
  function refuse(code) {
    reason = code; state = 5;
    restore(); stopTimer();
    emitFinalStatus();
    releaseHandoff();
    releaseVisual();
  }
  function validFactory(factory, receiver, module, exports,
                        activeRequire, first) {
    if (typeof activeRequire !== 'function' ||
        !Array.isArray(activeRequire.m) ||
        !activeRequire.c || typeof activeRequire.c !== 'object')
      return UNKNOWN;
    var count = activeRequire.m.length, id = own(module, 'i');
    if (!Number.isInteger(count) || count < 1 || count > MAX_MODULES ||
        !Number.isInteger(id) || id < 0 || id >= count ||
        own(module, 'exports') !== exports || receiver !== exports ||
        own(activeRequire.m, String(id)) !== factory ||
        own(activeRequire.c, String(id)) !== module ||
        (first && activeRequire.s !== id) ||
        (!first && (activeRequire !== req || count !== moduleCount)))
      return UNKNOWN;
    return id;
  }
  function roleCandidates() {
    ++scans;
    var native = root.KfcNativeCapabilityClassifier.inspect(req);
    var legacy = root.KfcLegacyBgsRoleResolver.inspect(req);
    if (!native || !legacy || native.entryId !== entryId ||
        native.moduleCount !== moduleCount ||
        legacy.entryId !== entryId ||
        legacy.moduleCount !== moduleCount)
      return {error: 1};
    // A native bundle can cache several client/delivery classes before it
    // creates the one Store owner. The classifier reports that partial cache
    // as ambiguous, then proves the owner relationship on a later factory.
    // Only a duplicate defining facade/owner or multiple owner matches is
    // irreducible at this point. Keep observing the partial cache instead of
    // removing the visual adapter before the Store has finished loading.
    if (native.state === 5 || native.ownerCount > 1 ||
        native.facadeCount > 1 || native.clientMatchCount > 1 ||
        native.deliveryMatchCount > 1)
      return {error: 2};
    var facade = native.state === 2 && native.facadeCount === 1 ?
      native.facadeModule : UNKNOWN;
    if (facade !== UNKNOWN && legacy.state === 2 &&
        legacy.roles && legacy.roles.bgs) return {error: 3};
    // A BGS handoff requires the absence of a native owner/facade. If both
    // defining roles are present, neither family is selected.
    if (facade === UNKNOWN && native.ownerCount === 0 &&
        native.facadeCount === 0 && native.clientCount === 0 &&
        native.deliveryCount === 0 &&
        (legacy.state === 3 || legacy.state === 4)) return {error: 2};
    var bgs = native.ownerCount === 0 && native.clientCount === 0 &&
      native.deliveryCount === 0 && native.facadeCount === 0 &&
      legacy.state === 2 && legacy.roles && legacy.roles.bgs ?
      legacy.roles.bgs.moduleId : UNKNOWN;
    return {facade: facade, bgs: bgs, legacy: legacy, native: native};
  }
  function handoff(roles) {
    if (roles.facade === UNKNOWN && roles.bgs === UNKNOWN) return;
    // The companion's short natural-factory observer must begin only after
    // this bootstrap observer has been restored. Otherwise each wrapper can
    // mistake the other for a native Function.prototype.call replacement.
    if (!restore()) { refuse(9); return; }
    if (roles.facade !== UNKNOWN) {
      if (!root.KfcNativeDeliveryCaptured.armCaptured(req, {
        activeBundle: true, entryId: entryId,
        moduleCount: moduleCount, facadeModule: roles.facade
      })) { refuse(7); return; }
      family = 2;
    } else if (roles.bgs !== UNKNOWN) {
      if (!root.KfcDynamicBgsExperience.armCaptured(req, {
        activeBundle: true, entryId: entryId,
        moduleCount: moduleCount, bgsCandidates: [roles.bgs],
        roles: roles.legacy
      })) { refuse(8); return; }
      family = 3;
      var companions = root.KfcLegacyCompanions;
      if (companions && typeof companions.armCaptured === 'function') {
        try {
          companionHandoff = companions.armCaptured(req, {
            activeBundle: true, entryId: entryId,
            moduleCount: moduleCount, roles: roles.legacy
          }) ? 1 : 0;
        } catch (_) { ++errors; companionHandoff = 0; }
      }
    } else return;
    handoffs++;
    state = 3;
    stopTimer();
  }
  function possibleFamilyExport(exports) {
    if (!exports || typeof exports !== 'object') return false;
    var source = own(exports, 'default');
    var prototype = own(source, 'prototype');
    var owner = own(exports, 'client');
    return typeof own(prototype, 'loadBgsExperience') === 'function' ||
      (typeof own(exports, 'fetchExperience') === 'function' &&
       typeof own(exports, 'fetchView') === 'function') ||
      (owner && typeof own(owner, 'clientID') === 'string' &&
       own(owner, 'delivery') &&
       Object.prototype.hasOwnProperty.call(owner,
         'currentExperience'));
  }
  function inspectRoles() {
    if (state !== 2 || scanning) return;
    var roles, failed = false;
    scanning = true;
    try { roles = roleCandidates(); }
    catch (_) { ++errors; failed = true; }
    finally { scanning = false; }
    if (failed) { refuse(4); return; }
    if (roles.error) { refuse(roles.error === 2 || roles.error === 3 ?
      6 : 4); return; }
    handoff(roles);
  }
  function scheduleRescans() {
    if (rescansScheduled || state !== 2) return;
    rescansScheduled = true;
    var delays = [50, 200, 750];
    for (var i = 0; i < delays.length; ++i)
      try {
        rescanTimers.push(root.setTimeout(function () {
          if (state === 2) inspectRoles();
        }, delays[i]));
      } catch (_) { ++errors; }
  }
  function arm(options) {
    if (state !== 0 || !options ||
        options.activeStorePrelude !== true ||
        !root.KfcStoreRuntimeFamilySelector ||
        !root.KfcNativeCapabilityClassifier ||
        !root.KfcLegacyBgsRoleResolver ||
        !root.KfcNativeDeliveryCaptured ||
        !root.KfcDynamicBgsExperience ||
        !root.Reflect || typeof root.Reflect.apply !== 'function' ||
        typeof root.setTimeout !== 'function' ||
        typeof root.clearTimeout !== 'function') return false;
    originalCall = Function.prototype.call;
    observer = function (receiver, module, exports, activeRequire) {
      // Classifier introspection itself uses Function.prototype.call. Those
      // calls are not Store factories and must not exhaust the loader budget
      // or reenter a partially completed classification scan.
      if (scanning) return Reflect.apply(originalCall, this, arguments);
      var entered = false, id = UNKNOWN;
      // Keep the diagnostic call count, but bound only proved Store factory
      // invocations. ShellUI can make many unrelated Function.call calls
      // while this observer waits for the Store's live owner relationship.
      if (calls < UNKNOWN) ++calls;
      if (state === 1 && arguments.length === 4) {
        try {
          id = validFactory(this, receiver, module, exports,
                            activeRequire, true);
          if (id !== UNKNOWN) {
            if (++validatedCalls > MAX_FACTORIES) refuse(10);
            else {
              req = activeRequire; entryId = id;
              moduleCount = req.m.length; state = 2; entered = true;
              scheduleRescans();
              // Existing cached exports are visible before entry executes.
              inspectRoles();
            }
          }
        } catch (_) { ++errors; refuse(4); }
      } else if (state === 2 && arguments.length === 4) {
        try {
          id = validFactory(this, receiver, module, exports,
                            activeRequire, false);
          if (id !== UNKNOWN && ++validatedCalls > MAX_FACTORIES) refuse(10);
        } catch (_) { ++errors; refuse(4); }
      }
      var result;
      try { result = Reflect.apply(originalCall, this, arguments); }
      catch (error) {
        refuse(11);
        throw error;
      }
      if (state === 2 && id !== UNKNOWN) {
        ++factories;
        if (possibleFamilyExport(own(module, 'exports'))) inspectRoles();
      }
      // The entry may have imported family modules through a loader path that
      // did not surface as a nested .call here. One final scan remains cheap
      // and preserves the preexisting handoff order.
      if (state === 2 && entered) inspectRoles();
      return result;
    };
    try {
      state = 1;
      Function.prototype.call = observer;
      if (Function.prototype.call !== observer) throw Error();
      timer = root.setTimeout(function () {
        if (state === 1 || state === 2) {
          if (state === 2) inspectRoles();
        }
        if (state === 1 || state === 2) {
          reason = 12; state = 4; restore();
          emitFinalStatus();
          releaseVisual();
        }
        timer = null;
      }, 3000);
      return true;
    } catch (_) { ++errors; refuse(1); return false; }
  }
  function uninstall() {
    restore(); stopTimer(); releaseHandoff();
    releaseVisual();
    req = null; state = 6;
  }
  function status() {
    return {state: state, reason: reason, family: family,
      companions: companionHandoff,
      entryId: entryId, moduleCount: moduleCount, calls: calls,
      validatedCalls: validatedCalls, factories: factories,
      scans: scans, handoffs: handoffs,
      visualReleased: visualReleased, errors: errors};
  }
  Object.defineProperty(root, 'KfcStoreFamilyBootstrap', {
    value: Object.freeze({arm: arm, finishBundle: function () {},
      uninstall: uninstall, status: status}),
    configurable: false, writable: false
  });
})(typeof globalThis === 'object' ? globalThis : this);
