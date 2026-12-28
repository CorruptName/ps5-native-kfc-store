/* Private 10.20 raw EMS card routes. The Store's own component and experience
 * factories turn these links into native focus/select navigation. Detail views
 * are display-only; package actions are deliberately absent. */
(function (root, makeApi) {
  'use strict';
  // A second Store RunScript can evaluate model stages in this JS realm.
  // Keep the API that owns the live client wrappers and cached view IDs.
  var api = root && root.KfcTen20NativeRoutes || makeApi(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KfcTen20NativeRoutes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var PRODUCT_ID = /^KF0000-KFCB00000_00-[A-F0-9]{16}$/;
  var ART = /^https?:\/\/[^\/?#@\s]+\/[^#@\s]*$/i;
  var MAX_PRODUCTS = 1000;
  var MAX_BINDINGS = 2500;
  var cachedClient = null, cachedExperience = null;
  var wrappedGetView = null, wrappedOpenLink = null;
  var wrappedSelect = null, wrappedHooks = null;
  var priorSelectDescriptor = null;
  var exactDetailIds = Object.create(null);
  var exactSearchIds = Object.create(null);
  var exactProductLinks = Object.create(null);
  var detailWaits = Object.create(null), activeDetailWaits = 0;
  var DETAIL_WAIT_STEP_MS = 250, DETAIL_WAIT_STEPS = 100;
  var bridgeCounts = { configured: 0, attached: 0, cacheReady: 0,
    knownCalls: 0, cachedReturns: 0, delegatedCalls: 0,
    cacheMisses: 0, searchRegistered: 0, productAttached: 0,
    productKnownCalls: 0, productRedirects: 0, productMisses: 0 };
  // Separate selection telemetry leaves the established cached-route status
  // fields unchanged. It never emits a link, ID, or account value.
  var selectCounts = { calls: 0, receiver: 0, product: 0, mapped: 0,
    ready: 0, redirected: 0, foreign: 0 };
  var waitCounts = { started: 0, resolved: 0, timeout: 0,
    aborted: 0, accountState: 0 };
  function traceBoundary(stage) {
    try {
      var trace = root.KfcTen20NativeLifecycleTrace;
      if (trace && typeof trace.mark === 'function') trace.mark(stage);
    } catch (_) {}
  }

  function increment(key) {
    if (bridgeCounts[key] < 99) {
      bridgeCounts[key] += 1;
      emitBridge();
    }
  }
  function emitBridge() {
    var values = [bridgeCounts.configured, bridgeCounts.attached,
      bridgeCounts.cacheReady, bridgeCounts.knownCalls,
      bridgeCounts.cachedReturns, bridgeCounts.delegatedCalls,
      bridgeCounts.cacheMisses, bridgeCounts.searchRegistered,
      bridgeCounts.productAttached, bridgeCounts.productKnownCalls,
      bridgeCounts.productRedirects, bridgeCounts.productMisses];
    var line = 'kfct20c|' + values.join('|');
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
      else if (root.console && typeof root.console.log === 'function')
        root.console.log(line);
    } catch (_) {}
  }
  function emitSelect() {
    var values = [1, selectCounts.calls, selectCounts.receiver,
      selectCounts.product, selectCounts.mapped, selectCounts.ready,
      selectCounts.redirected, selectCounts.foreign];
    var line = 'kfct20s|' + values.join('|');
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
      else if (root.console && typeof root.console.log === 'function')
        root.console.log(line);
    } catch (_) {}
  }
  function emitWait() {
    var values = [1, waitCounts.started, waitCounts.resolved,
      waitCounts.timeout, waitCounts.aborted, waitCounts.accountState];
    var line = 'kfct20w|' + values.join('|');
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
      else if (root.console && typeof root.console.log === 'function')
        root.console.log(line);
    } catch (_) {}
  }
  function countWait(key, accountState) {
    if (waitCounts[key] < 99) waitCounts[key] += 1;
    waitCounts.accountState = accountState;
    emitWait();
  }
  function accountCode() {
    try {
      var value = root.__kfcStoreAccountStateV1;
      return !object(value) ? 0 :
        value.state === 'signed_out' ? 1 :
        value.state === 'pending' ? 2 :
        value.state === 'signed_in' ? 3 :
        value.state === 'error' ? 4 : 0;
    } catch (_) { return 0; }
  }
  // A cache commit updates future getView calls, but the 10.20 StandaloneView
  // keeps its first Entity in component state. Resolve its first getView only
  // after a validated account status has been committed to the native cache.
  function postAccountEntity(id, refresh) {
    var state = accountCode();
    if (state < 1 || state > 3) return null;
    try {
      if (!refresh.refresh()) return null;
      var status = refresh.status();
      if (!object(status) || status.cacheReady !== 1 || status.stage !== 5 ||
          status.failure !== 0) return null;
      return cachedEntity(id);
    } catch (_) { return null; }
  }
  function waitForDetail(id, originalEntity, refresh) {
    if (detailWaits[id]) return detailWaits[id].promise;
    if (activeDetailWaits >= 4 ||
        typeof root.setTimeout !== 'function' ||
        typeof root.clearTimeout !== 'function' ||
        typeof root.Promise !== 'function') return null;
    var wait = {timer: null, steps: 0, resolve: null, promise: null};
    wait.promise = new root.Promise(function (resolve) {
      wait.resolve = resolve;
    });
    detailWaits[id] = wait;
    activeDetailWaits += 1;
    countWait('started', accountCode());
    function settle(kind, value) {
      if (detailWaits[id] !== wait) return;
      if (wait.timer !== null) root.clearTimeout(wait.timer);
      wait.timer = null;
      delete detailWaits[id];
      activeDetailWaits -= 1;
      countWait(kind, accountCode());
      wait.resolve(value);
    }
    wait.abort = function () {
      settle('aborted', cachedEntity(id) || originalEntity);
    };
    function tick() {
      wait.timer = null;
      if (detailWaits[id] !== wait) return;
      var fresh = postAccountEntity(id, refresh);
      if (fresh) { settle('resolved', fresh); return; }
      if (++wait.steps >= DETAIL_WAIT_STEPS) {
        settle('timeout', cachedEntity(id) || originalEntity);
        return;
      }
      wait.timer = root.setTimeout(tick, DETAIL_WAIT_STEP_MS);
    }
    wait.timer = root.setTimeout(tick, DETAIL_WAIT_STEP_MS);
    return wait.promise;
  }
  function observeSelect(receiver, product, mapped, ready, redirected) {
    var fields = ['calls', 'receiver', 'product', 'mapped', 'ready',
      'redirected', 'foreign'];
    var values = [true, receiver, product, mapped, ready, redirected,
      !product];
    var changed = false;
    for (var i = 0; i < fields.length; ++i)
      if (values[i] && selectCounts[fields[i]] < 99) {
        selectCounts[fields[i]] += 1;
        changed = true;
      }
    if (changed) emitSelect();
  }
  function cachedEntity(id) {
    if (!cachedExperience || !cachedExperience.cache ||
        typeof cachedExperience.cache.has !== 'function' ||
        typeof cachedExperience.cache.get !== 'function' ||
        !cachedExperience.cache.has(id)) return null;
    var entity = cachedExperience.cache.get(id);
    return object(entity) && entity.id === id &&
      entity.type === 'STORE_STANDARD_VIEW' &&
      entity.entityType === 'VIEW' ? entity : null;
  }
  function armCachedViews(client, detailIds) {
    if (cachedClient || !object(client) ||
        typeof client.getView !== 'function' ||
        Object.prototype.hasOwnProperty.call(client, 'getView') ||
        !Object.isExtensible(client) ||
        !root.Promise || typeof root.Promise.resolve !== 'function' ||
        !root.Reflect || typeof root.Reflect.apply !== 'function' ||
        !Array.isArray(detailIds) || !detailIds.length ||
        detailIds.length > MAX_PRODUCTS) return false;
    var ids = Object.create(null);
    for (var i = 0; i < detailIds.length; ++i) {
      var id = detailIds[i];
      if (typeof id !== 'string' || !ID.test(id) || ids[id]) return false;
      ids[id] = true;
    }
    var prior = client.getView;
    var wrapper = function (id) {
      var exactDetail = this === client && arguments.length === 1 &&
        typeof id === 'string' && !!exactDetailIds[id];
      if (exactDetail) traceBoundary(7);
      if (this === client && arguments.length === 1 &&
          typeof id === 'string' &&
          (exactDetailIds[id] || exactSearchIds[id])) {
        increment('knownCalls');
        var entity = cachedEntity(id);
        if (entity) {
          increment('cachedReturns');
          if (exactDetailIds[id]) {
            var refresh = null;
            try { refresh = root.KfcTen20NativeStockRefresh; } catch (_) {}
            if (refresh && typeof refresh.refresh === 'function' &&
                typeof refresh.status === 'function') {
              var fresh = postAccountEntity(id, refresh);
              if (fresh) {
                var freshPromise = root.Promise.resolve(fresh);
                traceBoundary(8);
                return freshPromise;
              }
              var pending = waitForDetail(id, entity, refresh);
              if (pending) {
                traceBoundary(8);
                return pending;
              }
            }
          }
          var cachedPromise = root.Promise.resolve(entity);
          if (exactDetail) traceBoundary(8);
          return cachedPromise;
        }
        increment('cacheMisses');
      }
      increment('delegatedCalls');
      var delegated = root.Reflect.apply(prior, this, arguments);
      if (exactDetail) traceBoundary(8);
      return delegated;
    };
    try {
      Object.defineProperty(client, 'getView', {value: wrapper,
        writable: true, configurable: true});
      if (client.getView !== wrapper) return false;
    } catch (_) { return false; }
    exactDetailIds = ids;
    cachedClient = client;
    wrappedGetView = wrapper;
    bridgeCounts.configured = Math.min(99, detailIds.length);
    bridgeCounts.attached = 1;
    emitBridge();
    return true;
  }
  function armProductLinks(client, productToDetail) {
    if (client !== cachedClient || bridgeCounts.productAttached ||
        typeof client.openLink !== 'function' ||
        Object.prototype.hasOwnProperty.call(client, 'openLink') ||
        !object(client.hooks) ||
        typeof client.hooks.onSelect !== 'function' ||
        !object(productToDetail)) return false;
    var hooks = client.hooks;
    var ownSelect = Object.getOwnPropertyDescriptor(hooks, 'onSelect');
    if (ownSelect ? (!ownSelect.configurable ||
        typeof ownSelect.value !== 'function') :
        !Object.isExtensible(hooks)) return false;
    var products = Object.keys(productToDetail);
    if (!products.length || products.length > MAX_PRODUCTS) return false;
    var links = Object.create(null);
    for (var i = 0; i < products.length; ++i) {
      var productId = products[i], detailId = productToDetail[productId];
      if (!PRODUCT_ID.test(productId) || typeof detailId !== 'string' ||
          !exactDetailIds[detailId]) return false;
      links[productId] = detailId;
    }
    var prior = client.openLink;
    var priorSelect = hooks.onSelect;
    function redirect(link, args, delegate, receiver) {
      if (object(link) && link.type === 'PRODUCT' &&
          typeof link.id === 'string' && links[link.id]) {
        increment('productKnownCalls');
        var detailId = links[link.id];
        if (cachedEntity(detailId)) {
          increment('productRedirects');
          args[0] = {type: 'EMS_VIEW', id: detailId,
            args: Array.isArray(link.args) ? link.args : []};
          return root.Reflect.apply(delegate, receiver, args);
        }
        increment('productMisses');
      }
      return root.Reflect.apply(delegate, receiver, args);
    }
    var wrapper = function (link) {
      if (wrappedOpenLink === wrapper && this === client &&
          object(link) && link.type === 'PRODUCT' &&
          typeof link.id === 'string' && links[link.id]) {
        return redirect(link, Array.prototype.slice.call(arguments),
          prior, this);
      }
      return root.Reflect.apply(prior, this, arguments);
    };
    // 10.20 product tiles call context.onSelect -> hooks.onSelect directly.
    // The native PRODUCT SELECT hook opens gamehubLink; the EMS_VIEW SELECT
    // hook opens the already seeded Store detail view. onSelect is a getter
    // on the native Hooks prototype, so shadow it on this instance.
    var selectWrapper = function (link) {
      if (wrappedSelect !== selectWrapper && this === hooks &&
          hooks.onSelect === selectWrapper) {
        try {
          if (ownSelect) Object.defineProperty(hooks, 'onSelect', ownSelect);
          else delete hooks.onSelect;
        } catch (_) {}
      }
      if (wrappedSelect === selectWrapper) {
        var receiver = this === hooks;
        var product = object(link) && link.type === 'PRODUCT';
        var mapped = product && typeof link.id === 'string' &&
          !!links[link.id];
        var ready = mapped && !!cachedEntity(links[link.id]);
        observeSelect(receiver, product, mapped, ready, ready);
        if (mapped)
          return redirect(link, Array.prototype.slice.call(arguments),
            priorSelect, this);
      }
      return root.Reflect.apply(priorSelect, this, arguments);
    };
    try {
      Object.defineProperty(client, 'openLink', {value: wrapper,
        writable: true, configurable: true});
      if (client.openLink !== wrapper) return false;
      Object.defineProperty(hooks, 'onSelect', {value: selectWrapper,
        writable: true, configurable: true});
      if (hooks.onSelect !== selectWrapper) throw new Error('select wrapper');
    } catch (_) {
      try {
        if (hooks.onSelect === selectWrapper) {
          if (ownSelect) Object.defineProperty(hooks, 'onSelect', ownSelect);
          else delete hooks.onSelect;
        }
        if (client.openLink === wrapper) delete client.openLink;
      } catch (_) {}
      return false;
    }
    exactProductLinks = links;
    wrappedOpenLink = wrapper;
    wrappedSelect = selectWrapper;
    wrappedHooks = hooks;
    priorSelectDescriptor = ownSelect || null;
    bridgeCounts.productAttached = 1;
    emitBridge();
    emitSelect();
    return true;
  }
  function setNativeCache(current) {
    if (!cachedClient || !object(current) || !object(current.cache) ||
        typeof current.cache.has !== 'function' ||
        typeof current.cache.get !== 'function') return false;
    var ids = Object.keys(exactDetailIds);
    for (var i = 0; i < ids.length; ++i) {
      if (!current.cache.has(ids[i])) return false;
      var entity = current.cache.get(ids[i]);
      if (!object(entity) || entity.id !== ids[i] ||
          entity.type !== 'STORE_STANDARD_VIEW' ||
          entity.entityType !== 'VIEW') return false;
    }
    cachedExperience = current;
    bridgeCounts.cacheReady = 1;
    emitBridge();
    return true;
  }
  function searchViewId(id) {
    if (typeof id !== 'string' ||
        !/^cafe1022-0000-5000-8000-[0-9a-f]{12}$/.test(id)) return false;
    var number = Number.parseInt(id.slice(-12), 16);
    return number >= 1048577 && number <= 1048701;
  }
  function registerSearchViews(ids) {
    if (!cachedClient || !cachedExperience || !Array.isArray(ids) ||
        !ids.length || ids.length > 125) return false;
    for (var i = 0; i < ids.length; ++i)
      if (!searchViewId(ids[i]) || !cachedEntity(ids[i])) return false;
    for (i = 0; i < ids.length; ++i) exactSearchIds[ids[i]] = true;
    bridgeCounts.searchRegistered = Math.min(99,
      Object.keys(exactSearchIds).length);
    emitBridge();
    return true;
  }
  function bridgeStatus() {
    return {configured: bridgeCounts.configured,
      attached: bridgeCounts.attached,
      cacheReady: bridgeCounts.cacheReady,
      knownCalls: bridgeCounts.knownCalls,
      cachedReturns: bridgeCounts.cachedReturns,
      delegatedCalls: bridgeCounts.delegatedCalls,
      cacheMisses: bridgeCounts.cacheMisses,
      searchRegistered: bridgeCounts.searchRegistered,
      productAttached: bridgeCounts.productAttached,
      productKnownCalls: bridgeCounts.productKnownCalls,
      productRedirects: bridgeCounts.productRedirects,
      productMisses: bridgeCounts.productMisses};
  }
  function stopBridges() {
    var client = cachedClient;
    var waiting = Object.keys(detailWaits);
    for (var i = 0; i < waiting.length; ++i)
      detailWaits[waiting[i]].abort();
    // Clear authorization first. If another wrapper has since captured ours,
    // its calls can only delegate to the original native implementation.
    cachedExperience = null;
    exactDetailIds = Object.create(null);
    exactSearchIds = Object.create(null);
    exactProductLinks = Object.create(null);
    var restored = true;
    try {
      if (client && wrappedOpenLink) {
        if (client.openLink === wrappedOpenLink)
          restored = delete client.openLink && restored;
        else restored = false;
      }
      if (wrappedHooks && wrappedSelect) {
        if (wrappedHooks.onSelect === wrappedSelect) {
          if (priorSelectDescriptor)
            Object.defineProperty(wrappedHooks, 'onSelect',
              priorSelectDescriptor);
          else restored = delete wrappedHooks.onSelect && restored;
        } else restored = false;
      }
      if (client && wrappedGetView) {
        if (client.getView === wrappedGetView)
          restored = delete client.getView && restored;
        else restored = false;
      }
    } catch (_) { restored = false; }
    cachedClient = null;
    wrappedGetView = null;
    wrappedOpenLink = null;
    wrappedSelect = null;
    wrappedHooks = null;
    priorSelectDescriptor = null;
    bridgeCounts.configured = 0;
    bridgeCounts.attached = 0;
    bridgeCounts.cacheReady = 0;
    bridgeCounts.searchRegistered = 0;
    bridgeCounts.productAttached = 0;
    emitBridge();
    return restored;
  }

  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function id(kind, index) {
    var number = (kind * 256 + index + 1).toString(16);
    return 'cafe1021-0000-5000-8000-' +
      ('000000000000' + number).slice(-12);
  }
  function detailViewId(productId) {
    if (!PRODUCT_ID.test(productId))
      throw new TypeError('synthetic product ID required');
    var suffix = productId.slice(-16).toLowerCase();
    return suffix.slice(0, 8) + '-' + suffix.slice(8, 12) +
      '-8' + suffix.slice(12, 15) + '-8' + suffix.slice(15) +
      '00-4b4643444554';
  }
  function safeArt(product) {
    var images = product && product.media && product.media.images;
    if (!Array.isArray(images) || !images.length) return null;
    var image = null;
    for (var i = 0; i < images.length; ++i)
      if (images[i] && images[i].type === 'GAMEHUB_COVER_ART') {
        image = images[i]; break;
      }
    if (!image) image = images[0];
    return image && typeof image.url === 'string' &&
      image.url.length <= 2000 && ART.test(image.url) ? image.url : null;
  }
  function rawComponent(kind, index, type, x, y, width, height, attrs) {
    var componentId = id(kind, index) + '-001-en-GB';
    return {
      id: componentId, name: 'KFC ' + type,
      componentType: type, zoneId: id(kind + 100, index),
      offsetX: x, offsetY: y, offsetZ: 2,
      width: width, height: height, attributes: attrs,
      telemetryData: { emsComponentId: componentId,
        emsZoneId: id(kind + 100, index) },
      criteriaGroups: { text: '' }
    };
  }
  function detailView(product, index) {
    var viewId = detailViewId(product.id);
    var cover = safeArt(product);
    if (!cover || typeof product.name !== 'string' ||
        !product.name.length || product.name.length > 200)
      throw new TypeError('displayable product required');
    var kindLabel = product.packageKind === 'base' ? 'Base game' :
      product.packageKind === 'update' ? 'Update' : 'DLC';
    return {
      id: viewId, type: 'STORE_STANDARD_VIEW', entityType: 'VIEW',
      blueprintId: id(74, index),
      attributes: { width: 1920, height: 820, offsetX: 0,
        offsetY: 0, offsetZ: 0, reportingName: 'KFC package details',
        fixedExperience: false, fixedVC: false },
      extendedAttributes: { pixelDensity: 2 },
      children: [
        rawComponent(71, index, 'IMAGE', 172, 116, 350, 350, {
          imageUrl: cover, altText: product.name, isFocusable: false,
          reportingName: 'KFC detail cover',
          sendAnalyticsImpression: false
        }),
        rawComponent(72, index, 'SIMPLE-TEXT', 560, 116, 1120, 92, {
          text: product.name, isFocusable: false, isButton: false,
          fontSize: 'SizeLarge', reportingName: 'KFC detail title',
          sendAnalyticsImpression: false
        }),
        rawComponent(73, index, 'SIMPLE-TEXT', 560, 226, 1120, 56, {
          text: kindLabel, isFocusable: false, isButton: false,
          fontSize: 'SizeNormal', reportingName: 'KFC detail kind',
          sendAnalyticsImpression: false
        })
      ],
      hasExperiment: false,
      telemetryData: { emsViewId: viewId },
      criteriaGroups: { text: '' }
    };
  }
  function catalogMap(storeSafe) {
    if (!object(storeSafe) || !Array.isArray(storeSafe.categoryPages))
      throw new TypeError('bounded Store catalog required');
    var products = Object.create(null);
    var seen = 0;
    for (var p = 0; p < storeSafe.categoryPages.length; ++p) {
      var page = storeSafe.categoryPages[p];
      if (!page || !Array.isArray(page.products)) continue;
      for (var q = 0; q < page.products.length; ++q) {
        var item = page.products[q];
        if (!object(item) || !PRODUCT_ID.test(item.id) ||
            typeof item.name !== 'string' || !item.name.length ||
            item.name.length > 200 || !safeArt(item) ||
            ['base', 'update', 'dlc'].indexOf(item.packageKind) < 0)
          continue;
        if (products[item.id]) {
          if (products[item.id].name !== item.name ||
              products[item.id].packageKind !== item.packageKind)
            throw new TypeError('conflicting catalog product');
        } else {
          if (++seen > MAX_PRODUCTS) throw new TypeError('catalog too large');
          products[item.id] = item;
        }
      }
    }
    return products;
  }
  function componentMap(view) {
    var found = Object.create(null);
    var pending = [view], visited = 0;
    while (pending.length) {
      if (++visited > 4096) throw new TypeError('too many components');
      var item = pending.pop();
      if (!object(item)) continue;
      if (typeof item.id === 'string') {
        if (found[item.id]) throw new TypeError('duplicate component ID');
        found[item.id] = item;
      }
      var lists = ['children', 'tiles', 'backgrounds', 'previews'];
      for (var l = 0; l < lists.length; ++l) {
        var children = item[lists[l]];
        if (children === undefined) continue;
        if (!Array.isArray(children))
          throw new TypeError('malformed component collection');
        for (var c = 0; c < children.length; ++c)
          pending.push(children[c]);
      }
    }
    return found;
  }
  function actionFreeDetail(view) {
    var pending = [view], visited = 0;
    while (pending.length) {
      var item = pending.pop();
      if (!item || typeof item !== 'object') continue;
      if (++visited > 64) return false;
      var keys = Object.keys(item);
      for (var i = 0; i < keys.length; ++i) {
        var key = keys[i];
        if (key === 'action' || key === 'route' || key === 'link' ||
            key === 'interactLink' ||
            ((key === 'isFocusable' || key === 'isButton' ||
              key === 'sendAnalyticsImpression') && item[key] === true))
          return false;
        pending.push(item[key]);
      }
    }
    return true;
  }
  function decorate(rawExperience, cardBindings, storeSafe) {
    if (!object(rawExperience) || !Array.isArray(rawExperience.views) ||
        !Array.isArray(cardBindings) || !cardBindings.length ||
        cardBindings.length > MAX_BINDINGS)
      throw new TypeError('bounded raw experience and bindings required');
    var experience = clone(rawExperience);
    var products = catalogMap(storeSafe);
    var views = Object.create(null), components = Object.create(null);
    for (var v = 0; v < experience.views.length; ++v) {
      var view = experience.views[v];
      if (!object(view) || !ID.test(view.id) || views[view.id])
        throw new TypeError('invalid or duplicate view');
      views[view.id] = view;
    }
    // Search can open any catalog product, including products shown through a
    // native STRAND rather than an explicit IMAGE binding.
    var unique = Object.create(null), routeKeys = Object.create(null);
    var catalogIds = Object.keys(products);
    for (var u = 0; u < catalogIds.length; ++u)
      unique[catalogIds[u]] = products[catalogIds[u]];
    for (var b = 0; b < cardBindings.length; ++b) {
      var binding = cardBindings[b];
      if (!object(binding) || !ID.test(binding.viewId) ||
          typeof binding.componentId !== 'string' ||
          !PRODUCT_ID.test(binding.productId) ||
          !views[binding.viewId] || !products[binding.productId])
        throw new TypeError('binding does not resolve');
      var routeKey = binding.viewId + '/' + binding.componentId;
      if (routeKeys[routeKey]) throw new TypeError('duplicate card binding');
      routeKeys[routeKey] = true;
      if (!components[binding.viewId])
        components[binding.viewId] = componentMap(views[binding.viewId]);
      var card = components[binding.viewId][binding.componentId];
      if (!object(card) || card.componentType !== 'IMAGE' ||
          !object(card.attributes) ||
          card.attributes.link !== undefined ||
          card.attributes.action !== undefined ||
          card.link !== undefined || card.action !== undefined ||
          card.attributes.isFocusable === true ||
          card.telemetryData && card.telemetryData.interactLink !== undefined)
        throw new TypeError('bound card is not passive IMAGE');
    }
    var productIds = Object.keys(unique).sort();
    if (productIds.length > MAX_PRODUCTS)
      throw new TypeError('too many detail views');
    var detailIds = Object.create(null);
    for (var d = 0; d < productIds.length; ++d) {
      var detail = detailView(unique[productIds[d]], d);
      if (views[detail.id] || !actionFreeDetail(detail))
        throw new TypeError('invalid detail view');
      detailIds[productIds[d]] = detail.id;
      experience.views.push(detail);
    }
    var focusedViews = Object.create(null), routes = [];
    for (var r = 0; r < cardBindings.length; ++r) {
      var target = cardBindings[r];
      var node = components[target.viewId][target.componentId];
      var link = 'EMS_VIEW:' + detailIds[target.productId];
      node.attributes.isFocusable = true;
      node.attributes.link = link;
      node.attributes.sendAnalyticsImpression = false;
      if (!focusedViews[target.viewId]) {
        node.attributes.defaultFocus = 1;
        focusedViews[target.viewId] = true;
      }
      if (!object(node.telemetryData)) node.telemetryData = {};
      node.telemetryData.interactLink = link;
      routes.push({ viewId: target.viewId,
        componentId: target.componentId,
        productId: target.productId,
        detailId: detailIds[target.productId],
        packageKind: products[target.productId].packageKind });
    }
    return { rawExperience: experience, routes: routes };
  }

  return { decorate: decorate, detailViewId: detailViewId,
    armCachedViews: armCachedViews, setNativeCache: setNativeCache,
    registerSearchViews: registerSearchViews,
    armProductLinks: armProductLinks, bridgeStatus: bridgeStatus,
    stopBridges: stopBridges };
});
