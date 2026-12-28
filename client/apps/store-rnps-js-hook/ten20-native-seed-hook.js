/* Private native delivery hook. Discover the Store loader and naturally
 * loaded facade before the first profile request. The classifier validates
 * the live native owner/client/delivery relationship before any replacement.
 * Retain native Profile/Experience factories, cache, and navigation.
 */
(function (root) {
  'use strict';
  if (!root || root.__kfcTen20NativeSeedHookV1) return;
  var api = root.KfcTen20NativeSeed;
  var classifier = root.KfcNativeCapabilityClassifier;
  // A native host may still publish a legacy hint. It is deliberately not
  // consulted: a module number is not evidence that its export is compatible.
  try { delete root.__kfcNativeKnownFamilyV1; } catch (_) {}
  var values = new Array(21);
  for (var i = 0; i < values.length; ++i) values[i] = 0;
  var logOwner = root.console;
  var originalLog = logOwner && logOwner.log;
  // Store startup may replace console.log after this prelude. Give the
  // bounded companion shims the same captured diagnostic route as the seed.
  // Only fixed numeric markers can cross into the native status parser.
  var diagnosticLine = /^(?:kfct20c\|(?:[0-9]{1,2}\|){11}[0-9]{1,2}|kfct20d\|(?:[0-9]{1,2}\|){3}[0-9]{1,2}|kfct20e\|(?:[0-9]{1,2}\|){5}[0-9]{1,2}|kfct20f\|(?:[0-9]{1,2}\|){5}[0-9]{1,2}|kfct20g\|(?:[0-9]{1,2}\|){5}[0-9]{1,2}|kfct20s\|1\|(?:[0-9]{1,2}\|){6}[0-9]{1,2}|kfct20a\|1\|(?:[0-9]{1,2}\|){6}[0-9]{1,2}|kfct20[pix]\|1\|(?:[0-9]{1,2}\|){6}[0-9]{1,2}|kfct20w\|1\|(?:[0-9]{1,2}\|){4}[0-4]|kfct20t\|1\|(?:[0-9]{1,2}\|){10}[0-9]{1,2}|kfcsrch2\|(?:[0-9]{1,2}\|){8}[0-9]{1,2}|kfcdyn1\|[01](?:\|[01]){7}|kfcdyn2\|(?:[0-9]{1,2}\|){2}[0-9]{1,2}|kfcdyn4\|[0-4]\|[0-6]\|(?:[0-9]{1,2}\|){5}(?:[0-9]{1,4}|9999)|kfcdyn5\|(?:(?:0|[1-9][0-9]{0,2}|[1-3][0-9]{3}|40(?:[0-8][0-9]|9[0-6]))\|){5}[01]|kfcdyn3\|1\|(?:[0-9]{1,2}\|){2}[0-9]{1,2}\|(?:[0-9]{1,4}|99999)\|[0-9]{1,2}\|(?:[0-9]{1,4}|99999))$/;
  root.__kfcTen20NativeDiagnosticLogV1 = function (line) {
    if (typeof line !== 'string' || line.length > 70 ||
        !diagnosticLine.test(line) || typeof originalLog !== 'function')
      return false;
    try {
      Reflect.apply(originalLog, logOwner, [line]);
      return true;
    } catch (_) { return false; }
  };
  var emitting = false;
  var originalCall = null;
  var guardedCall = null;
  var req = null;
  var entryTimer = null;
  var seed = null;
  var owner = null;
  var facadeWrapped = false;
  var facadeModule = -1;
  var client = null;
  var deliveryControl = null;
  var observedCurrent = null;
  var armAttempted = false;
  var capabilityRequires = [];
  var capabilityTimer = null;
  var capabilityRounds = 0;
  var capabilityBest = null;
  var capabilityLastLine = null;
  var capabilityRelationLastLine = null;
  var discoveryLastLine = null;

  function capabilityRank(report) {
    return report.state === 2 ? 5 : report.state === 3 ? 4 :
      report.state === 4 ? 3 : report.state === 1 ? 2 :
      report.state === 5 ? 1 : 0;
  }
  function reportCapability() {
    if (!classifier || typeof classifier.inspect !== 'function' ||
        typeof classifier.line !== 'function') return;
    for (var i = 0; i < capabilityRequires.length; ++i) {
      var report = classifier.inspect(capabilityRequires[i]);
      if (!capabilityBest ||
          capabilityRank(report) > capabilityRank(capabilityBest) ||
          (capabilityRank(report) === capabilityRank(capabilityBest) &&
           i === capabilityRequires.length - 1)) capabilityBest = report;
    }
    var line = capabilityBest && classifier.line(capabilityBest);
    if (line && line !== capabilityLastLine) {
      capabilityLastLine = line;
      try {
        if (typeof originalLog === 'function')
          Reflect.apply(originalLog, logOwner, [line]);
      } catch (_) {}
    }
    if (capabilityBest && typeof classifier.relationLine === 'function') {
      var relation = classifier.relationLine(capabilityBest);
      if (relation && relation !== capabilityRelationLastLine) {
        capabilityRelationLastLine = relation;
        try {
          if (typeof originalLog === 'function')
            Reflect.apply(originalLog, logOwner, [relation]);
        } catch (_) {}
      }
    }
    if (typeof classifier.inspectDiscovery === 'function' &&
        typeof classifier.discoveryLine === 'function') {
      for (var d = 0; d < capabilityRequires.length; ++d) {
        try {
          var discovery = classifier.discoveryLine(
            classifier.inspectDiscovery(capabilityRequires[d]));
          if (discovery && discovery !== discoveryLastLine) {
            discoveryLastLine = discovery;
            if (typeof originalLog === 'function')
              Reflect.apply(originalLog, logOwner, [discovery]);
          }
        } catch (_) {}
      }
    }
  }
  function scheduleCapability() {
    if (capabilityTimer !== null || capabilityRounds >= 12 ||
        !capabilityRequires.length) return;
    capabilityTimer = root.setTimeout(function () {
      capabilityTimer = null;
      ++capabilityRounds;
      reportCapability();
      if (capabilityRounds < 12) scheduleCapability();
    }, capabilityRounds === 0 ? 0 : 250);
  }
  function recordLoader(factory, receiver, args) {
    if (args.length !== 3 || capabilityRequires.length >= 3) return false;
    var mod = args[0], exports = args[1], candidate = args[2];
    if (!mod || typeof mod !== 'object' ||
        !Number.isInteger(mod.i) || mod.i < 0 || mod.i >= 4096 ||
        mod.exports !== exports || receiver !== exports ||
        typeof candidate !== 'function' || candidate.s !== mod.i ||
        !Array.isArray(candidate.m) || candidate.m.length < 1 ||
        candidate.m.length > 4096 || candidate.m[mod.i] !== factory ||
        !candidate.c || candidate.c[mod.i] !== mod) return false;
    for (var i = 0; i < capabilityRequires.length; ++i)
      if (capabilityRequires[i] === candidate) return false;
    capabilityRequires.push(candidate);
    return true;
  }

  function emit() {
    if (emitting) return;
    emitting = true;
    try {
      if (typeof originalLog === 'function')
        Reflect.apply(originalLog, logOwner,
          ['kfct20n|' + values.join('|')]);
    } catch (_) {}
    emitting = false;
  }
  function bump(slot) {
    if (values[slot] < 99) values[slot] += 1;
    emit();
  }
  function failure(stage) {
    values[0] = 4;
    values[6] = stage <= 99 && stage >= 1 ? stage : 99;
    bump(19);
  }
  function restoreCall() {
    try {
      if (guardedCall && Function.prototype.call === guardedCall)
        Function.prototype.call = originalCall;
    } catch (_) {}
    guardedCall = null;
    originalCall = null;
    if (entryTimer !== null) root.clearTimeout(entryTimer);
    entryTimer = null;
  }
  function scheduleCallTimeout() {
    if (entryTimer !== null) root.clearTimeout(entryTimer);
    entryTimer = root.setTimeout(function () {
      if (values[0] === 1 || (values[0] === 2 && !facadeWrapped))
        values[0] = 5;
      restoreCall();
      emit();
    }, 3000);
  }
  function observePromise(promise, ok, bad) {
    try {
      if (!promise || typeof promise.then !== 'function') {
        bad();
        return;
      }
      // A sidecar observer leaves the native return value and timing intact.
      promise.then(function (value) { ok(value); }, function () { bad(); });
    } catch (_) { bad(); }
  }
  function cacheReady() {
    try {
      var current = client && client.currentExperience;
      if (!current) return false;
      if (typeof current.then === 'function') {
        if (observedCurrent !== current) {
          observedCurrent = current;
          observePromise(current, inspectCache, function () { bump(19); });
        }
        return false;
      }
      return inspectCache(current);
    } catch (_) { bump(19); return false; }
  }
  function inspectCache(current) {
    try {
      if (!current || !current.cache || typeof current.cache.has !== 'function' ||
          !seed || !seed.experience || !Array.isArray(seed.experience.views))
        return false;
      for (var i = 0; i < seed.experience.views.length; ++i)
        if (!current.cache.has(seed.experience.views[i].id)) return false;
      values[12] = 1;
      if (typeof api.notifyNativeCache === 'function')
        try { api.notifyNativeCache(current); } catch (_) {}
      emit();
      return true;
    } catch (_) { bump(19); return false; }
  }
  function armAtFetch() {
    if (deliveryControl || armAttempted) return;
    armAttempted = true;
    reportCapability();
    var bindings = null;
    try {
      if (classifier && typeof classifier.inspect === 'function') {
        var observed = classifier.inspect(req);
        if (observed && observed.state === 2 &&
            observed.ownerCount === 1 && observed.facadeCount === 1 &&
            observed.facadeModule === facadeModule &&
            (observed.flags & 32) && req.c[observed.ownerModule]) {
          bindings = observed;
          owner = req.c[observed.ownerModule].exports;
          bump(3);
        }
      }
    } catch (_) {}
    if (!bindings) { failure(23); return; }
    var clientProperty = owner &&
      Object.getOwnPropertyDescriptor(owner, 'client');
    var made = clientProperty && clientProperty.value;
    if (!made || typeof made !== 'object') { failure(23); return; }
    values[4] = 1;
    emit();
    var control = api.armDelivery(req, made, seed, {
      Promise: root.Promise,
      onFailure: function (stage) { failure(stage); },
      onStatus: function (status) {
        values[7] = Math.min(99, status.profile);
        values[8] = Math.min(99, status.experience);
        values[9] = Math.min(99, status.delegated);
        emit();
      }
    }, bindings);
    if (control) {
      client = made;
      deliveryControl = control;
      if (typeof api.attachSearch === 'function')
        try { api.attachSearch(req, made); } catch (_) {}
      values[5] = 1;
      values[0] = 3;
      emit();
    }
  }
  function wrapMethod(target, name, slot, okSlot, badSlot) {
    if (!target) return false;
    var desc;
    try { desc = Object.getOwnPropertyDescriptor(target, name); }
    catch (_) { return false; }
    if (!desc || !desc.configurable || !desc.writable ||
        typeof desc.value !== 'function') return false;
    var prior = desc.value;
    var wrapper = function () {
      bump(slot);
      var forwarded = arguments;
      if (slot === 13) {
        armAtFetch();
        // The native facade fetches online user info before the native client
        // when age is absent. Supply the same fixed diagnostic age as the
        // synthetic profile only after the verified delivery hook is armed.
        try {
          var options = arguments.length ? arguments[0] : undefined;
          if (deliveryControl &&
              (options === undefined || options === null ||
              (typeof options === 'object' && !Array.isArray(options)))) {
            var age = options && options.age;
            if (age === undefined) {
              var copy = {};
              if (options) {
                var keys = Object.keys(options);
                for (var i = 0; i < keys.length; ++i)
                  copy[keys[i]] = options[keys[i]];
              }
              copy.age = 18;
              forwarded = Array.prototype.slice.call(arguments);
              forwarded[0] = copy;
              values[20] = 1;
              emit();
            }
          }
        } catch (_) { bump(19); forwarded = arguments; }
      }
      var result;
      try { result = Reflect.apply(prior, this, forwarded); }
      catch (error) {
        if (badSlot !== null) bump(badSlot);
        throw error;
      }
      if (okSlot !== null && badSlot !== null)
        observePromise(result, function (value) {
          if (slot === 13) {
            cacheReady();
            if (!value || !Array.isArray(value.menuItems) ||
                !seed || !seed.experience || !seed.experience.navTree ||
                !Array.isArray(seed.experience.navTree.items) ||
                value.menuItems.length !==
                  seed.experience.navTree.items.length) {
              bump(badSlot); return;
            }
          } else if (slot === 16) {
            cacheReady();
            if (!value || typeof value.id !== 'string') {
              bump(badSlot); return;
            }
          }
          bump(okSlot);
        }, function () { bump(badSlot); });
      return result;
    };
    try {
      Object.defineProperty(target, name, {
        value: wrapper, writable: true,
        configurable: true, enumerable: desc.enumerable
      });
      return target[name] === wrapper;
    } catch (_) { return false; }
  }
  function capture(candidate) {
    req = candidate;
    values[0] = 2;
    values[2] = 1;
    emit();
    // The facade can be loaded lazily after entry. Keep observation bounded
    // but give this loader its own post-entry window on a cold profile.
    scheduleCallTimeout();
  }
  function loaderCall(factory, receiver, args) {
    if (args.length !== 3) return null;
    var mod = args[0], exports = args[1], candidate = args[2];
    if (!mod || typeof mod !== 'object' ||
        !Number.isInteger(mod.i) || mod.i < 0 || mod.i >= 4096 ||
        mod.exports !== exports || receiver !== exports ||
        typeof candidate !== 'function' ||
        !Number.isInteger(candidate.s) || candidate.s < 0 ||
        candidate.s >= 4096 || !Array.isArray(candidate.m) ||
        candidate.m.length < 1 || candidate.m.length > 4096 ||
        candidate.m[mod.i] !== factory || !candidate.c ||
        candidate.c[mod.i] !== mod) return null;
    return { req: candidate, module: mod, exports: exports };
  }
  function observeFacade(module) {
    if (facadeWrapped || !req || !classifier ||
        typeof classifier.inspect !== 'function' || !module ||
        module.i === req.s || req.c[module.i] !== module) return;
    var exports = module.exports;
    var fetch = Object.getOwnPropertyDescriptor(exports, 'fetchExperience');
    var view = Object.getOwnPropertyDescriptor(exports, 'fetchView');
    if (!fetch || !view || !fetch.configurable || !fetch.writable ||
        !view.configurable || !view.writable ||
        typeof fetch.value !== 'function' ||
        typeof view.value !== 'function') return;
    var observed = classifier.inspect(req);
    if (observed.state !== 1 && observed.state !== 2) return;
    if (observed.facadeCount !== 1 ||
        observed.facadeModule !== module.i) return;
    if (!wrapMethod(exports, 'fetchExperience', 13, 14, 15)) {
      failure(27); return;
    }
    if (!wrapMethod(exports, 'fetchView', 16, 17, 18)) {
      try { Object.defineProperty(exports, 'fetchExperience', fetch); }
      catch (_) {}
      failure(27); return;
    }
    facadeWrapped = true;
    facadeModule = module.i;
    restoreCall();
  }
  function scanCachedFacades() {
    if (!req || facadeWrapped) return;
    var keys = Object.keys(req.c);
    if (keys.length > 4096) return;
    for (var i = 0; i < keys.length && !facadeWrapped; ++i) {
      var index = Number(keys[i]);
      if (!Number.isInteger(index) || index < 0 ||
          index >= req.m.length || String(index) !== keys[i]) continue;
      var module = req.c[index];
      try { observeFacade(module); } catch (_) { failure(28); }
    }
  }

  var setupFailureStage = 36;
  try {
    if (!api || typeof api.makeSeed !== 'function' ||
        typeof api.armDelivery !== 'function' ||
        typeof root.__kfcStoreVisualJsonV1 !== 'string' ||
        !root.Promise || typeof root.Promise.resolve !== 'function' ||
        !root.Reflect || typeof root.Reflect.apply !== 'function' ||
        typeof root.setTimeout !== 'function') {
      failure(33); return;
    }
    var storeSafe = JSON.parse(root.__kfcStoreVisualJsonV1);
    setupFailureStage = 37;
    seed = api.makeSeed(storeSafe);
    delete root.__kfcStoreVisualJsonV1;
    setupFailureStage = 38;
    if (!api.validSeed(seed)) { failure(34); return; }
    setupFailureStage = 39;
    originalCall = Function.prototype.call;
    guardedCall = function (receiver) {
      var prior = originalCall;
      var recorded = false;
      var observed = null;
      if ((values[0] === 1 || values[0] === 2) &&
          arguments.length === 4) {
        var args = [arguments[1], arguments[2], arguments[3]];
        try {
          observed = loaderCall(this, receiver, args);
          if (values[0] === 1 && observed &&
              observed.module.i === observed.req.s) {
            recorded = recordLoader(this, receiver, args);
            bump(1);
            capture(observed.req);
          }
        } catch (_) { failure(35); }
      }
      var completed = false;
      var result;
      try {
        result = Reflect.apply(prior, this, arguments);
        completed = true;
        return result;
      } finally {
        if (completed && observed && observed.req === req &&
            !facadeWrapped) {
          try { observeFacade(observed.module); }
          catch (_) { failure(28); }
          if (observed.module.i === req.s) scanCachedFacades();
        }
        if (recorded) scheduleCapability();
      }
    };
    Function.prototype.call = guardedCall;
    if (Function.prototype.call !== guardedCall) throw new Error('call');
    values[0] = 1;
    scheduleCallTimeout();
    root.__kfcTen20NativeSeedHookV1 = {
      snapshot: function () { return values.slice(); }
    };
    emit();
  } catch (_) {
    // 36 malformed Store-safe JSON; 37 model construction; 38 model
    // validation; 39 entry-hook setup. Only the numeric stage is emitted.
    failure(setupFailureStage);
    restoreCall();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
