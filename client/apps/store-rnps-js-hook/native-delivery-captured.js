/* Opt-in native-delivery handoff for a naturally captured Store loader.
 * A facade is observed after its factory returns, before require returns.
 * Nothing is required by module number. The first facade request must prove
 * the complete owner/client/delivery relationship or it passes through.
 */
(function (root) {
  'use strict';
  if (!root || root.KfcNativeDeliveryCaptured) return;
  var req = null, facade = null, moduleId = -1, ownerModule = -1;
  var entryId = -1, moduleCount = 0, seed = null;
  var originalExperience = null, originalView = null, control = null;
  var state = 0, reason = 0, requests = 0, armed = false;
  var storeClient = null, observedCurrent = null, observedResolved = null;
  var notifiedCurrent = null;
  var actionAttempt = 0, actionStage = 0, actionReason = 0;
  var actionReady = 0, optionalAttachAttempts = 0;
  var optionalAttachReady = 0, cacheNotifyAttempts = 0;
  var cacheNotifyReady = 0, actionRetry = null, actionRetries = 0;

  function noteHandoff() {
    try {
      var reporter = root.__kfcStoreRuntimeFamilyStatusV1;
      if (reporter && typeof reporter.nativeHandoff === 'function')
        reporter.nativeHandoff();
    } catch (_) {}
  }

  function failAction(stage, code) {
    actionStage = stage;
    actionReason = code;
    noteHandoff();
    return false;
  }

  function clearActionRetry() {
    if (actionRetry !== null) {
      try { root.clearTimeout(actionRetry); } catch (_) {}
      actionRetry = null;
    }
  }

  function own(value, name) {
    if (!value || (typeof value !== 'object' &&
        typeof value !== 'function')) return undefined;
    try {
      var d = Object.getOwnPropertyDescriptor(value, name);
      return d && Object.prototype.hasOwnProperty.call(d, 'value') ?
        d.value : undefined;
    } catch (_) { return undefined; }
  }
  function restore() {
    try {
      if (facade && originalExperience &&
          own(facade, 'fetchExperience') === experienceWrapper)
        Object.defineProperty(facade, 'fetchExperience', originalExperience);
      if (facade && originalView && own(facade, 'fetchView') === viewWrapper)
        Object.defineProperty(facade, 'fetchView', originalView);
    } catch (_) { reason = 12; }
  }
  function reject(code) {
    reason = code; state = 4; armed = true;
    restore();
  }
  function switchRuntimeActionsToNative() {
    // The runtime-family prelude installs both candidate modules before the
    // Store has executed enough code to identify its family. Once this exact
    // native facade has passed the live relationship check, retire only the
    // legacy action observers and restore the native Install observer alias.
    // A legacy BGS or ambiguous bundle never reaches this function.
    if (actionAttempt < 65535) ++actionAttempt;
    if (root.__kfcStoreRuntimeFamilyActionCandidateV1 !== true ||
        root.__kfcNativeDynamicCandidateV1 !== true ||
        !root.KfcTen20NativeInstall ||
        typeof root.KfcTen20NativeInstall.status !== 'function')
      return failAction(1, 1);
    try {
      var search = root.KfcLegacyRuntimeSearch;
      var account = root.KfcLegacyRuntimeAccount;
      var install = root.KfcLegacyRuntimeInstall;
      if (!search || typeof search.prepareNative !== 'function' ||
          typeof search.switchToNative !== 'function' ||
          !account || typeof account.prepareNative !== 'function' ||
          typeof account.switchToNative !== 'function' ||
          !install || typeof install.uninstall !== 'function')
        return failAction(2, 2);
      // Prepare Account first. If it refuses, Search retains its existing
      // mailbox and legacy observer with no partially armed native adapter.
      if (!account.prepareNative()) return failAction(3, 3);
      if (!search.prepareNative()) return failAction(4, 4);
      if (!account.switchToNative()) return failAction(5, 5);
      if (!search.switchToNative()) return failAction(6, 6);
      install.uninstall();
      root.__kfcTen20NativeInstallCandidateV1 = true;
      root.__kfcStoreInstallPressObserverV1 = root.KfcTen20NativeInstall;
      if (root.__kfcStoreInstallPressObserverV1 !==
          root.KfcTen20NativeInstall) return failAction(7, 7);
      actionStage = 8; actionReason = 0; actionReady = 1;
      noteHandoff();
      return true;
    } catch (_) { return failAction(9, 8); }
  }

  function inspectCache(current) {
    if (!control || !storeClient || !seed || !seed.experience ||
        !Array.isArray(seed.experience.views) || !current ||
        !current.cache || typeof current.cache.has !== 'function' ||
        notifiedCurrent === current) return notifiedCurrent === current;
    if (root.__kfcStoreRuntimeFamilyActionCandidateV1 === true &&
        root.__kfcStoreRuntimeFamilyVisualOnlyV1 === true &&
        !actionReady) return false;
    try {
      if (!req || req.s !== entryId || req.m.length !== moduleCount ||
          own(own(req.c, String(moduleId)), 'exports') !== facade ||
          own(facade, 'fetchExperience') !== experienceWrapper ||
          own(facade, 'fetchView') !== viewWrapper)
        return false;
      var owner = own(own(req.c, String(ownerModule)), 'exports');
      if (own(owner, 'client') !== storeClient) return false;
      for (var i = 0; i < seed.experience.views.length; ++i)
        if (!current.cache.has(seed.experience.views[i].id)) return false;
      if (cacheNotifyAttempts < 65535) ++cacheNotifyAttempts;
      if (typeof root.KfcTen20NativeSeed.notifyNativeCache === 'function' &&
          root.KfcTen20NativeSeed.notifyNativeCache(current)) {
        notifiedCurrent = current;
        cacheNotifyReady = 1;
      }
      noteHandoff();
      return cacheNotifyReady === 1;
    } catch (_) { return false; }
  }

  function cacheReady() {
    try {
      var current = storeClient && storeClient.currentExperience;
      if (!current) return false;
      if (typeof current.then === 'function') {
        if (observedCurrent !== current) {
          observedCurrent = current;
          observedResolved = null;
          current.then(function (value) {
            try {
              var live = storeClient && storeClient.currentExperience;
              if (live === current || live === value) {
                observedResolved = value;
                inspectCache(value);
              }
            } catch (_) {}
          },
            function () {});
        }
        return observedResolved ? inspectCache(observedResolved) : false;
      }
      return inspectCache(current);
    } catch (_) { return false; }
  }

  function observeResult(result) {
    try {
      if (result && typeof result.then === 'function')
        result.then(function () { cacheReady(); }, function () {});
      else cacheReady();
    } catch (_) {}
  }

  function attachOptional() {
    var api = root.KfcTen20NativeSeed;
    if (!api || typeof api.attachSearch !== 'function' || !req ||
        !storeClient || !control) return;
    if (optionalAttachAttempts < 65535) ++optionalAttachAttempts;
    try {
      // This return value proves the initial attach call was accepted; the
      // full bridge can attach lazy Search/Cart roles after cache notification.
      optionalAttachReady = api.attachSearch(req, storeClient) ? 1 : 0;
    } catch (_) { optionalAttachReady = 0; }
    noteHandoff();
    cacheReady();
  }

  function scheduleActionRetry() {
    if (actionRetry !== null || actionReady || state !== 3 ||
        actionRetries >= 4 ||
        (actionStage !== 3 && actionStage !== 4) ||
        typeof root.setTimeout !== 'function') return;
    var delays = [0, 50, 200, 750];
    try {
      actionRetry = root.setTimeout(function () {
        actionRetry = null;
        if (state !== 3 || !control || actionReady) return;
        ++actionRetries;
        if (switchRuntimeActionsToNative()) attachOptional();
        else scheduleActionRetry();
      }, delays[actionRetries]);
    } catch (_) { actionRetry = null; }
  }
  function firstRequest() {
    if (armed) return;
    armed = true;
    var selector = root.KfcStoreRuntimeFamilySelector;
    var classifier = root.KfcNativeCapabilityClassifier;
    var api = root.KfcTen20NativeSeed;
    if (!selector || !classifier || !api || !req || !facade || !seed) {
      reject(5); return;
    }
    var family, bindings;
    try {
      family = selector.inspect(req);
      bindings = classifier.inspect(req);
    } catch (_) { reject(6); return; }
    if (!family || family.state !== 2 || !bindings ||
        bindings.state !== 2 || bindings.ownerCount !== 1 ||
        bindings.facadeCount !== 1 || bindings.facadeModule !== moduleId ||
        family.entryId !== bindings.entryId ||
        family.moduleCount !== bindings.moduleCount ||
        !(bindings.flags & 32)) { reject(7); return; }
    var owner = own(own(req.c, String(bindings.ownerModule)), 'exports');
    var client = own(owner, 'client');
    var valid = false;
    try { valid = api.validSeed(seed) === true; } catch (_) {}
    if (!client || typeof client !== 'object' || !valid) {
      reject(8); return;
    }
    try {
      control = api.armDelivery(req, client, seed, {
        Promise: root.Promise
      }, bindings);
    } catch (_) { reject(9); return; }
    if (!control) { reject(9); return; }
    state = 3;
    storeClient = client;
    ownerModule = bindings.ownerModule;
    entryId = bindings.entryId;
    moduleCount = bindings.moduleCount;
    if (root.__kfcStoreRuntimeFamilyVisualOnlyV1 !== true ||
        switchRuntimeActionsToNative()) attachOptional();
    else scheduleActionRetry();
    cacheReady();
  }
  function experienceWrapper() {
    ++requests;
    firstRequest();
    var forwarded = arguments;
    // The native facade otherwise attempts an online age lookup before
    // using the validated local profile on an account without Store cache.
    try {
      if (control && (arguments.length === 0 || arguments[0] == null ||
          (typeof arguments[0] === 'object' &&
          !Array.isArray(arguments[0])))) {
        var options = arguments[0];
        if (!options || options.age === undefined) {
          var copy = {};
          if (options) {
            var keys = Object.keys(options);
            for (var i = 0; i < keys.length; ++i)
              copy[keys[i]] = options[keys[i]];
          }
          copy.age = 18;
          forwarded = Array.prototype.slice.call(arguments);
          forwarded[0] = copy;
        }
      }
    } catch (_) { forwarded = arguments; }
    var result = Reflect.apply(originalExperience.value, this, forwarded);
    observeResult(result);
    return result;
  }
  function viewWrapper() {
    ++requests;
    firstRequest();
    var result = Reflect.apply(originalView.value, this, arguments);
    observeResult(result);
    return result;
  }
  function armCaptured(activeRequire, options) {
    if (state !== 0 || !options || options.activeBundle !== true ||
        typeof activeRequire !== 'function' ||
        !Array.isArray(activeRequire.m) ||
        !activeRequire.c || typeof activeRequire.c !== 'object' ||
        !Number.isInteger(options.facadeModule) ||
        options.facadeModule < 0 ||
        options.facadeModule >= activeRequire.m.length ||
        !root.KfcTen20NativeSeed ||
        !root.KfcNativeCapabilityClassifier ||
        !root.KfcStoreRuntimeFamilySelector ||
        typeof root.__kfcStoreVisualJsonV1 !== 'string') return false;
    var id = options.facadeModule;
    var module = own(activeRequire.c, String(id));
    var candidate = own(module, 'exports');
    var classifier = root.KfcNativeCapabilityClassifier;
    var report;
    try { report = classifier.inspect(activeRequire); }
    catch (_) { return false; }
    if (!module || own(module, 'i') !== id || !candidate ||
        !report || (report.state !== 1 && report.state !== 2) ||
        report.facadeCount !== 1 || report.facadeModule !== id ||
        (options.entryId !== undefined &&
          report.entryId !== options.entryId) ||
        (options.moduleCount !== undefined &&
          report.moduleCount !== options.moduleCount)) return false;
    var exp = Object.getOwnPropertyDescriptor(candidate, 'fetchExperience');
    var view = Object.getOwnPropertyDescriptor(candidate, 'fetchView');
    if (!exp || !view || !exp.configurable || !exp.writable ||
        !view.configurable || !view.writable ||
        typeof exp.value !== 'function' ||
        typeof view.value !== 'function') return false;
    var made;
    try {
      made = root.KfcTen20NativeSeed.makeSeed(
        JSON.parse(root.__kfcStoreVisualJsonV1));
      if (!root.KfcTen20NativeSeed.validSeed(made)) return false;
    } catch (_) { return false; }
    req = activeRequire; facade = candidate; moduleId = id;
    seed = made; originalExperience = exp; originalView = view;
    try {
      Object.defineProperty(facade, 'fetchExperience', {
        value: experienceWrapper, writable: true,
        configurable: true, enumerable: exp.enumerable
      });
      Object.defineProperty(facade, 'fetchView', {
        value: viewWrapper, writable: true,
        configurable: true, enumerable: view.enumerable
      });
      if (own(facade, 'fetchExperience') !== experienceWrapper ||
          own(facade, 'fetchView') !== viewWrapper) throw Error();
    } catch (_) {
      restore();
      req = facade = seed = originalExperience = originalView = null;
      moduleId = -1;
      return false;
    }
    state = 2;
    return true;
  }
  function uninstall() {
    clearActionRetry();
    restore();
    if (control && typeof control.stop === 'function')
      try { control.stop(); } catch (_) {}
    control = null; req = facade = seed = null;
    ownerModule = entryId = -1; moduleCount = 0;
    storeClient = observedCurrent = observedResolved = notifiedCurrent = null;
    state = 5;
  }
  function status() {
    var optional = root.__kfcTen20NativeActionStatusV1;
    var optionalReady = optional && optional.optionalReady === true ? 1 : 0;
    return {state: state, reason: reason, moduleId: moduleId,
      requests: requests, deliveryArmed: !!control,
      actionAttempt: actionAttempt, actionStage: actionStage,
      actionReason: actionReason, actionReady: actionReady,
      optionalAttachAttempts: optionalAttachAttempts,
      optionalAttachReady: optionalReady,
      cacheNotifyAttempts: cacheNotifyAttempts,
      cacheNotifyReady: cacheNotifyReady};
  }
  Object.defineProperty(root, 'KfcNativeDeliveryCaptured', {
    value: Object.freeze({armCaptured: armCaptured,
      uninstall: uninstall, status: status}),
    configurable: false, writable: false
  });
})(typeof globalThis === 'object' ? globalThis : this);
