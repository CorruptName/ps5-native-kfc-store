/* Private 10.20 visual-only smoke. The inline model is generated from the
 * local backend fixture and contains two landing views with no action routes.
 * It bypasses the rejected native profile request only for #1268's initial
 * fetchExperience on the exact 10.20 Webpack shape. It does not enable Install.
 */
(function (root) {
  'use strict';
  if (!root || root.__kfcTen20VisualSmokeV1) return;

  var model = {"menuItems":[{"node":{"id":"9fc8fa0d-b754-5a89-8664-6223eb15dc1d","name":"Latest","type":"REGULAR","slug":"KFCV2_LATEST","slugs":["KFCV2_LATEST"],"items":[]},"landingNode":{"id":"1d39ea94-5a70-5ab8-8b25-1b76d3743764","name":"KFC highlights","type":"REGULAR","slug":"KFCV2_73D70D48_97A4_544C_87B6_79FEB76BCDD8","slugs":["KFCV2_LATEST","KFCV2_73D70D48_97A4_544C_87B6_79FEB76BCDD8"],"link":{"type":"EMS_VIEW","id":"73d70d48-97a4-544c-87b6-79feb76bcdd8"},"items":[]},"landingLink":{"type":"EMS_VIEW","id":"73d70d48-97a4-544c-87b6-79feb76bcdd8"},"landingView":{"id":"73d70d48-97a4-544c-87b6-79feb76bcdd8","type":"STORE_STANDARD_VIEW","entityType":"VIEW","blueprintId":"0d5fc98a-7717-5146-8170-58f0ab11bbfa","attributes":{"width":1920,"height":820,"offsetX":0,"offsetY":0,"offsetZ":0,"reportingName":"KFC KFC highlights","fixedExperience":false,"fixedVC":false},"extendedAttributes":{"pixelDensity":2},"children":[{"id":"5066fe43-7482-50af-8f99-f1099ec176d3-001-en-GB","name":"KFC section-title","zoneId":"4fb2fa60-1a2b-5ef4-83df-5e4273375a70","componentType":"SIMPLE-TEXT","offsetX":172,"offsetY":46,"offsetZ":2,"width":1576,"height":64,"attributes":{"text":"KFC highlights","isFocusable":false,"isButton":false,"fontSize":"SizeLarge","reportingName":"KFC section-title","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"5066fe43-7482-50af-8f99-f1099ec176d3-001-en-GB","emsZoneId":"4fb2fa60-1a2b-5ef4-83df-5e4273375a70"},"criteriaGroups":{"text":""}},{"id":"ab1c2ab1-6109-5355-80fd-ae3bf4c97a41-001-en-GB","name":"KFC campaign-art","zoneId":"5e85511a-d6f8-5aa6-8ad4-cce825d5f9aa","componentType":"IMAGE","offsetX":928,"offsetY":122,"offsetZ":1,"width":820,"height":616,"attributes":{"imageUrl":"http://127.0.0.1:4205/api/enriched-art/a5e0bb05e69d21cb74d3e8d3c458ff21997e0900e70b94ce620328bc021c5e25-1920x1080.png","altText":"Assassin's Creed® Shadows","isFocusable":false,"reportingName":"KFC campaign-art","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"ab1c2ab1-6109-5355-80fd-ae3bf4c97a41-001-en-GB","emsZoneId":"5e85511a-d6f8-5aa6-8ad4-cce825d5f9aa"},"criteriaGroups":{"text":""}},{"id":"b0e6b7b6-5a28-5622-84a4-03fcbc8651e6-001-en-GB","name":"KFC campaign-headline","zoneId":"c3e757fb-f926-558f-8e47-ef9d5f198cab","componentType":"SIMPLE-TEXT","offsetX":172,"offsetY":154,"offsetZ":2,"width":738,"height":100,"attributes":{"text":"Assassin's Creed® Shadows","isFocusable":false,"isButton":false,"fontSize":"SizeLarge","reportingName":"KFC campaign-headline","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"b0e6b7b6-5a28-5622-84a4-03fcbc8651e6-001-en-GB","emsZoneId":"c3e757fb-f926-558f-8e47-ef9d5f198cab"},"criteriaGroups":{"text":""}},{"id":"7793b074-b0ea-5398-82df-7d9a2e0a4e84-001-en-GB","name":"KFC campaign-summary","zoneId":"dc9981c5-5fc3-5db1-814f-7d77c8bb8cd5","componentType":"SIMPLE-TEXT","offsetX":172,"offsetY":278,"offsetZ":2,"width":738,"height":144,"attributes":{"text":"Assassin's Creed® Shadows","isFocusable":false,"isButton":false,"fontSize":"SizeXSmall","reportingName":"KFC campaign-summary","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"7793b074-b0ea-5398-82df-7d9a2e0a4e84-001-en-GB","emsZoneId":"dc9981c5-5fc3-5db1-814f-7d77c8bb8cd5"},"criteriaGroups":{"text":""}},{"id":"c1622150-39bb-588c-8657-851e7685c3e0-001-en-GB","name":"KFC campaign-action","zoneId":"a5c01319-77e6-5f6d-831f-9cd3bc4295a9","componentType":"SIMPLE-TEXT","offsetX":172,"offsetY":698,"offsetZ":3,"width":300,"height":72,"attributes":{"text":"View package","isFocusable":false,"isButton":false,"fontSize":"SizeXSmall","reportingName":"KFC campaign-action","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"c1622150-39bb-588c-8657-851e7685c3e0-001-en-GB","emsZoneId":"a5c01319-77e6-5f6d-831f-9cd3bc4295a9"},"criteriaGroups":{"text":""}},{"id":"82118a28-5d4d-5b94-85b9-898e648f1e78-001-en-GB","name":"KFC campaign-browse","zoneId":"369e9901-72b7-54e5-8cb2-bc0378d69311","componentType":"SIMPLE-TEXT","offsetX":488,"offsetY":698,"offsetZ":3,"width":300,"height":72,"attributes":{"text":"Browse packages","isFocusable":false,"isButton":false,"fontSize":"SizeXSmall","reportingName":"KFC campaign-browse","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"82118a28-5d4d-5b94-85b9-898e648f1e78-001-en-GB","emsZoneId":"369e9901-72b7-54e5-8cb2-bc0378d69311"},"criteriaGroups":{"text":""}}],"hasExperiment":false,"telemetryData":{"emsViewId":"73d70d48-97a4-544c-87b6-79feb76bcdd8"},"criteriaGroups":{"text":""}},"isPreCachedFeatureScroll":false},{"node":{"id":"5f6c0b4c-605a-5ed0-8a81-73627f92149c","name":"Browse","type":"REGULAR","slug":"KFCV2_BROWSE","slugs":["KFCV2_BROWSE"],"items":[]},"landingNode":{"id":"110009b9-fba3-5f05-8453-f92365414f89","name":"Discover games","type":"REGULAR","slug":"KFCV2_CB149455_1D28_5051_83E0_C98B0662DD25","slugs":["KFCV2_BROWSE","KFCV2_CB149455_1D28_5051_83E0_C98B0662DD25"],"link":{"type":"EMS_VIEW","id":"cb149455-1d28-5051-83e0-c98b0662dd25"},"items":[]},"landingLink":{"type":"EMS_VIEW","id":"cb149455-1d28-5051-83e0-c98b0662dd25"},"landingView":{"id":"cb149455-1d28-5051-83e0-c98b0662dd25","type":"STORE_STANDARD_VIEW","entityType":"VIEW","blueprintId":"c5a991ff-45d1-5bb3-89fa-b7ddfc9563ef","attributes":{"width":1920,"height":820,"offsetX":0,"offsetY":0,"offsetZ":0,"reportingName":"KFC Discover games","fixedExperience":false,"fixedVC":false},"extendedAttributes":{"pixelDensity":2},"children":[{"id":"786c825e-7ec1-5482-8d9e-a37c22ffb7ee-001-en-GB","name":"KFC section-title","zoneId":"3786d70d-57be-5119-8a3b-6ed7abc1b95d","componentType":"SIMPLE-TEXT","offsetX":172,"offsetY":46,"offsetZ":2,"width":1576,"height":64,"attributes":{"text":"Discover games","isFocusable":false,"isButton":false,"fontSize":"SizeLarge","reportingName":"KFC section-title","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"786c825e-7ec1-5482-8d9e-a37c22ffb7ee-001-en-GB","emsZoneId":"3786d70d-57be-5119-8a3b-6ed7abc1b95d"},"criteriaGroups":{"text":""}},{"id":"18e70c39-0592-54cd-84d3-85abbf40f9e9-001-en-GB","name":"KFC card-0","zoneId":"37efcc50-a9d1-53dc-84a1-60ee220b1bc0","componentType":"IMAGE","offsetX":172,"offsetY":184,"offsetZ":1,"width":382,"height":190,"attributes":{"imageUrl":"http://127.0.0.1:4205/api/enriched-art/1917d56f388be648d92073435955987b863339158c6c2656e5b1e16275e85f88-512x512.png","altText":"Assassin's Creed® Shadows","isFocusable":false,"reportingName":"KFC card-0","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"18e70c39-0592-54cd-84d3-85abbf40f9e9-001-en-GB","emsZoneId":"37efcc50-a9d1-53dc-84a1-60ee220b1bc0"},"criteriaGroups":{"text":""}},{"id":"3e1289ca-2077-578e-8be0-3c9857f8947a-001-en-GB","name":"KFC card-caption-0","zoneId":"324c7e51-be7a-5a7d-83ea-89dba271ad81","componentType":"SIMPLE-TEXT","offsetX":172,"offsetY":382,"offsetZ":2,"width":382,"height":42,"attributes":{"text":"Assassin's Creed®...","isFocusable":false,"isButton":false,"fontSize":"SizeXSmall","reportingName":"KFC card-caption-0","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"3e1289ca-2077-578e-8be0-3c9857f8947a-001-en-GB","emsZoneId":"324c7e51-be7a-5a7d-83ea-89dba271ad81"},"criteriaGroups":{"text":""}},{"id":"579252ce-f023-5482-864a-54206f427f3e-001-en-GB","name":"KFC card-1","zoneId":"2e7c8dbd-8e6b-5119-81d8-8e3324a2596d","componentType":"IMAGE","offsetX":570,"offsetY":184,"offsetZ":1,"width":382,"height":190,"attributes":{"imageUrl":"http://127.0.0.1:4205/api/enriched-art/ab6a62f30b01c29baf50b641ff053caf3b3e93e4d1946034d822b9e569fc9c4d-512x512.png","altText":"Call of Duty®: Black Ops","isFocusable":false,"reportingName":"KFC card-1","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"579252ce-f023-5482-864a-54206f427f3e-001-en-GB","emsZoneId":"2e7c8dbd-8e6b-5119-81d8-8e3324a2596d"},"criteriaGroups":{"text":""}},{"id":"9427cdf5-6e81-55f9-853e-4223ecae8be5-001-en-GB","name":"KFC card-caption-1","zoneId":"3b495a54-35d2-5110-8d94-5b760dd27384","componentType":"SIMPLE-TEXT","offsetX":570,"offsetY":382,"offsetZ":2,"width":382,"height":42,"attributes":{"text":"Call of Duty®: Black...","isFocusable":false,"isButton":false,"fontSize":"SizeXSmall","reportingName":"KFC card-caption-1","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"9427cdf5-6e81-55f9-853e-4223ecae8be5-001-en-GB","emsZoneId":"3b495a54-35d2-5110-8d94-5b760dd27384"},"criteriaGroups":{"text":""}},{"id":"6a3b893b-cae7-5d6f-855d-61a9ff6444eb-001-en-GB","name":"KFC card-2","zoneId":"bd5857be-21ac-5c4a-8713-988089a6922e","componentType":"IMAGE","offsetX":968,"offsetY":184,"offsetZ":1,"width":382,"height":190,"attributes":{"imageUrl":"http://127.0.0.1:4205/api/campaign-art/call-of-duty-black-ops-ii-9a513a72e7959b45-370x209-v2-01f85b5d1125696b.png","altText":"Call of Duty®: Black Ops II","isFocusable":false,"reportingName":"KFC card-2","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"6a3b893b-cae7-5d6f-855d-61a9ff6444eb-001-en-GB","emsZoneId":"bd5857be-21ac-5c4a-8713-988089a6922e"},"criteriaGroups":{"text":""}},{"id":"fa7d623c-9d41-5230-88d3-6516d8a66dac-001-en-GB","name":"KFC card-caption-2","zoneId":"bf80c597-2e19-5e83-8550-0c95ec75f6c7","componentType":"SIMPLE-TEXT","offsetX":968,"offsetY":382,"offsetZ":2,"width":382,"height":42,"attributes":{"text":"Call of Duty®: Black...","isFocusable":false,"isButton":false,"fontSize":"SizeXSmall","reportingName":"KFC card-caption-2","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"fa7d623c-9d41-5230-88d3-6516d8a66dac-001-en-GB","emsZoneId":"bf80c597-2e19-5e83-8550-0c95ec75f6c7"},"criteriaGroups":{"text":""}},{"id":"87a47870-079b-52d4-8a34-e4fe14063160-001-en-GB","name":"KFC card-3","zoneId":"62ff45c3-ec7e-561f-8592-2d2da5ca4873","componentType":"IMAGE","offsetX":1366,"offsetY":184,"offsetZ":1,"width":382,"height":190,"attributes":{"imageUrl":"http://127.0.0.1:4205/api/enriched-art/706faf7701649dd89f56c81621d59dd7e600b0d44a80ad50a043889178264d07-512x512.png","altText":"Clair Obscur: Expedition 33","isFocusable":false,"reportingName":"KFC card-3","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"87a47870-079b-52d4-8a34-e4fe14063160-001-en-GB","emsZoneId":"62ff45c3-ec7e-561f-8592-2d2da5ca4873"},"criteriaGroups":{"text":""}},{"id":"07520197-f52c-5bfb-85f0-fe61cd4bb687-001-en-GB","name":"KFC card-caption-3","zoneId":"a8ae50c2-acc7-587e-8afa-d828fc2b29f2","componentType":"SIMPLE-TEXT","offsetX":1366,"offsetY":382,"offsetZ":2,"width":382,"height":42,"attributes":{"text":"Clair Obscur:...","isFocusable":false,"isButton":false,"fontSize":"SizeXSmall","reportingName":"KFC card-caption-3","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"07520197-f52c-5bfb-85f0-fe61cd4bb687-001-en-GB","emsZoneId":"a8ae50c2-acc7-587e-8afa-d828fc2b29f2"},"criteriaGroups":{"text":""}},{"id":"2b31706a-9bfc-5a1e-8354-64c815ab6eba-001-en-GB","name":"KFC browse-all","zoneId":"f14027f1-18ce-59cd-800b-e64b77668bc1","componentType":"SIMPLE-TEXT","offsetX":172,"offsetY":730,"offsetZ":3,"width":346,"height":72,"attributes":{"text":"Browse packages","isFocusable":false,"isButton":false,"fontSize":"SizeXSmall","reportingName":"KFC browse-all","sendAnalyticsImpression":false},"telemetryData":{"emsComponentId":"2b31706a-9bfc-5a1e-8354-64c815ab6eba-001-en-GB","emsZoneId":"f14027f1-18ce-59cd-800b-e64b77668bc1"},"criteriaGroups":{"text":""}}],"hasExperiment":false,"telemetryData":{"emsViewId":"cb149455-1d28-5051-83e0-c98b0662dd25"},"criteriaGroups":{"text":""}},"isPreCachedFeatureScroll":false}],"isPreFetchedExperience":false};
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
          var scene = JSON.parse(JSON.stringify(model));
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
      methodRestores.push(function () {
        try {
          if (owner[name] === wrapper)
            Object.defineProperty(owner, name, descriptor);
        } catch (_) {}
      });
      emit();
      return true;
    } catch (_) { bump(13); return false; }
  }

  function decorate(index, exports) {
    if (!exports) return;
    if (index === 1268) {
      bump(4);
      wrapMethod(exports, 'fetchExperience', 1268);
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
    values[0] = 2;
    values[3] = 1;
    emit();
    for (var i = 0; i < 2; ++i) {
      var index = i === 0 ? 1268 : 1263;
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
    cleanupTimer = root.setTimeout(stop, 60000);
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
        typeof req.m[1263] !== 'function') {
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

  function stop() {
    restoreCall();
    restoreFactory(1268);
    restoreFactory(1263);
    for (var i = methodRestores.length - 1; i >= 0; --i) {
      try { methodRestores[i](); } catch (_) {}
    }
    methodRestores.length = 0;
    if (captureTimer !== null) root.clearTimeout(captureTimer);
    if (cleanupTimer !== null) root.clearTimeout(cleanupTimer);
    emit();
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
