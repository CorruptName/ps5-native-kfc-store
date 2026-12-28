/* Opt-in 10.20 native Store Install observer. The EMS seed remains action-free.
 * A verified native broker epoch can add one Install button to a cached detail;
 * pressing it only sends an intent marker. The native foreground, physical
 * Cross, authenticated catalog, and helper still decide whether to install. */
(function (root, makeApi) {
  'use strict';
  // Preserve the native gated observer and its alias in this JS realm.
  var api = root && root.KfcTen20NativeInstall || makeApi(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KfcTen20NativeInstall = api;
  if (root && !root.__kfcStoreInstallPressObserverV1)
    root.__kfcStoreInstallPressObserverV1 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var PRODUCT = /^KF0000-KFCB00000_00-[0-9A-F]{16}$/;
  var CATEGORY_LINK = /^EMS_CATEGORY:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var HEX32 = /^[0-9a-f]{32}$/;
  var HEX16 = /^[0-9a-f]{16}$/;
  var detailIds = Object.create(null), rawDetails = Object.create(null);
  var req = null, owner = null, client = null, current = null;
  var stockMode = false;
  var navigationMatches = 0;
  var dynamicNative = false, nativeBindings = null;
  var priorSelect = null, selectShim = null, allowed = null;
  var prepared = Object.create(null);
  var capability = '', epochHex = '', nonce = '';
  var sequence = 0, readyReported = false, stopped = false;
  var pendingProduct = '', pendingKind = '', pendingSince = 0;
  var pendingTimedOut = false;
  var lastNativeStatus = null, lastNativeAt = 0;
  var mountedPhaseRoute = '', mountedPhase = '';
  var mountedProgressRoute = '', mountedProgressPhase = '';
  var mountedProgressAtMs = 0;
  var counts = {details: 0, presses: 0, rejected: 0, cacheFailures: 0,
    nativeAccepted: 0, nativeRejected: 0, nativeState: 0,
    stockPrepared: 0, replaceAttempts: 0, replaceSuccess: 0,
    progressAttempts: 0, progressSuccess: 0};
  var pressTrace = {calls: 0, candidates: 0, exact: 0,
    rejected: 0, reason: 0, emitted: 0};

  function bounded(value) {
    return Math.max(0, Math.min(99, Math.floor(value || 0)));
  }
  function emitDiagnostic() {
    // Bounded numeric state only. Never log a product, account, grant, or URL.
    var line = 'kfct20i|1|' + bounded(counts.nativeAccepted) + '|' +
      bounded(counts.nativeRejected) + '|' + bounded(counts.nativeState) +
      '|' + bounded(counts.cacheFailures) + '|' +
      bounded(counts.stockPrepared) + '|' +
      bounded(counts.replaceAttempts) + '|' +
      bounded(counts.replaceSuccess);
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
      else if (root.console && typeof root.console.log === 'function')
        root.console.log(line);
    } catch (_) {}
  }

  function emitPressDiagnostic() {
    // Fixed numeric fields only. No product, account, route, or capability.
    var line = 'kfct20x|1|' + bounded(pressTrace.calls) + '|' +
      bounded(pressTrace.candidates) + '|' + bounded(pressTrace.exact) +
      '|' + bounded(pressTrace.rejected) + '|' +
      bounded(pressTrace.reason) + '|' + bounded(pressTrace.emitted) +
      '|' + (pendingProduct ? 1 : 0);
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
      else if (root.console && typeof root.console.log === 'function')
        root.console.log(line);
    } catch (_) {}
  }

  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }
  function own(value, key) {
    return Object.prototype.hasOwnProperty.call(value, key);
  }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function detailId(product) {
    var suffix = product.slice(-16).toLowerCase();
    return suffix.slice(0, 8) + '-' + suffix.slice(8, 12) + '-8' +
      suffix.slice(12, 15) + '-8' + suffix.slice(15) +
      '00-4b4643444554';
  }
  function confirmationId(product) {
    return detailId(product).slice(0, 24) + '4b4643494e53';
  }
  function imul(a, b) { return Math.imul ? Math.imul(a, b) :
    ((a & 0xffff) * b + ((((a >>> 16) * b) & 0xffff) << 16)) | 0; }
  function syntheticUuid(value, role) {
    var input = 'd3ba67aa9cdd4f2d87c952e78370e9e3:' + role + ':' + value;
    function hash(seed) {
      var state = seed >>> 0;
      for (var i = 0; i < input.length; ++i) {
        state ^= input.charCodeAt(i);
        state = imul(state, 0x01000193) >>> 0;
      }
      return ('00000000' + state.toString(16)).slice(-8);
    }
    var hex = hash(0x811c9dc5) + hash(0x9e3779b9) +
      hash(0x85ebca6b) + hash(0xc2b2ae35);
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-5' +
      hex.slice(13, 16) + '-8' + hex.slice(17, 20) + '-' +
      hex.slice(20, 32);
  }
  function componentId(product) {
    return syntheticUuid(product, 'install-cta-component') + '-001-en-GB';
  }
  function roleId(product, role) {
    return syntheticUuid(product, role + '-component') + '-001-en-GB';
  }
  function stockAction(product, child) {
    var attrs = child && child.attributes;
    if (!object(child) || !object(attrs) ||
        child.componentType !== 'SIMPLE-TEXT' ||
        attrs.isButton !== true || attrs.isFocusable !== true ||
        typeof attrs.link !== 'string') return false;
    var role = '', target = '';
    if (child.name === 'KFC browse-packages') {
      role = 'browse-packages';
      if (attrs.text !== 'Browse packages') return false;
    } else if (child.name === 'KFC_STORE_SIGN_IN' ||
        child.name === 'KFC store-sign-in') {
      role = 'store-sign-in';
      target = 'EMS_VIEW:cafe1024-0000-5000-8000-000000000002';
    } else if (child.name === 'KFC store-register') {
      role = 'store-register';
      target = 'EMS_VIEW:cafe1024-0000-5000-8000-000000000003';
    } else if (child.name === 'KFC store-sign-out') {
      role = 'store-sign-out';
      target = 'EMS_VIEW:cafe1024-0000-5000-8000-000000000001';
    } else return false;
    return child.id === roleId(product, role) &&
      (CATEGORY_LINK.test(attrs.link) || target && attrs.link === target);
  }
  function stockPassiveDetail(view, product) {
    if (!object(view) || view.id !== detailId(product) ||
        view.type !== 'STORE_STANDARD_VIEW' ||
        !Array.isArray(view.children)) return false;
    var cta = 0;
    for (var i = 0; i < view.children.length; ++i) {
      var child = view.children[i], attrs = child && child.attributes;
      if (!object(child) || !object(attrs)) return false;
      if (child.name === 'KFC install-cta') {
        if (++cta !== 1 || child.id !== componentId(product) ||
            child.componentType !== 'SIMPLE-TEXT' ||
            attrs.isButton !== false || attrs.isFocusable !== false ||
            attrs.link) return false;
      } else if (attrs.isButton === true || attrs.isFocusable === true ||
                 attrs.link) {
        if (!stockAction(product, child)) return false;
      }
    }
    return cta <= 1;
  }
  function linkText(value) {
    if (typeof value === 'string') return value;
    return object(value) && value.type === 'EMS_VIEW' &&
      typeof value.id === 'string' ? 'EMS_VIEW:' + value.id : '';
  }
  function validatedNativeBindings(candidate, storeClient, expected) {
    var ownerRecord = candidate && candidate.c && expected &&
      candidate.c[expected.ownerModule];
    if (!expected || expected.state !== 2 ||
        expected.ownerCount !== 1 || expected.facadeCount !== 1 ||
        (expected.flags & 32) !== 32 ||
        candidate.s !== expected.entryId ||
        candidate.m.length !== expected.moduleCount ||
        !ownerRecord || ownerRecord.i !== expected.ownerModule ||
        !object(ownerRecord.exports) ||
        ownerRecord.exports.client !== storeClient ||
        !root.KfcNativeCapabilityClassifier ||
        typeof root.KfcNativeCapabilityClassifier.inspect !== 'function')
      return false;
    try {
      var live = root.KfcNativeCapabilityClassifier.inspect(candidate);
      return !!live && live.state === 2 && live.ownerCount === 1 &&
        live.facadeCount === 1 && (live.flags & 32) === 32 &&
        live.entryId === expected.entryId &&
        live.moduleCount === expected.moduleCount &&
        live.ownerModule === expected.ownerModule &&
        live.clientModule === expected.clientModule &&
        live.deliveryModule === expected.deliveryModule &&
        live.facadeModule === expected.facadeModule;
    } catch (_) { return false; }
  }
  // The candidate path observes only modules the Store has already loaded.
  // A navigation service is selected by its live export contract, never by
  // an entry number, module count, or a module ID from another firmware.
  function navigationService() {
    navigationMatches = 0;
    if (!req || !req.c) return null;
    if (!dynamicNative) {
      var known = req.c[82];
      return known && known.i === 82 && known.exports &&
        known.exports.NavigationService || null;
    }
    if (!validatedNativeBindings(req, client, nativeBindings)) return null;
    try {
      var keys = Object.keys(req.c), match = null;
      if (keys.length > 4096) return null;
      for (var i = 0; i < keys.length; ++i) {
        var key = keys[i];
        if (!/^(0|[1-9][0-9]{0,3})$/.test(key)) continue;
        var id = Number(key), module = req.c[key];
        if (id >= req.m.length || !module || module.i !== id ||
            !module.exports) continue;
        // 10.20's NavigationService barrel is an accessor re-export. Its
        // implementation also exists as a cached direct default export.
        // Inspect data exports only: reading a barrel getter could execute
        // an unknown module and would no longer be passive discovery.
        var names = ['NavigationService', 'default'], moduleMatch = null;
        for (var n = 0; n < names.length; ++n) {
          var descriptor = Object.getOwnPropertyDescriptor(
            module.exports, names[n]);
          if (!descriptor || !Object.prototype.hasOwnProperty.call(
              descriptor, 'value')) continue;
          var service = descriptor.value;
          if (!service || typeof service.navigate !== 'function' ||
              typeof service.getCurrentRoute !== 'function' ||
              !service.navigatorRef || !service.navigatorRef.current ||
              typeof service.navigatorRef.current.dispatch !== 'function')
            continue;
          if (moduleMatch && moduleMatch !== service) {
            navigationMatches += 2;
            return null;
          }
          moduleMatch = service;
        }
        if (!moduleMatch) continue;
        navigationMatches++;
        if (match) return null;
        match = moduleMatch;
      }
      return match;
    } catch (_) { return null; }
  }
  function exactRoute(product, model) {
    try {
      if (!req) return false;
      var service = dynamicNative ? navigationService() :
        (req(82) || {}).NavigationService;
      if (!service || typeof service.getCurrentRoute !== 'function') {
        // When this Store never loaded NavigationService, the native
        // component model still names the actual pressed detail and CTA.
        // Accept only that exact live model in the same seeded cache; the
        // native foreground challenge independently checks physical Store
        // focus again before it dispatches the install.
        if (!dynamicNative || navigationMatches !== 0 ||
            root.__kfcTen20NativeInstallCandidateV1 !== true ||
            !validatedNativeBindings(req, client, nativeBindings) ||
            !client || !client.hooks ||
            client.hooks.onSelect !== selectShim) return false;
        var cache = currentCache();
        var id = detailId(product);
        var entity = cache && cache.has(id) && cache.get(id);
        var location = model && model.locationInfo;
        var view = location && location.view;
        var component = location && location.component;
        return !!entity && entity.id === id &&
          entity.entityType === 'VIEW' &&
          entity.type === 'STORE_STANDARD_VIEW' &&
          object(view) && view.id === id &&
          object(component) && component.id === componentId(product) &&
          component.reportingName === 'KFC install-cta' &&
          linkText(component.link) ===
            'EMS_VIEW:' + confirmationId(product);
      }
      var route = Reflect.apply(service.getCurrentRoute, service, []);
      return !!route && route.routeName === 'StandaloneView' &&
        typeof route.key === 'string' && route.key.length > 0 &&
        route.key.length <= 100 && route.params &&
        linkText(route.params.link) === 'EMS_VIEW:' + detailId(product);
    } catch (_) { return false; }
  }
  function queuePosition(value, product) {
    if (!object(value) || !Array.isArray(value.queue)) return 0;
    for (var i = 0; i < value.queue.length; ++i)
      if (object(value.queue[i]) &&
          value.queue[i].productId === product &&
          Number.isInteger(value.queue[i].position) &&
          value.queue[i].position >= 1 && value.queue[i].position <= 64)
        return value.queue[i].position;
    return 0;
  }
  function failedQueueItem(value, product, pressSequence) {
    if (!object(value) || !Array.isArray(value.failedQueueItems))
      return null;
    for (var i = value.failedQueueItems.length - 1; i >= 0; --i)
      if (object(value.failedQueueItems[i]) &&
          value.failedQueueItems[i].productId === product &&
          (!pressSequence ||
           value.failedQueueItems[i].sequence === pressSequence))
        return value.failedQueueItems[i];
    return null;
  }
  function actionKind(product) {
    var account = root.__kfcStoreAccountStateV1;
    var install = root.__kfcStoreInstallStateV1;
    var now = Date.now();
    if (dynamicNative) {
      if (!validatedNativeBindings(req, client, nativeBindings)) return '';
      navigationService();
      // Ambiguous live navigation remains an explicit refusal. Only zero
      // candidates may use the exact pressed native-component fallback.
      if (navigationMatches > 1) return '';
    }
    if (pendingProduct ||
        !object(account) ||
        account.state !== 'signed_in' || !object(install) ||
        queuePosition(install, product) ||
        Array.isArray(install.completedProductIds) &&
        install.completedProductIds.indexOf(product) >= 0 &&
        (!Array.isArray(install.reinstallableProductIds) ||
         install.reinstallableProductIds.indexOf(product) < 0)) return '';
    if ((install.state === 'armed' || install.state === 'ready') &&
        typeof install.untilMs === 'number' && isFinite(install.untilMs) &&
        install.untilMs >= now && install.untilMs - now <= 120000)
      return failedQueueItem(install, product) ?
        'install_retry' : 'install';
    // Queue eligibility comes only from a recent, nonce-bound native status.
    // A copied or stale Store global must never enable a second action.
    var native = lastNativeStatus;
    if (!nonce || !readyReported || !native ||
        now - lastNativeAt < 0 || now - lastNativeAt > 5000 ||
        native.queueOpen !== true || !Array.isArray(native.queue) ||
        native.queue.length >= 64 ||
        native.productId === product || queuePosition(native, product) ||
        (['accepted', 'transferring', 'finalizing'].indexOf(
          native.state) < 0)) return '';
    return failedQueueItem(install, product) ?
      'queue_retry' : 'queue';
  }
  function liveStatus(product) {
    return !!actionKind(product);
  }
  function currentCache() {
    return current && current.cache &&
      typeof current.cache.has === 'function' &&
      typeof current.cache.set === 'function' ? current.cache : null;
  }
  function displayPhase(product) {
    var state = root.__kfcStoreInstallStateV1;
    if (!object(state)) return '';
    if (state.pendingProductId === product &&
        state.pendingKind === 'queue') return state.pendingPhase ===
      'checking' ? 'queue_checking' : 'queue_submitting';
    var position = queuePosition(state, product);
    if (position) return 'queued:' + position;
    if (state.productId === product &&
        ['checking', 'dispatching', 'accepted', 'transferring',
          'finalizing', 'completed', 'failed', 'uncertain'].indexOf(
            state.state) >= 0) return state.state;
    var failed = failedQueueItem(state, product);
    if (failed) return 'queue_failed:' + failed.sequence;
    if (state.productId !== product) return '';
    return ['checking', 'dispatching', 'accepted', 'transferring',
      'finalizing', 'completed', 'failed', 'uncertain'].indexOf(
        state.state) >= 0 ? state.state : '';
  }
  function refreshDetail(product) {
    if (!owner || owner.client !== client || !req ||
        !rawDetails[product]) return false;
    if (stockMode) {
      var stockRefresh = root.KfcTen20NativeStockRefresh;
      return !!(stockRefresh && typeof stockRefresh.refresh === 'function' &&
        stockRefresh.refresh());
    }
    var cache = currentCache();
    if (!cache || !cache.has(detailId(product))) return false;
    var enabled = !!allowed && !!allowed[product] && liveStatus(product);
    if (!enabled && !prepared[product]) return false;
    try {
      var raw = clone(rawDetails[product]);
      if (enabled) {
        var link = 'EMS_VIEW:' + confirmationId(product);
        var id = componentId(product);
        raw.children.push({id: id, name: 'KFC Install',
          componentType: 'SIMPLE-TEXT',
          zoneId: syntheticUuid(product, 'install-cta-zone'),
          offsetX: 560, offsetY: 330, offsetZ: 3,
          width: 346, height: 72,
          attributes: {text: 'Install', isFocusable: true,
            isButton: true, link: link, fontSize: 'SizeXSmall',
            reportingName: 'KFC Install',
            sendAnalyticsImpression: false},
          telemetryData: {emsComponentId: id,
            emsZoneId: syntheticUuid(product, 'install-cta-zone'),
            interactLink: link}, criteriaGroups: {text: ''}});
      }
      var entity = req(378) && req(378).default;
      if (!entity || typeof entity.factory !== 'function') return false;
      var transformed = Reflect.apply(entity.factory, entity, [raw, current]);
      if (!transformed || transformed.id !== raw.id) return false;
      cache.set(raw.id, transformed);
      prepared[product] = enabled;
      if (enabled) counts.details++;
      return enabled;
    } catch (_) { counts.cacheFailures++; return false; }
  }
  function emitReady() {
    if (readyReported || !allowed || !selectShim || !currentCache() ||
        !root.console || typeof root.console.warn !== 'function') return;
    try {
      root.console.warn('kfcir1|' + capability + '|' + epochHex);
      readyReported = true;
    } catch (_) {}
  }
  function nextSequence() {
    var now = Date.now();
    if (!Number.isFinite(now) || now < 1 || now > 8796093022206) return 0;
    var next = Math.max(sequence + 1, Math.floor(now) * 1024);
    return next <= 9007199254740991 ? next : 0;
  }
  function emitPress(product) {
    var next = nextSequence();
    if (!next || !root.console || typeof root.console.warn !== 'function')
      return false;
    try {
      root.console.warn('kfcsi3|' + capability + '|' +
        product.slice(-16) + '|' +
        ('0000000000000000' + next.toString(16)).slice(-16));
      sequence = next;
      counts.presses++;
      return true;
    } catch (_) { return false; }
  }
  function pendingTimeout(product, pressSequence) {
    if (stopped || pendingProduct !== product ||
        sequence !== pressSequence || pendingTimedOut) return;
    pendingTimedOut = true;
    var state = root.__kfcStoreInstallStateV1;
    if (pendingKind === 'queue') {
      if (!object(state)) state = {};
      state.pendingProductId = product;
      state.pendingKind = 'queue';
      state.pendingPhase = 'checking';
      root.__kfcStoreInstallStateV1 = state;
    } else if (pendingKind === 'install') {
      root.__kfcStoreInstallStateV1 =
        {state: 'uncertain', productId: product};
    }
    // This is display-only. Keep the action locked until a matching native
    // receipt or active/queued status arrives, even if later polls say ready.
    refreshActiveDetail();
  }
  function schedulePendingTimeout(product, pressSequence) {
    if (typeof root.setTimeout !== 'function') return;
    try { root.setTimeout(function () {
      pendingTimeout(product, pressSequence);
    }, 30000); } catch (_) {}
  }
  function onSelect(link, model) {
    pressTrace.calls++;
    emitPressDiagnostic();
    var value = linkText(link), product = '';
    if (value.slice(0, 9) === 'EMS_VIEW:') {
      var backProduct = detailIds[value.slice(9)] || '';
      if (backProduct && progressBack(backProduct, value, model))
        return;
    }
    if (allowed && value.slice(0, 9) === 'EMS_VIEW:') {
      product = detailIds[value.slice(9)] || '';
      if (product && allowed[product]) refreshDetail(product);
      product = '';
      for (var id in allowed) if (allowed[id] &&
          value === 'EMS_VIEW:' + confirmationId(id)) {
        product = id; break;
      }
    }
    if (product) {
      pressTrace.candidates++;
      // 10.20's SIMPLE-TEXT onPress passes its telemetry model, not the raw
      // EMS component. The native Entity keeps the raw view/component IDs in
      // locationInfo and uses the reporting name in testID.
      var location = model && model.locationInfo;
      var component = location && location.component;
      var view = location && location.view;
      var reportingName = stockMode ? 'KFC install-cta' : 'KFC Install';
      // The Store's bridge does not preserve a stable receiver or arity.
      // Authenticate the native Entity identity carried by the model instead.
      var modelPresent = object(model);
      var envelope = modelPresent && model.type === 'COMPONENT' &&
        model.name === 'SIMPLE-TEXT' &&
        model.testID === 'COMPONENT:SIMPLE-TEXT:' + reportingName;
      var matchingLink = envelope && linkText(model.link) === value;
      var identity = object(location) && object(view) && object(component) &&
        view.id === detailId(product) &&
        component.id === componentId(product) &&
        component.reportingName === reportingName &&
        linkText(component.link) === value;
      var route = matchingLink && identity && exactRoute(product, model);
      var kind = route && actionKind(product);
      var state = !!kind && readyReported;
      var owned = state && owner && owner.client === client && currentCache();
      // Diagnostic reason: 1 missing model; 2 component envelope;
      // 3 model link; 4 location identity; 5 active route;
      // 6 live account/install state; 7 owner/cache; 8 marker transport.
      var reason = !modelPresent ? 1 : !envelope ? 2 :
        !matchingLink ? 3 : !identity ? 4 : !route ? 5 :
        !state ? 6 : !owned ? 7 : 0;
      if (!reason) pressTrace.exact++;
      if (!reason && emitPress(product)) {
        pressTrace.reason = 0;
        pressTrace.emitted++;
        pendingProduct = product;
        pendingKind = kind === 'queue_retry' ? 'queue' :
          kind === 'install_retry' ? 'install' : kind;
        pendingSince = Date.now();
        pendingTimedOut = false;
        if (pendingKind === 'queue') {
          root.__kfcStoreInstallStateV1.pendingProductId = product;
          root.__kfcStoreInstallStateV1.pendingKind = 'queue';
          root.__kfcStoreInstallStateV1.pendingPhase = 'submitting';
        } else root.__kfcStoreInstallStateV1 =
          {state: 'dispatching', productId: product};
        // Stock refresh changes the cached Entity, but an open detail keeps
        // its mounted copy. Replace only this verified detail once so the
        // accepted press immediately disables Install on screen.
        if (!refreshActiveDetail()) refreshDetail(product);
        schedulePendingTimeout(product, sequence);
        emitPressDiagnostic();
        return;
      }
      pressTrace.rejected++;
      pressTrace.reason = reason || 8;
      counts.rejected++;
      refreshDetail(product);
      emitPressDiagnostic();
      return; // Never navigate an Install CTA after a failed gate.
    }
    return Reflect.apply(priorSelect, this, arguments);
  }
  function attach(storeRequire, storeClient, seed) {
    var dynamic = root.__kfcNativeDynamicCandidateV1 === true;
    if (stopped || req || !storeRequire ||
        !Array.isArray(storeRequire.m) || !storeRequire.c ||
        !object(storeClient) || !object(storeClient.hooks) ||
        typeof storeClient.hooks.onSelect !== 'function' ||
        !object(seed) || !object(seed.experience) ||
        !Array.isArray(seed.experience.views)) return false;
    var stock = arguments.length >= 4 && arguments[3] === true &&
      root.__kfcTen20NativeInstallCandidateV1 === true;
    var bindings = arguments.length >= 5 ? arguments[4] : null;
    var nativeOwner = null;
    if (dynamic) {
      if (!stock || !validatedNativeBindings(storeRequire,
          storeClient, bindings))
        return false;
      nativeOwner = storeRequire.c[bindings.ownerModule].exports;
    } else {
      if (storeRequire.s !== 600 || storeRequire.m.length !== 1778 ||
          !storeRequire.c[49] || storeRequire.c[49].i !== 49 ||
          typeof storeRequire.m[82] !== 'function' ||
          typeof storeRequire.m[378] !== 'function') return false;
      nativeOwner = storeRequire.c[49].exports;
    }
    if (!object(nativeOwner) || nativeOwner.client !== storeClient) return false;
    var details = Object.create(null), reverse = Object.create(null);
    for (var i = 0; i < seed.experience.views.length; ++i) {
      var view = seed.experience.views[i];
      if (!object(view) || typeof view.id !== 'string' ||
          !Array.isArray(view.children)) return false;
    }
    for (i = 0; i < seed.experience.views.length; ++i) {
      view = seed.experience.views[i];
      var product = null;
      if (view.id.slice(-12) === '4b4643444554') {
        var suffix = view.id.slice(0, 8) + view.id.slice(9, 13) +
          view.id.slice(15, 18) + view.id.slice(20, 21);
        product = 'KF0000-KFCB00000_00-' + suffix.toUpperCase();
      }
      if (product && PRODUCT.test(product) &&
          detailId(product) === view.id) {
        if (details[product]) return false;
        // Stock details contain only the exact local Browse/account actions
        // and a passive Install placeholder. Reject every unknown action.
        if (stock) {
          if (!stockPassiveDetail(view, product)) return false;
        } else {
          for (var j = 0; j < view.children.length; ++j)
            if (view.children[j] && view.children[j].attributes &&
                (view.children[j].attributes.isButton === true ||
                 view.children[j].attributes.link &&
                 view.children[j].componentType === 'SIMPLE-TEXT'))
              return false;
        }
        details[product] = view;
        reverse[view.id] = product;
      }
    }
    if (!Object.keys(details).length) return false;
    priorSelect = storeClient.hooks.onSelect;
    selectShim = onSelect;
    try {
      storeClient.hooks.onSelect = selectShim;
      if (storeClient.hooks.onSelect !== selectShim) return false;
    } catch (_) { return false; }
    req = storeRequire; owner = nativeOwner; client = storeClient;
    stockMode = stock;
    dynamicNative = dynamic;
    nativeBindings = dynamic ? bindings : null;
    rawDetails = details; detailIds = reverse;
    if (storeClient.currentExperience &&
        typeof storeClient.currentExperience.then === 'function')
      storeClient.currentExperience.then(setCurrentExperience,
        function () {});
    else if (storeClient.currentExperience)
      setCurrentExperience(storeClient.currentExperience);
    emitReady();
    return true;
  }
  function setCurrentExperience(value) {
    if (stopped || !client || owner.client !== client || !value ||
        !value.cache || typeof value.cache.has !== 'function' ||
        typeof value.cache.set !== 'function') return false;
    current = value;
    emitReady();
    return true;
  }
  function refreshActiveDetail() {
    // Account status can arrive while the Store is still constructing its
    // navigation module. Do not require that module merely to refresh a detail
    // that has not been opened yet.
    if (!req || !client || !owner || owner.client !== client ||
        !currentCache())
      return false;
    try {
      var service = navigationService();
      var route = service && typeof service.getCurrentRoute === 'function' &&
        Reflect.apply(service.getCurrentRoute, service, []);
      var link = linkText(route && route.params && route.params.link);
      var product = detailIds[link.slice(9)];
      var trace = root.KfcTen20NativeLifecycleTrace;
      if (trace && typeof trace.route === 'function')
        try { trace.route(route && route.routeName === 'StandaloneView' &&
          link.slice(0, 9) === 'EMS_VIEW:' && product ? 2 :
          route ? 1 : 0); } catch (_) {}
      if (!route || route.routeName !== 'StandaloneView' ||
          link.slice(0, 9) !== 'EMS_VIEW:' || !product) return false;
      if (!stockMode) return refreshDetail(product);
      var refresh = root.KfcTen20NativeStockRefresh;
      if (!refresh || typeof refresh.refresh !== 'function') return false;
      var wasPrepared = prepared[product] === true;
      if (!refresh.refresh()) return false;
      var phase = displayPhase(product);
      var phaseRoute = product;
      var preparedChanged = wasPrepared !== (prepared[product] === true);
      var phaseChanged = !!phase &&
        (mountedPhaseRoute !== phaseRoute || mountedPhase !== phase);
      if (!preparedChanged && !phaseChanged) return true;
      // The stock cache can change while a StandaloneView remains mounted.
      // Replace only this exact mounted detail when its CTA changes state.
      var navigator = service && service.navigatorRef &&
        service.navigatorRef.current;
      if (typeof route.key !== 'string' || !route.key.length ||
          route.key.length > 100 || !navigator ||
          typeof navigator.dispatch !== 'function') return true;
      counts.replaceAttempts++;
      try {
        Reflect.apply(navigator.dispatch, navigator,
          [{type: 'Navigation/REPLACE', key: route.key,
            routeName: 'StandaloneView', params: route.params,
            immediate: true}]);
        counts.replaceSuccess++;
        mountedPhaseRoute = phaseRoute;
        mountedPhase = phase;
      } catch (_) {}
      emitDiagnostic();
      return true;
    } catch (_) { return false; }
  }
  function progressPhase(product) {
    var status = lastNativeStatus;
    if (!object(status)) return '';
    var position = queuePosition(status, product);
    if (position) return 'queued:' + position;
    if (status.productId === product &&
        ['accepted', 'transferring', 'finalizing', 'completed',
          'failed', 'uncertain'].indexOf(status.state) >= 0) {
      // The active native job always supersedes an older queue failure.
    } else {
      var failed = failedQueueItem(status, product);
      if (failed) return 'queue_failed:' + failed.sequence;
    }
    if (status.productId !== product ||
        ['accepted', 'transferring', 'finalizing', 'completed',
          'failed', 'uncertain'].indexOf(status.state) < 0) return '';
    // The confirmation copy includes exact percent and downloaded MiB. A
    // ten-percent bucket can leave a multi-gigabyte transfer looking frozen.
    return status.state === 'transferring' ?
      status.state + ':' + status.progress + ':' +
        Math.floor(status.bytes / 1048576) :
      status.state + ':' + status.progress;
  }
  function refreshActiveProgress() {
    // As on 13.20, a verified native acceptance replaces the mounted detail
    // with the existing confirmation view. Back then returns to the shelf.
    // A press marker alone can show Starting install, but cannot claim that
    // the console accepted the request or open the progress page.
    if (!stockMode || !lastNativeStatus || !req || !currentCache())
      return false;
    try {
      var service = navigationService();
      var route = service && typeof service.getCurrentRoute === 'function' &&
        Reflect.apply(service.getCurrentRoute, service, []);
      var link = linkText(route && route.params && route.params.link);
      if (!route || route.routeName !== 'StandaloneView' ||
          typeof route.key !== 'string' || !route.key ||
          route.key.length > 100 || link.slice(0, 9) !== 'EMS_VIEW:')
        return false;
      var product = detailIds[link.slice(9)] || '';
      if (!product)
        for (var id in allowed) if (allowed[id] &&
            link === 'EMS_VIEW:' + confirmationId(id)) {
          product = id; break;
        }
      if (!product || !allowed[product]) return false;
      var phase = progressPhase(product);
      if (!phase) return false;
      var progressLink = 'EMS_VIEW:' + confirmationId(product);
      var phaseRoute = product;
      var mounted = link === progressLink &&
        mountedProgressRoute === phaseRoute;
      if (mounted && mountedProgressPhase === phase) return true;
      // A mounted 10.20 Entity needs a route replace to redraw. Bound those
      // replacements while bytes arrive rapidly, but show state and queue
      // transitions immediately. The guard ignores React's changing key.
      var now = Date.now();
      if (mounted && lastNativeStatus.state === 'transferring' &&
          mountedProgressPhase.indexOf('transferring:') === 0 &&
          mountedProgressAtMs && now >= mountedProgressAtMs &&
          now - mountedProgressAtMs < 5000) return true;
      var refresh = root.KfcTen20NativeStockRefresh;
      if (!refresh || typeof refresh.refreshConfirmation !== 'function' ||
          !refresh.refreshConfirmation(product)) return false;
      var navigator = service.navigatorRef && service.navigatorRef.current;
      if (!navigator || typeof navigator.dispatch !== 'function') return false;
      var params = {link: progressLink, isInternalDeeplink: true};
      if (route.params.exitOnBack === true) params.exitOnBack = true;
      counts.progressAttempts++;
      var result = Reflect.apply(navigator.dispatch, navigator,
        [{type: 'Navigation/REPLACE', key: route.key,
          routeName: 'StandaloneView', params: params,
          immediate: true}]);
      if (result === false) return false;
      counts.progressSuccess++;
      mountedProgressRoute = phaseRoute;
      mountedProgressPhase = phase;
      mountedProgressAtMs = now;
      return true;
    } catch (_) { return false; }
  }
  function progressBack(product, value, model) {
    if (!stockMode || value !== 'EMS_VIEW:' + detailId(product) ||
        !object(model) || model.type !== 'COMPONENT' ||
        model.name !== 'SIMPLE-TEXT' ||
        model.testID !== 'COMPONENT:SIMPLE-TEXT:KFC confirmation-back')
      return false;
    var location = model.locationInfo;
    var view = location && location.view;
    var component = location && location.component;
    if (!object(view) || !object(component) ||
        view.id !== confirmationId(product) ||
        component.id !== roleId(product, 'confirmation-back') ||
        component.reportingName !== 'KFC confirmation-back' ||
        linkText(model.link) !== value ||
        linkText(component.link) !== value || !req) return false;
    try {
      var service = navigationService();
      var route = service && typeof service.getCurrentRoute === 'function' &&
        Reflect.apply(service.getCurrentRoute, service, []);
      var navigator = service && service.navigatorRef &&
        service.navigatorRef.current;
      if (!route || route.routeName !== 'StandaloneView' ||
          linkText(route.params && route.params.link) !==
            'EMS_VIEW:' + confirmationId(product) ||
          !navigator || typeof navigator.dispatch !== 'function')
        return false;
      if (Reflect.apply(navigator.dispatch, navigator,
          [{type: 'Navigation/BACK'}]) === false) return false;
      mountedProgressRoute = mountedProgressPhase = '';
      mountedProgressAtMs = 0;
      return true;
    } catch (_) { return false; }
  }
  function prepareStockRawDetail(view) {
    if (!stockMode || !owner || owner.client !== client || !view)
      return false;
    var product = detailIds[view.id];
    if (!product || !stockPassiveDetail(view, product)) return false;
    var kind = actionKind(product);
    if (!allowed || !allowed[product] || !readyReported || !kind) {
      prepared[product] = false;
      return true;
    }
    var cta = null;
    for (var i = 0; i < view.children.length; ++i)
      if (view.children[i].name === 'KFC install-cta')
        cta = view.children[i];
    if (!cta || !object(cta.telemetryData)) return false;
    var link = 'EMS_VIEW:' + confirmationId(product);
    cta.attributes.text = kind === 'queue_retry' ? 'Retry queue' :
      kind === 'install_retry' ? 'Retry install' :
      kind === 'queue' ? 'Add to queue' : 'Install';
    cta.attributes.isFocusable = true;
    cta.attributes.isButton = true;
    cta.attributes.link = link;
    cta.telemetryData.interactLink = link;
    prepared[product] = true;
    counts.details++;
    counts.stockPrepared++;
    return true;
  }
  function armShapeAndNativeConfirmation(options) {
    // This is only the native broker's epoch-bound arm material. The native
    // broker separately checks foreground, physical Cross, authenticated
    // catalog, helper state, and the fresh KFS2 device grant. The exact
    // 10.20 module/client relation is checked by attach() before any CTA.
    if (stopped || allowed || !object(options) ||
        options.shapeAndNativeConfirmationVerified !== true ||
        !HEX32.test(options.capability) ||
        !HEX16.test(options.epochHex) ||
        !Array.isArray(options.productIds) ||
        !options.productIds.length || options.productIds.length > 1000)
      return false;
    var map = Object.create(null);
    for (var i = 0; i < options.productIds.length; ++i) {
      var product = options.productIds[i];
      if (!PRODUCT.test(product) || map[product]) return false;
      map[product] = true;
    }
    allowed = map;
    capability = options.capability;
    epochHex = options.epochHex;
    emitReady();
    return true;
  }
  function setStatusNonce(value) {
    if (!allowed || !HEX32.test(value)) return false;
    nonce = value;
    counts.nativeState = 1;
    emitDiagnostic();
    return true;
  }
  function validNativeStatus(value) {
    if (!allowed || !object(value) || value.v !== 1 ||
        Object.keys(value).length !==
          (10 + (own(value, 'pressReceipt') ? 1 : 0) +
            (own(value, 'failedQueueItems') ? 1 : 0)) ||
        ['unavailable', 'ready', 'dispatching', 'accepted',
          'transferring', 'finalizing', 'completed', 'failed',
          'uncertain'].indexOf(value.state) < 0 ||
        typeof value.productId !== 'string' ||
        value.productId && !allowed[value.productId] ||
        !Number.isInteger(value.progress) || value.progress < 0 ||
        value.progress > 100 || !Number.isSafeInteger(value.bytes) ||
        value.bytes < 0 || !Number.isSafeInteger(value.total) ||
        value.total < value.bytes || typeof value.queueOpen !== 'boolean' ||
        !Array.isArray(value.queue) || value.queue.length > 64 ||
        !Array.isArray(value.completedProductIds) ||
        value.completedProductIds.length > 32 ||
        !Array.isArray(value.reinstallableProductIds) ||
        value.reinstallableProductIds.length > 32 ||
        own(value, 'failedQueueItems') &&
          (!Array.isArray(value.failedQueueItems) ||
           value.failedQueueItems.length > 16)) return false;
    var seen = Object.create(null), i, item;
    for (i = 0; i < value.queue.length; ++i) {
      item = value.queue[i];
      if (!object(item) || Object.keys(item).length !== 2 ||
          !allowed[item.productId] || item.position !== i + 1 ||
          seen[item.productId]) return false;
      seen[item.productId] = true;
    }
    seen = Object.create(null);
    for (i = 0; i < value.completedProductIds.length; ++i) {
      item = value.completedProductIds[i];
      if (!allowed[item] || seen[item]) return false;
      seen[item] = true;
    }
    var rearmed = Object.create(null);
    for (i = 0; i < value.reinstallableProductIds.length; ++i) {
      item = value.reinstallableProductIds[i];
      if (!allowed[item] || !seen[item] || rearmed[item]) return false;
      rearmed[item] = true;
    }
    if (own(value, 'failedQueueItems')) {
      var failed = Object.create(null);
      for (i = 0; i < value.failedQueueItems.length; ++i) {
        item = value.failedQueueItems[i];
        if (!object(item) || Object.keys(item).length !== 3 ||
            !HEX16.test(item.sequence) || !allowed[item.productId] ||
            !item.reason || ['account_changed',
              'native_state_changed', 'product_absent',
              'title_or_scene_changed', 'native_rejected'].indexOf(
                item.reason) < 0 || failed[item.sequence])
          return false;
        failed[item.sequence] = true;
      }
    }
    if (own(value, 'pressReceipt') && value.pressReceipt !== null) {
      var receipt = value.pressReceipt;
      if (!object(receipt) || Object.keys(receipt).length !== 2 ||
          !HEX16.test(receipt.sequence) ||
          ['queued', 'rejected'].indexOf(receipt.state) < 0)
        return false;
    }
    return true;
  }
  function applyNativeStatus(value) {
    // The nonce-bound 19182 reader supplies this parsed response. It remains
    // display data; native corroboration alone authorizes KFCQI.
    if (!nonce || !readyReported || !validNativeStatus(value)) {
      counts.nativeRejected++;
      emitDiagnostic();
      return false;
    }
    var account = root.__kfcStoreAccountStateV1;
    if (!object(account) || account.state !== 'signed_in') {
      root.__kfcStoreInstallStateV1 = {state: 'unavailable'};
      lastNativeStatus = null; lastNativeAt = 0;
      counts.nativeRejected++;
      counts.nativeState = 2;
      emitDiagnostic();
      refreshActiveDetail();
      return false;
    }
    var state = {state: value.state, productId: value.productId,
      progress: value.progress, bytes: value.bytes, total: value.total,
      queueOpen: value.queueOpen, queue: clone(value.queue),
      completedProductIds: value.completedProductIds.slice(),
      reinstallableProductIds: value.reinstallableProductIds.slice(),
      failedQueueItems: own(value, 'failedQueueItems') ?
        clone(value.failedQueueItems) : []};
    lastNativeStatus = clone(value);
    lastNativeAt = Date.now();
    if (value.state === 'ready') state.untilMs = lastNativeAt + 5000;
    var requested = pendingProduct;
    var accepted = !!requested &&
      (value.productId === requested &&
        ['accepted', 'transferring', 'finalizing', 'completed',
          'failed', 'uncertain'].indexOf(value.state) >= 0 ||
       queuePosition(value, requested) > 0);
    var receipt = value.pressReceipt;
    var receiptMatch = !!requested && object(receipt) &&
      receipt.sequence ===
        ('0000000000000000' + sequence.toString(16)).slice(-16);
    var rejected = receiptMatch && receipt.state === 'rejected';
    var failedPending = !!requested && pendingKind === 'queue' &&
      !!failedQueueItem(value, requested,
        ('0000000000000000' + sequence.toString(16)).slice(-16));
    if (requested && !pendingTimedOut && pendingSince > 0 &&
        lastNativeAt - pendingSince >= 30000)
      pendingTimedOut = true;
    if (accepted || rejected || failedPending) {
      pendingProduct = pendingKind = '';
      pendingSince = 0;
      pendingTimedOut = false;
      if (rejected || failedPending) state.rejectedProductId = requested;
    } else if (requested && pendingKind === 'queue') {
      state.pendingProductId = requested;
      state.pendingKind = 'queue';
      state.pendingPhase = pendingTimedOut ? 'checking' : 'submitting';
    } else if (requested && pendingKind === 'install') {
      // A stale ready sample from before this press cannot put Install back
      // on the screen while the native decision is still pending.
      state.state = pendingTimedOut ? 'uncertain' : 'dispatching';
      state.productId = requested;
      delete state.untilMs;
    }
    emitPressDiagnostic();
    root.__kfcStoreInstallStateV1 = state;
    counts.nativeAccepted++;
    counts.nativeState = value.state === 'ready' ? 3 : 2;
    if (refreshActiveProgress()) {
      var stockRefresh = root.KfcTen20NativeStockRefresh;
      if (stockRefresh && typeof stockRefresh.refresh === 'function')
        stockRefresh.refresh();
    } else refreshActiveDetail();
    emitDiagnostic();
    return true;
  }
  function uninstall() {
    if (client && selectShim && client.hooks &&
        client.hooks.onSelect === selectShim)
      try { client.hooks.onSelect = priorSelect; } catch (_) {}
    req = owner = client = current = priorSelect = selectShim = null;
    allowed = null; capability = epochHex = nonce = pendingProduct =
      pendingKind = '';
    pendingSince = 0;
    pendingTimedOut = false;
    lastNativeStatus = null; lastNativeAt = 0;
    rawDetails = Object.create(null); detailIds = Object.create(null);
    prepared = Object.create(null);
    mountedPhaseRoute = mountedPhase = '';
    mountedProgressRoute = mountedProgressPhase = '';
    mountedProgressAtMs = 0;
    readyReported = false; stopped = true;
    stockMode = dynamicNative = false;
    nativeBindings = null;
  }
  function status() {
    return {state: stopped ? 'stopped' : readyReported ? 'ready' :
      allowed ? 'armed' : client ? 'attached' : 'idle',
    epochHex: epochHex, statusNonceReady: !!nonce,
    pending: !!pendingProduct,
      attached: !!client, armed: !!allowed, ready: readyReported,
      cachedDetails: counts.details, presses: counts.presses,
      rejected: counts.rejected, cacheFailures: counts.cacheFailures,
      progressAttempts: counts.progressAttempts,
      progressSuccess: counts.progressSuccess};
  }
  return {attach: attach, setCurrentExperience: setCurrentExperience,
    refreshActiveDetail: refreshActiveDetail,
    prepareStockRawDetail: prepareStockRawDetail,
    armShapeAndNativeConfirmation: armShapeAndNativeConfirmation,
    setStatusNonce: setStatusNonce,
    applyNativeStatus: applyNativeStatus,
    uninstall: uninstall, status: status,
    detailViewId: detailId, confirmationViewId: confirmationId,
    installComponentId: componentId};
});
