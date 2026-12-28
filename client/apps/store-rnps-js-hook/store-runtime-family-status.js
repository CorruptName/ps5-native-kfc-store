/* Numeric-only status for the opt-in runtime-family visual trial. */
(function (root) {
  'use strict';
  if (!root || root.__kfcStoreRuntimeFamilyStatusV1) return;
  var timers = [];
  var actionTimer = null;
  var samples = 0;
  // The Store entry can replace console.log after this prelude. Retain the
  // original bridge so delayed discovery and the post-entry sample arrive.
  var logOwner = root.console;
  var originalLog = logOwner && logOwner.log;
  function status(api) {
    try { return api && typeof api.status === 'function' ? api.status() : null; }
    catch (_) { return null; }
  }
  function number(value) {
    return Number.isInteger(value) && value >= 0 && value <= 99999 ? value : 0;
  }
  function nativeNumber(value) {
    return Number.isInteger(value) && value >= 0 && value <= 65535 ? value : 0;
  }
  function emitNativeHandoff() {
    if (typeof originalLog !== 'function') return false;
    var native = status(root.KfcNativeDeliveryCaptured) || {};
    var optional = root.__kfcTen20NativeActionStatusV1 || {};
    var values = [native.actionAttempt, native.actionStage,
      native.actionReason, native.actionReady,
      native.optionalAttachAttempts, native.optionalAttachReady,
      native.cacheNotifyAttempts, native.cacheNotifyReady,
      optional.install === true ? 1 : 0];
    for (var i = 0; i < values.length; ++i)
      values[i] = nativeNumber(values[i]);
    try {
      Reflect.apply(originalLog, logOwner, ['kfcnh1|' + values.join('|')]);
      return true;
    } catch (_) { return false; }
  }
  function roleMask(roles) {
    var keys = ['catalog', 'product', 'actions', 'image',
      'search', 'cart', 'navigation', 'routes'];
    var mask = 0;
    if (roles && typeof roles === 'object')
      for (var i = 0; i < keys.length; ++i)
        if (roles[keys[i]] === true) mask |= 1 << i;
    return mask;
  }
  function emitInstall() {
    if (typeof originalLog !== 'function') return false;
    var install = status(root.KfcLegacyRuntimeInstall) || {};
    var states = ['unavailable', 'ready', 'dispatching', 'accepted',
      'transferring', 'finalizing', 'completed', 'failed', 'uncertain'];
    var state = states.indexOf(install.nativeState);
    var values = [install.navigationMask, install.armPolls,
      install.armAccepted, install.armRejected, install.polls,
      install.accepted, install.rejected, install.pollErrors,
      install.pollTimeouts, state < 0 ? 0 : state + 1,
      install.nativeFresh ? 1 : 0, install.mountedDetail ? 1 : 0,
      install.refreshes, install.remounts, install.emitted];
    for (var i = 0; i < values.length; ++i) values[i] = number(values[i]);
    try {
      Reflect.apply(originalLog, logOwner, ['kfcinst1|' + values.join('|')]);
      return true;
    } catch (_) { return false; }
  }
  function emitActions() {
    if (typeof originalLog !== 'function') return false;
    var companion = status(root.KfcLegacyCompanions) || {};
    var utility = companion.utility || {};
    var search = status(root.KfcLegacyRuntimeSearch) || {};
    var values = [utility.searchHandlerCalls,
      utility.searchBridgeCalls, utility.searchBridgeAccepted,
      utility.searchBridgeRejected, utility.searchUtilityAttempts,
      utility.searchUtilityOpened, utility.searchDelegated,
      utility.cartHandlerCalls, utility.cartUtilityAttempts,
      utility.cartUtilityOpened, utility.cartDelegated,
      utility.navigationAttempts, utility.navigationReturned,
      utility.navigationRejected, search.ready ? 1 : 0,
      search.presses, search.rejected, search.errors,
      search.submissions, companion.lateAmbiguousMask,
      companion.lazyFactories, companion.lazyFactoryCalls,
      companion.searchBackHandled, companion.searchBackRefused];
    for (var i = 0; i < values.length; ++i) values[i] = number(values[i]);
    try {
      Reflect.apply(originalLog, logOwner, ['kfcact1|' + values.join('|')]);
      return true;
    } catch (_) { return false; }
  }
  function action() {
    if (actionTimer !== null || typeof root.setTimeout !== 'function') return;
    try {
      actionTimer = root.setTimeout(function () {
        actionTimer = null;
        emitActions();
        emitInstall();
      }, 0);
    } catch (_) { actionTimer = null; }
  }
  function emit() {
    if (typeof originalLog !== 'function') return false;
    var family = status(root.KfcStoreFamilyBootstrap) || {};
    var bgs = status(root.KfcDynamicBgsExperience) || {};
    var cold = status(root.KfcColdBgsSeed) || {};
    var native = status(root.KfcNativeDeliveryCaptured) || {};
    var companion = status(root.KfcLegacyCompanions) || {};
    var graph = companion.graph || {};
    var adapter = status(root.__kfcStoreFetchAdapterV1) || {};
    var full = status(root.KfcFullOverlay) || {};
    var install = status(root.KfcLegacyRuntimeInstall) || {};
    var values = [
      family.state, family.reason, family.family, family.entryId,
      family.moduleCount, family.calls, family.handoffs,
      bgs.state, bgs.bgsCalls, bgs.coldSeeds,
      bgs.firstViewHandoffs, bgs.firstViewDeclines,
      bgs.errors, cold.stage, cold.attempts, cold.seeds,
      cold.declines, cold.pendingFirstView ? 1 : 0,
      native.state, native.deliveryArmed ? 1 : 0,
      companion.state, companion.reason, roleMask(companion.roles),
      bgs.reason, bgs.seedGateReason, cold.reason, cold.errors,
      adapter.installed ? 1 : 0, adapter.ownsFetch ? 1 : 0,
      full.installed ? 1 : 0, full.active ? 1 : 0,
      graph.bgsNavCalls, graph.bgsNavItems, graph.bgsNavErrors,
      graph.bgsViewCalls, graph.bgsViewChildren, graph.bgsViewErrors,
      graph.managerFound, graph.managerNavCalls, graph.managerNavRoots,
      graph.managerNavErrors, graph.managerSceneCalls,
      graph.managerSceneChildren, graph.managerSceneErrors,
      graph.categoryCalls, graph.categoryProducts, graph.categoryErrors,
      full.mode === 'draft_v2' ? 2 : full.mode === 'draft' ? 1 : 0,
      install.navigationMask, install.armPolls
    ];
    for (var i = 0; i < values.length; ++i) values[i] = number(values[i]);
    try {
      Reflect.apply(originalLog, logOwner, ['kfcfam2|' + values.join('|')]);
      emitActions();
      emitInstall();
      emitNativeHandoff();
      ++samples;
      return true;
    }
    catch (_) { return false; }
  }
  function stop() {
    if (typeof root.clearTimeout === 'function')
      for (var i = 0; i < timers.length; ++i)
        try { root.clearTimeout(timers[i]); } catch (_) {}
    timers = [];
    if (actionTimer !== null) {
      try { root.clearTimeout(actionTimer); } catch (_) {}
      actionTimer = null;
    }
  }
  if (typeof root.setTimeout !== 'function') throw new Error('status-timer');
  Object.defineProperty(root, '__kfcStoreRuntimeFamilyStatusV1', {
    value: Object.freeze({emit: emit, action: action, stop: stop,
      nativeHandoff: emitNativeHandoff,
      status: function () { return {samples: samples}; }}),
    configurable: true, writable: false
  });
  var delays = [100, 1500, 4000, 12000, 24000, 45000];
  for (var j = 0; j < delays.length; ++j)
    timers.push(root.setTimeout(emit, delays[j]));
})(typeof globalThis === 'object' ? globalThis : this);
