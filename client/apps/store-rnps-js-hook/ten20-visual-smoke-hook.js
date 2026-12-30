/* Private 10.20 scene hook; Install remains disabled. */
(function (root) {
  'use strict';
  if (!root || root.__kfcTen20VisualSmokeV1) return;

  var focusPlan = root.__kfcTen20FocusPlanV1 || null;
  var focusValidator = root.KfcTen20LocalDetailRoute || null;
  var focusRoute = root.KfcTen20LocalClientRoute || null;
  var model = root.__kfcTen20VisualModelV1;
  var passiveModel = root.__kfcTen20PassiveVisualModelV1 || null;
  if (!model) throw new Error('ten20-model-missing');
  var values = new Array(14);
  for (var i = 0; i < values.length; ++i) values[i] = 0;
  values[8] = model.menuItems.length;
  var logOwner = root.console;
  var originalLog = logOwner && logOwner.log;
  values[1] = typeof originalLog === 'function' ? 1 : 0;
  var emitting = false;
  var originalCall = null;
  var guardedCall = null;
  var table = null;
  var originalFactories = {};
  var methodRestores = [];
  var captureTimer = null;
  var cleanupTimer = null;
  var capturedReq = null;
  var routeControl = null;
  var routeFailed = false;
  var routeFailureStage = 0;

  function emitRoute() {
    if (emitting || !focusPlan) return;
    var status = routeControl && routeControl.snapshot();
    if (!status) status = { armed: 0, clients: 0,
      activeClient: 0, hits: 0, landingHits: 0, detailHits: 0,
      delegated: 0, errors: routeFailed ? 1 : 0 };
    emitting = true;
    try {
      if (typeof originalLog === 'function')
        Reflect.apply(originalLog, logOwner,
          ['kfct20r|' + [status.armed, status.clients,
            status.activeClient, status.hits, status.landingHits,
            status.detailHits, status.delegated, status.errors,
            routeFailureStage].join('|')]);
    } catch (_) {}
    emitting = false;
  }

  function emit() {
    if (emitting) return;
    emitting = true;
    try {
      if (typeof originalLog === 'function')
        Reflect.apply(originalLog, logOwner,
          ['kfct20v|' + values.join('|')]);
    } catch (_) {}
    emitting = false;
  }

  function bump(index) {
    if (values[index] < 99) values[index] += 1;
    emit();
  }

  function safeModel() {
    if (!model || !Array.isArray(model.menuItems) ||
        model.menuItems.length !== 2) return false;
    if (focusPlan) {
      if (!focusValidator ||
          typeof focusValidator.validate !== 'function' ||
          !focusRoute ||
          typeof focusRoute.arm !== 'function' ||
          focusPlan.model !== model ||
          !focusValidator.validate(focusPlan) ||
          !passiveModel || !Array.isArray(passiveModel.menuItems) ||
          passiveModel.menuItems.length !== 2)
        return false;
      for (var f = 0; f < model.menuItems.length; ++f) {
        var focused = model.menuItems[f];
        if (!focused.node || !Array.isArray(focused.node.items) ||
            focused.node.items.length !== 0 || !focused.landingNode ||
            !focused.landingNode.link ||
            focused.landingNode.link.id !== focused.landingLink.id)
          return false;
      }
      return true;
    }
    for (var i = 0; i < model.menuItems.length; ++i) {
      var item = model.menuItems[i];
      if (!item || !item.node || !Array.isArray(item.node.items) ||
          item.node.items.length !== 0 || !item.landingNode ||
          !item.landingLink || item.landingLink.type !== 'EMS_VIEW' ||
          !item.landingView ||
          item.landingLink.id !== item.landingView.id ||
          !item.landingView.children || !item.landingNode.link ||
          item.landingNode.link.id !== item.landingLink.id)
        return false;
      var pending = [item.landingView];
      var seen = 0;
      while (pending.length) {
        if (++seen > 10000) return false;
        var value = pending.pop();
        if (!value || typeof value !== 'object') continue;
        var keys = Object.keys(value);
        for (var j = 0; j < keys.length; ++j) {
          var key = keys[j];
          if (key === 'action' || key === 'route' || key === 'link' ||
              key === 'interactLink' ||
              ((key === 'isFocusable' || key === 'isButton' ||
                key === 'sendAnalyticsImpression') && value[key] === true))
            return false;
          pending.push(value[key]);
        }
      }
    }
    return true;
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
    if (!table || !held) return;
    try {
      if (table[index] === held.wrapper) table[index] = held.original;
    } catch (_) {}
    delete originalFactories[index];
  }

  function sampleStoreFeature(props) {
    var appConfig = props && props.appConfig;
    if (!appConfig) return;
    var method;
    try { method = appConfig.isEnabled; }
    catch (_) { bump(13); return; }
    if (typeof method !== 'function') return;
    try {
      if (Reflect.apply(method, appConfig, ['store'])) bump(11);
      else bump(12);
    } catch (_) { bump(13); }
  }

  function wrapMethod(owner, name, index) {
    if (!owner) return false;
    var descriptor;
    try { descriptor = Object.getOwnPropertyDescriptor(owner, name); }
    catch (_) { bump(13); return false; }
    if (!descriptor || !descriptor.configurable || !descriptor.writable ||
        typeof descriptor.value !== 'function') return false;
    var prior = descriptor.value;
    var wrapper;
    if (index === 1268) {
      wrapper = function () {
        bump(6);
        try {
          // Return a new data-only copy so Store code can attach tabInfoMap.
          var routeReady = routeControl &&
            routeControl.snapshot().activeClient === 1;
          var scene = JSON.parse(JSON.stringify(
            focusPlan && !routeReady ? passiveModel : model));
          if (focusPlan) emitRoute();
          bump(7);
          return root.Promise.resolve(scene);
        } catch (_) {
          bump(13);
          return Reflect.apply(prior, this, arguments);
        }
      };
    } else {
      wrapper = function () {
        bump(10);
        sampleStoreFeature(arguments[0]);
        return Reflect.apply(prior, this, arguments);
      };
    }
    try {
      wrapper.prototype = prior.prototype;
      Object.defineProperty(owner, name, {
        value: wrapper, writable: descriptor.writable,
        enumerable: descriptor.enumerable,
        configurable: descriptor.configurable
      });
      if (owner[name] !== wrapper) return false;
      values[index === 1268 ? 5 : 9] = 1;
      methodRestores.push({ index: index, restore: function () {
        try {
          if (owner[name] === wrapper)
            Object.defineProperty(owner, name, descriptor);
        } catch (_) {}
      } });
      emit();
      return true;
    } catch (_) { bump(13); return false; }
  }

  function decorate(index, exports) {
    if (!exports) return;
    if (index === 1268) {
      bump(4);
      if (!wrapMethod(exports, 'fetchExperience', 1268)) {
        values[0] = 4;
        bump(13);
        stop();
      }
    } else if (index === 49 && focusPlan &&
               !routeControl && !routeFailed) {
      routeControl = focusRoute.arm(capturedReq, focusPlan, {
        Promise: root.Promise,
        KfcTen20LocalDetailRoute: focusValidator,
        onRouteStatus: emitRoute,
        onRouteFailure: function (stage) {
          if (typeof stage === 'number' && stage >= 1 && stage <= 99)
            routeFailureStage = stage;
        }
      });
      if (!routeControl) {
        routeFailed = true;
        bump(13);
      }
      emitRoute();
    } else if (index === 1263) {
      bump(9);
      var memo = exports.default;
      if (memo && typeof memo === 'object')
        wrapMethod(memo, 'type', 1263);
    }
  }

  function wrapFactory(index) {
    var prior = table[index];
    if (typeof prior !== 'function') return false;
    var wrapper = function () {
      restoreFactory(index);
      var result = Reflect.apply(prior, this, arguments);
      try { decorate(index, arguments[0] && arguments[0].exports); }
      catch (_) { bump(13); }
      return result;
    };
    originalFactories[index] = { original: prior, wrapper: wrapper };
    try { table[index] = wrapper; }
    catch (_) { bump(13); return false; }
    return table[index] === wrapper;
  }

  function capture(req) {
    table = req.m;
    capturedReq = req;
    values[0] = 2;
    values[3] = 1;
    emit();
    for (var i = 0; i < (focusPlan ? 3 : 2); ++i) {
      var index = i === 0 ? 1268 : i === 1 ? 1263 : 49;
      try {
        if (req.c[index]) decorate(index, req.c[index].exports);
        else if (!wrapFactory(index)) throw new Error('factory');
      } catch (_) {
        values[0] = 4;
        bump(13);
        stop();
        return;
      }
    }
    restoreCall();
    if (captureTimer !== null) root.clearTimeout(captureTimer);
    // The focused card can remain on screen after capture cleanup. Its
    // navigation calls fetchExperience and then the exact local getView.
    cleanupTimer = root.setTimeout(function () { stop(true); }, 60000);
    emit();
  }

  function isEntry(factory, receiver, args) {
    if (args.length !== 3) return false;
    var mod = args[0], exports = args[1], req = args[2];
    if (!(mod && mod.i === 600 && mod.exports === exports &&
          receiver === exports && typeof req === 'function' &&
          req.s === 600 && Array.isArray(req.m) &&
          req.m[600] === factory && req.c && req.c[600] === mod))
      return false;
    bump(2);
    if (req.m.length !== 1778 ||
        typeof req.m[1268] !== 'function' ||
        typeof req.m[1263] !== 'function' ||
        focusPlan && (typeof req.m[49] !== 'function' ||
                      typeof req.m[1340] !== 'function')) {
      values[0] = 3;
      restoreCall();
      emit();
      return false;
    }
    for (var i = 0; i < 1778; ++i)
      if (typeof req.m[i] !== 'function') {
        values[0] = 3;
        restoreCall();
        emit();
        return false;
      }
    capture(req);
    return true;
  }

  function stop(preserveRoute) {
    restoreCall();
    var keepStoreRoutes = preserveRoute === true && focusPlan && routeControl;
    if (routeControl && !keepStoreRoutes) {
      try { routeControl.stop(); } catch (_) {}
      routeControl = null;
    }
    restoreFactory(1268);
    restoreFactory(1263);
    restoreFactory(49);
    var keepMethods = [];
    for (var i = methodRestores.length - 1; i >= 0; --i) {
      var held = methodRestores[i];
      if (keepStoreRoutes && held.index === 1268)
        keepMethods.unshift(held);
      else
        try { held.restore(); } catch (_) {}
    }
    methodRestores = keepMethods;
    if (captureTimer !== null) root.clearTimeout(captureTimer);
    if (cleanupTimer !== null) root.clearTimeout(cleanupTimer);
    captureTimer = null;
    cleanupTimer = null;
    capturedReq = null;
    delete root.__kfcTen20FocusPlanV1;
    delete root.__kfcTen20PassiveVisualModelV1;
    emit();
    emitRoute();
  }

  if (!safeModel() || typeof root.setTimeout !== 'function' ||
      !root.Reflect || typeof root.Reflect.apply !== 'function' ||
      !root.Promise || typeof root.Promise.resolve !== 'function') {
    values[0] = 4;
    bump(13);
    return;
  }
  originalCall = Function.prototype.call;
  guardedCall = function (receiver) {
    var priorCall = originalCall;
    if (values[0] === 1 && arguments.length === 4) {
      var args = [arguments[1], arguments[2], arguments[3]];
      try { isEntry(this, receiver, args); } catch (_) { bump(13); }
    }
    return Reflect.apply(priorCall, this, arguments);
  };
  try {
    Function.prototype.call = guardedCall;
    if (Function.prototype.call !== guardedCall) throw new Error('readonly');
    values[0] = 1;
    captureTimer = root.setTimeout(function () {
      if (values[0] === 1) values[0] = 5;
      restoreCall();
      emit();
    }, 3000);
    root.__kfcTen20VisualSmokeV1 = { stop: stop };
    emit();
  } catch (_) {
    values[0] = 4;
    bump(13);
    stop();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
