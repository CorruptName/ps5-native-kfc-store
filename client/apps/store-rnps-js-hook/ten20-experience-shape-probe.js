/* Count-only diagnostic for the captured 10.20 Store experience route.
 * It does not change a Store return value, request, account value, or scene.
 */
(function (root) {
  'use strict';
  if (!root || root.__kfcTen20ExperienceShapeV1) return;

  var names = [
    'phase', 'loader', 'originalLogValid', 'secondEntrySeen', 'cachedTargets',
    'clientFactory', 'clientProfileWrapped', 'clientProfileCalls',
    'clientProfileResolved', 'clientProfileRejected',
    'clientExperienceWrapped', 'clientExperienceCalls',
    'clientExperienceResolved', 'clientExperienceRejected',
    'clientRawTruthy', 'clientRawId', 'clientRawNavTree',
    'clientRawViews', 'clientRawTabs',
    'deliveryFactory', 'deliveryProfileWrapped', 'deliveryProfileCalls',
    'deliveryProfileResolved', 'deliveryProfileRejected',
    'deliveryExperienceWrapped', 'deliveryExperienceCalls',
    'deliveryExperienceResolved', 'deliveryExperienceRejected',
    'deliveryRawTruthy', 'deliveryRawNavTree', 'deliveryRawViews',
    'deliveryRawTabs',
    'experienceFactory', 'fetchWrapped', 'fetchCalls', 'fetchResolved',
    'fetchRejected', 'fetchResultTruthy', 'fetchResultObject',
    'fetchMenuItemsArray', 'fetchMenuItemsCount', 'fetchPrefetchedTrue',
    'transformWrapped', 'transformCalls', 'transformResolved',
    'transformRejected', 'transformResultTruthy',
    'transformMenuItemsArray', 'transformMenuItemsCount',
    'storeComponentFactory', 'storeComponentWrapped',
    'storeComponentCalls', 'storeConnectedYes', 'storeSignedInYes',
    'observationErrors'
  ];
  var values = new Array(names.length);
  for (var i = 0; i < values.length; ++i) values[i] = 0;
  var targets = [854, 367, 1268, 1263];
  var moduleTable = null;
  var originalFactories = {};
  var methodRestores = [];
  var originalCall = null;
  var guardedCall = null;
  var armTimer = null;
  var cleanupTimer = null;
  var emitting = false;
  // Entry #601 later makes global.console.log a no-op. Retain the pre-entry
  // bridge only for this diagnostic's fixed-width numeric marker.
  var logOwner = root.console;
  var originalLog = logOwner && logOwner.log;
  values[2] = typeof originalLog === 'function' ? 1 : 0;

  function emit() {
    if (emitting) return;
    emitting = true;
    try {
      if (typeof originalLog === 'function')
        Reflect.apply(originalLog, logOwner, ['kfct20x|' + values.join('|')]);
    } catch (_) {}
    emitting = false;
  }

  function bump(index) {
    if (values[index] < 99) values[index] += 1;
    emit();
  }

  function data(object, key) {
    if (!object || (typeof object !== 'object' &&
                    typeof object !== 'function')) return undefined;
    try {
      var descriptor = Object.getOwnPropertyDescriptor(object, key);
      return descriptor && Object.prototype.hasOwnProperty.call(descriptor,
        'value') ? descriptor.value : undefined;
    } catch (_) { bump(54); return undefined; }
  }

  function rawShape(value, truthy, id, tree, views, tabs) {
    if (!value || typeof value !== 'object') return;
    values[truthy] = 1;
    if (id >= 0) {
      var identifier = data(value, 'id');
      values[id] = typeof identifier === 'string' && identifier.length ? 1 : 0;
    }
    var navTree = data(value, 'navTree');
    values[tree] = navTree && typeof navTree === 'object' ? 1 : 0;
    var viewList = data(value, 'views');
    if (Array.isArray(viewList))
      values[views] = Math.max(values[views], Math.min(99, viewList.length));
    var items = data(navTree, 'items');
    if (Array.isArray(items))
      values[tabs] = Math.max(values[tabs], Math.min(99, items.length));
    emit();
  }

  function menuShape(value, truthy, object, array, count, prefetched) {
    if (!value) return;
    values[truthy] = 1;
    if (typeof value !== 'object') { emit(); return; }
    if (object >= 0) values[object] = 1;
    var items = data(value, 'menuItems');
    if (Array.isArray(items)) {
      values[array] = 1;
      values[count] = Math.max(values[count], Math.min(99, items.length));
    }
    if (prefetched >= 0 && data(value, 'isPreFetchedExperience') === true)
      values[prefetched] = 1;
    emit();
  }

  function recordStoreState(props) {
    if (!props || typeof props !== 'object') return;
    if (data(props, 'connected') === 'yes') bump(52);
    if (data(props, 'signedIn') === 'yes') bump(53);
  }

  function observe(owner, key, wrapped, calls, resolved, rejected, inspect) {
    if (!owner) return;
    var descriptor;
    try { descriptor = Object.getOwnPropertyDescriptor(owner, key); }
    catch (_) { bump(54); return; }
    if (!descriptor || !descriptor.configurable ||
        typeof descriptor.value !== 'function') return;
    var prior = descriptor.value;
    var wrapper = function () {
      bump(calls);
      if (calls === 51) recordStoreState(arguments[0]);
      var result;
      try { result = Reflect.apply(prior, this, arguments); }
      catch (error) { if (rejected >= 0) bump(rejected); throw error; }
      // Store component returns a React element. Do not inspect its then
      // property; only the async client/fetch methods need settlement counts.
      var then;
      if (resolved >= 0 || rejected >= 0) {
        try { then = result && result.then; }
        catch (_) { bump(54); }
      }
      if (typeof then === 'function') {
        try {
          Reflect.apply(then, result, [function (value) {
            try { if (inspect) inspect(value); }
            catch (_) { bump(54); }
            if (resolved >= 0) bump(resolved);
          }, function () {
            if (rejected >= 0) bump(rejected);
          }]);
        } catch (_) { bump(54); }
      } else {
        try { if (inspect) inspect(result); }
        catch (_) { bump(54); }
        if (resolved >= 0) bump(resolved);
      }
      return result;
    };
    try { wrapper.prototype = prior.prototype; }
    catch (_) { bump(54); return; }
    try {
      Object.defineProperty(owner, key, {
        configurable: descriptor.configurable,
        enumerable: descriptor.enumerable,
        writable: descriptor.writable,
        value: wrapper
      });
      if (owner[key] !== wrapper) return;
      values[wrapped] = 1;
      methodRestores.push(function () {
        try {
          if (owner[key] === wrapper)
            Object.defineProperty(owner, key, descriptor);
        } catch (_) {}
      });
      emit();
    } catch (_) { bump(54); }
  }

  function decorate(index, exports) {
    if (!exports) return;
    if (index === 854) {
      bump(5);
      var client = data(exports, 'default');
      var clientPrototype = client && client.prototype;
      observe(clientPrototype, 'getProfile', 6, 7, 8, 9, null);
      observe(clientPrototype, 'getExperience', 10, 11, 12, 13,
        function (value) { rawShape(value, 14, 15, 16, 17, 18); });
    } else if (index === 367) {
      bump(19);
      var delivery = data(exports, 'default');
      var deliveryPrototype = delivery && delivery.prototype;
      observe(deliveryPrototype, 'getProfile', 20, 21, 22, 23, null);
      observe(deliveryPrototype, 'getExperience', 24, 25, 26, 27,
        function (value) { rawShape(value, 28, -1, 29, 30, 31); });
    } else if (index === 1268) {
      bump(32);
      observe(exports, 'fetchExperience', 33, 34, 35, 36,
        function (value) { menuShape(value, 37, 38, 39, 40, 41); });
      // The bundle's internal fetch path may call a captured transform
      // closure, bypassing this export. A zero here is therefore inconclusive.
      observe(exports, 'transformExperience', 42, 43, 44, 45,
        function (value) { menuShape(value, 46, -1, 47, 48, -1); });
    } else if (index === 1263) {
      bump(49);
      var memo = data(exports, 'default');
      if (memo && typeof memo === 'object')
        observe(memo, 'type', 50, 51, -1, -1, null);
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
    var held = originalFactories[index];
    if (!moduleTable || !held) return;
    try {
      if (moduleTable[index] === held.wrapper)
        moduleTable[index] = held.original;
    } catch (_) {}
    delete originalFactories[index];
  }

  function wrapFactory(index) {
    var prior = moduleTable[index];
    if (typeof prior !== 'function') return false;
    var wrapper = function () {
      restoreFactory(index);
      var result = Reflect.apply(prior, this, arguments);
      try { decorate(index, arguments[0] && arguments[0].exports); }
      catch (_) { bump(54); }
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
    for (var j = 0; j < targets.length; ++j) {
      var id = targets[j];
      if (req.c[id]) {
        bump(4);
        try { decorate(id, req.c[id].exports); } catch (_) { bump(54); }
      } else if (!wrapFactory(id)) {
        values[0] = 4;
        for (var k = 0; k <= j; ++k) restoreFactory(targets[k]);
        emit();
        return;
      }
    }
    if (armTimer !== null) root.clearTimeout(armTimer);
    armTimer = root.setTimeout(function () { restoreCall(); emit(); }, 1500);
    cleanupTimer = root.setTimeout(stop, 60000);
  }

  function matchingEntry(factory, receiver, args) {
    if (args.length !== 3) return false;
    var module = args[0], exports = args[1], req = args[2];
    if (!(module && module.i === 600 && module.exports === exports &&
          receiver === exports && typeof req === 'function' &&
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
    guardedCall = function (receiver) {
      var priorCall = originalCall;
      if ((values[0] === 1 || values[0] === 2) &&
          arguments.length === 4) {
        var args = [arguments[1], arguments[2], arguments[3]];
        var matched = false;
        try { matched = matchingEntry(this, receiver, args); } catch (_) {}
        if (matched) {
          if (values[0] === 1) {
            try { capture(args[2]); }
            catch (_) { values[0] = 4; stop(); }
          } else if (args[2].m !== moduleTable) {
            bump(3);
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
    for (var k = methodRestores.length - 1; k >= 0; --k) {
      try { methodRestores[k](); } catch (_) {}
    }
    methodRestores.length = 0;
    if (armTimer !== null) root.clearTimeout(armTimer);
    if (cleanupTimer !== null) root.clearTimeout(cleanupTimer);
    emit();
  }

  function status() {
    var copy = {};
    for (var j = 0; j < names.length; ++j) copy[names[j]] = values[j];
    return copy;
  }

  root.__kfcTen20ExperienceShapeV1 = { arm: arm, status: status, stop: stop };
  arm();
})(typeof globalThis !== 'undefined' ? globalThis : this);
