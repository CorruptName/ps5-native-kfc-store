/* Refresh only the seeded 10.20 native detail and Cart entities after public
 * account/queue status changes. The native experience and navigation stay put.
 * An explicitly opted-in native Install observer may decorate a verified
 * passive stock detail after this module has rebuilt it. */
(function (root) {
  'use strict';
  if (!root || root.KfcTen20NativeStockRefresh) return;
  var overlay = root.KfcFullOverlay;
  var CART = '4b464355-544c-8000-8003-4b464355544c';
  var ACCOUNT = {
    sign_in: 'cafe1024-0000-5000-8000-000000000002',
    register: 'cafe1024-0000-5000-8000-000000000003',
    sign_out: 'cafe1024-0000-5000-8000-000000000001'
  };
  var req = null, client = null, current = null, storeSafe = null;
  var modules = null;
  var built = null, lastState = '';
  var lastCheckingRouteKey = '';
  var counts = {attached: 0, cacheReady: 0, refreshes: 0,
    unchanged: 0, rejected: 0, stage: 0, failure: 0,
    progressRefreshes: 0};
  function traceBoundary(stage) {
    try {
      var trace = root.KfcTen20NativeLifecycleTrace;
      if (trace && typeof trace.mark === 'function') trace.mark(stage);
    } catch (_) {}
  }
  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }
  function text(value, limit) {
    try {
      var result = JSON.stringify(value === undefined ? null : value);
      return typeof result === 'string' && result.length <= limit ?
        result : '';
    } catch (_) { return ''; }
  }
  function signature() {
    var account = text(root.__kfcStoreAccountStateV1, 2048);
    var queue = text(root.__kfcStoreQueueStateV1, 16384);
    var install = text(root.__kfcStoreInstallStateV1, 8192);
    return account && queue && install ? account + '|' + queue + '|' +
      install : '';
  }
  function action(view, name, target) {
    var found = 0;
    for (var i = 0; i < view.children.length; ++i) {
      var child = view.children[i];
      if (!child || child.name !== name) continue;
      if (++found !== 1 || !object(child.attributes) ||
          child.attributes.isFocusable !== true ||
          child.attributes.isButton !== true ||
          typeof child.attributes.link !== 'string' ||
          child.attributes.link.slice(0, 13) !== 'EMS_CATEGORY:')
        return false;
      var link = 'EMS_VIEW:' + target;
      child.attributes.link = link;
      if (!object(child.telemetryData)) return false;
      child.telemetryData.interactLink = link;
    }
    return found <= 1;
  }
  function rewriteAccountActions(view) {
    return action(view, 'KFC_STORE_SIGN_IN', ACCOUNT.sign_in) &&
      action(view, 'KFC store-register', ACCOUNT.register) &&
      action(view, 'KFC store-sign-out', ACCOUNT.sign_out);
  }
  function ensureInitialInstallChecking() {
    if (root.__kfcTen20NativeInstallCandidateV1 !== true ||
        !root.__kfcStoreAccountStateV1 ||
        root.__kfcStoreAccountStateV1.state !== 'signed_in') return;
    var state = root.__kfcStoreInstallStateV1;
    if (state && state.state !== 'checking_availability') return;
    var now = Date.now();
    var started = root.__kfcTen20InitialInstallAvailabilityMsV1;
    if (typeof started !== 'number' || !isFinite(started) ||
        started <= 0 || started > now) {
      started = now;
      root.__kfcTen20InitialInstallAvailabilityMsV1 = started;
    }
    var elapsed = now - started;
    root.__kfcStoreInstallStateV1 = {state:
      elapsed >= 0 && elapsed < 15000 ?
        'checking_availability' : 'unavailable'};
  }
  function updateInstallCopy(view) {
    if (root.__kfcTen20NativeInstallCandidateV1 !== true ||
        !root.__kfcStoreAccountStateV1 ||
        root.__kfcStoreAccountStateV1.state !== 'signed_in') return true;
    var cta = null, message = null;
    for (var i = 0; i < view.children.length; ++i) {
      var child = view.children[i];
      if (child.name === 'KFC install-cta') cta = child;
      if (child.name === 'KFC account-status-1') message = child;
    }
    if (!cta || !message || !object(cta.attributes) ||
        !object(message.attributes) ||
        typeof cta.attributes.text !== 'string' ||
        message.attributes.text !==
          'Installing from this Store is unavailable right now.')
      return false;
    if (cta.attributes.isButton === true &&
        cta.attributes.isFocusable === true &&
        (cta.attributes.text === 'Install' ||
         cta.attributes.text === 'Add to queue' ||
         cta.attributes.text === 'Retry queue' ||
         cta.attributes.text === 'Retry install')) {
      message.attributes.text = cta.attributes.text === 'Retry queue' ||
        cta.attributes.text === 'Retry install' ?
        'An earlier queued attempt failed. Check console status before retrying.' :
        cta.attributes.text === 'Add to queue' ?
        'Another package is installing. Add this one to the queue.' :
        'Ready to install from this Store page.';
      return true;
    }
    if (cta.attributes.isButton !== false ||
        cta.attributes.isFocusable !== false ||
        cta.attributes.text !== 'Install unavailable') return false;
    var state = root.__kfcStoreInstallStateV1;
    if (!object(state)) return true;
    if (state.state === 'checking_availability') {
      cta.attributes.text = 'Checking availability';
      message.attributes.text = 'Checking this console for install access...';
      return true;
    }
    var product = null;
    for (var known in built.productDetails)
      if (built.productDetails[known] === view.id) { product = known; break; }
    if (!product) return false;
    if (state.pendingProductId === product &&
        state.pendingKind === 'queue') {
      cta.attributes.text = state.pendingPhase === 'checking' ?
        'Checking queue status' : 'Adding to queue';
      message.attributes.text = 'Waiting for the console to confirm this queue request.';
      return true;
    }
    if (Array.isArray(state.queue))
      for (var qi = 0; qi < state.queue.length; ++qi)
        if (state.queue[qi] && state.queue[qi].productId === product &&
            Number.isInteger(state.queue[qi].position) &&
            state.queue[qi].position >= 1 && state.queue[qi].position <= 64) {
          cta.attributes.text = 'Queued #' + state.queue[qi].position;
          message.attributes.text = 'The console accepted this package into the install queue.';
          return true;
        }
    var active = typeof state.productId === 'string' &&
      /^KF0000-KFCB00000_00-[0-9A-F]{16}$/.test(state.productId) &&
      typeof overlay.detailViewId === 'function' &&
      overlay.detailViewId(state.productId) === view.id;
    var copies = {
      checking: ['Checking install status',
        'Checking the console response. Do not press Install again.'],
      dispatching: ['Starting install',
        'The console is preparing this package.'],
      accepted: ['Installing',
        'Install request accepted by the console.'],
      transferring: ['Installing',
        'Package transfer is in progress.'],
      finalizing: ['Finishing install',
        'Package transfer complete. Waiting for console completion.'],
      completed: ['Installed',
        'Installation completed on this console.'],
      failed: ['Install failed',
        'Install failed. Review the console status before retrying.'],
      uncertain: ['Check installation',
        'Check the console download queue before retrying.']
    };
    var copy = active &&
      Object.prototype.hasOwnProperty.call(copies, state.state) ?
      copies[state.state] : null;
    if (copy) {
      cta.attributes.text = copy[0];
      message.attributes.text = copy[1];
      return true;
    }
    if (Array.isArray(state.failedQueueItems))
      for (var fi = state.failedQueueItems.length - 1; fi >= 0; --fi)
        if (state.failedQueueItems[fi] &&
            state.failedQueueItems[fi].productId === product) {
          cta.attributes.text = 'Queue failed';
          message.attributes.text =
            'The queued package could not start. Check Downloads/Uploads before retrying.';
          return true;
        }
    return true;
  }
  function cachedNavigationService() {
    if (!req || !req.c) return null;
    if (root.__kfcNativeDynamicCandidateV1 !== true) {
      if (req.s !== 600 || !Array.isArray(req.m) ||
          req.m.length !== 1778 || !req.c[82] || req.c[82].i !== 82)
        return null;
      return req.c[82].exports &&
        req.c[82].exports.NavigationService || null;
    }
    // A late-mounted navigation export can appear after the first detail
    // render. Inspect only the Store's existing module cache and refuse
    // multiple structural matches; never require an unknown module.
    var keys = Object.keys(req.c), match = null;
    if (keys.length > 4096 || !modules || !req.c[modules.owner] ||
        !req.c[modules.owner].exports ||
        req.c[modules.owner].exports.client !== client) return null;
    for (var i = 0; i < keys.length; ++i) {
      var key = keys[i];
      if (!/^(0|[1-9][0-9]{0,3})$/.test(key)) continue;
      var id = Number(key), module = req.c[key];
      if (id >= req.m.length || !module || module.i !== id ||
          !module.exports) continue;
      // The Store can re-export NavigationService through an accessor while
      // its cached implementation is a direct default export. Do not read
      // accessors or execute a module during passive discovery.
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
        if (moduleMatch && moduleMatch !== service) return null;
        moduleMatch = service;
      }
      if (!moduleMatch) continue;
      if (match) return null;
      match = moduleMatch;
    }
    return match;
  }
  function refreshMountedCheckingDetail() {
    // A detail opened before the first account/Install status retains its
    // mounted Entity after the cache is rebuilt. Refresh that one exact
    // Store detail when its disabled checking copy first becomes available.
    var state = root.__kfcStoreInstallStateV1;
    if (root.__kfcTen20NativeInstallCandidateV1 !== true ||
        !state || state.state !== 'checking_availability' ||
        !root.__kfcStoreAccountStateV1 ||
        root.__kfcStoreAccountStateV1.state !== 'signed_in') {
      lastCheckingRouteKey = '';
      return;
    }
    if (!req) return;
    try {
      var service = cachedNavigationService();
      if (!service || typeof service.getCurrentRoute !== 'function' ||
          !service.navigatorRef || !service.navigatorRef.current ||
          typeof service.navigatorRef.current.dispatch !== 'function') return;
      var route = Reflect.apply(service.getCurrentRoute, service, []);
      var link = route && route.params && route.params.link;
      var id = typeof link === 'string' && link.slice(0, 9) === 'EMS_VIEW:' ?
        link.slice(9) : object(link) && link.type === 'EMS_VIEW' &&
        typeof link.id === 'string' ? link.id : '';
      if (!route || route.routeName !== 'StandaloneView' ||
          typeof route.key !== 'string' || !route.key.length ||
          route.key.length > 100 || built.detailIds.indexOf(id) < 0 ||
          (built.initialInstallChecking && counts.refreshes === 1) ||
          lastCheckingRouteKey === route.key) return;
      lastCheckingRouteKey = route.key;
      Reflect.apply(service.navigatorRef.current.dispatch,
        service.navigatorRef.current, [{type: 'Navigation/REPLACE',
          key: route.key, routeName: 'StandaloneView',
          params: route.params, immediate: true}]);
    } catch (_) { /* A failed display refresh cannot enable Install. */ }
  }
  function rawViews() {
    if (!overlay || typeof overlay.buildDetailViews !== 'function' ||
        typeof overlay.buildUtilityViews !== 'function' ||
        !object(built) || !object(built.refreshInputs)) return null;
    var input = built.refreshInputs, details;
    if (typeof input.browseCategoryId !== 'string' ||
        typeof input.utilityCategoryId !== 'string' ||
        !Array.isArray(input.categoryResponses) ||
        input.categoryResponses.length < 1 ||
        input.categoryResponses.length > 100 ||
        !Array.isArray(built.detailIds) ||
        built.detailIds.length < 1 || built.detailIds.length > 1000)
      return null;
    // Account status is still live during this synchronous build. Clear only
    // the install display state so no stale local status can create an Install
    // action on a firmware whose foreground predicate is not verified.
    var previousInstall = root.__kfcStoreInstallStateV1;
    try {
      root.__kfcStoreInstallStateV1 = {state: 'unavailable'};
      details = overlay.buildDetailViews(storeSafe, {},
        input.browseCategoryId);
    } finally {
      if (previousInstall === undefined)
        delete root.__kfcStoreInstallStateV1;
      else root.__kfcStoreInstallStateV1 = previousInstall;
    }
    if (!details || !Array.isArray(details.views) ||
        details.views.length !== built.detailIds.length) return null;
    var known = Object.create(null), views = [];
    for (var d = 0; d < built.detailIds.length; ++d)
      known[built.detailIds[d]] = true;
    for (d = 0; d < details.views.length; ++d) {
      var view = details.views[d];
      if (!object(view) || !known[view.id] ||
          view.type !== 'STORE_STANDARD_VIEW' ||
          !Array.isArray(view.children) ||
          !rewriteAccountActions(view)) return null;
      for (var c = 0; c < view.children.length; ++c) {
        var child = view.children[c];
        if (child && child.name === 'KFC install-cta' &&
            child.attributes &&
            (child.attributes.isFocusable || child.attributes.isButton ||
             child.attributes.link)) return null;
      }
      if (root.__kfcTen20NativeInstallCandidateV1 === true) {
        var install = root.KfcTen20NativeInstall;
        if (install && typeof install.status === 'function' &&
            install.status().attached &&
            (typeof install.prepareStockRawDetail !== 'function' ||
             !install.prepareStockRawDetail(view))) return null;
        if (!updateInstallCopy(view)) return null;
      }
      views.push(view);
    }
    var utility = overlay.buildUtilityViews(input.utilityCategoryId,
      input.categoryResponses, storeSafe, input.browsePools);
    if (!Array.isArray(utility)) return null;
    var cart = null;
    for (var u = 0; u < utility.length; ++u)
      if (utility[u] && utility[u].id === CART) {
        if (cart) return null;
        cart = utility[u];
      }
    if (!cart || cart.type !== 'STORE_STANDARD_VIEW' ||
        !Array.isArray(cart.children)) return null;
    views.push(cart);
    return views;
  }
  function refresh() {
    if (!req || !client || !current || !storeSafe || !built ||
        !modules || !req.c || !req.c[modules.owner] ||
        req.c[modules.owner].exports.client !== client ||
        !current.cache || typeof current.cache.has !== 'function' ||
        typeof current.cache.set !== 'function') {
      counts.failure = 1; counts.rejected++; return false;
    }
    ensureInitialInstallChecking();
    var nextState = signature();
    if (!nextState) {
      counts.failure = 2; counts.rejected++; return false;
    }
    if (nextState === lastState) { counts.unchanged++; return true; }
    traceBoundary(5);
    counts.stage = 3; counts.failure = 0;
    try {
      var factory = req(modules.factory) &&
        req(modules.factory).default;
      if (!factory || typeof factory.factory !== 'function') {
        counts.failure = 3;
        throw new TypeError('native Entity factory');
      }
      var raws = rawViews();
      if (!raws || raws.length !== built.detailIds.length + 1) {
        counts.failure = 4;
        throw new TypeError('native views');
      }
      var transformed = [];
      for (var i = 0; i < raws.length; ++i) {
        if (!current.cache.has(raws[i].id)) {
          counts.failure = 5;
          throw new TypeError('seeded view missing');
        }
        var entity = Reflect.apply(factory.factory, factory,
          [raws[i], current]);
        if (!object(entity) || entity.id !== raws[i].id ||
            entity.entityType !== 'VIEW' ||
            entity.type !== raws[i].type) {
          counts.failure = 6;
          throw new TypeError('native Entity mismatch');
        }
        transformed.push(entity);
      }
      counts.stage = 4;
      for (i = 0; i < transformed.length; ++i)
        current.cache.set(transformed[i].id, transformed[i]);
      lastState = nextState;
      counts.refreshes++; counts.stage = 5;
      traceBoundary(6);
      refreshMountedCheckingDetail();
      return true;
    } catch (_) {
      if (!counts.failure) counts.failure = 7;
      counts.rejected++;
      traceBoundary(6);
      return false;
    }
  }
  function refreshConfirmation(product) {
    // The seeded confirmation view is the same native progress page used by
    // the full Store overlay. Refresh only the viewed product, rather than
    // replacing every detail Entity on each download progress sample.
    if (root.__kfcTen20NativeInstallCandidateV1 !== true ||
        !req || !client || !current || !storeSafe || !built ||
        !modules || !object(built.productDetails) ||
        !Object.prototype.hasOwnProperty.call(built.productDetails, product) ||
        !req.c || !req.c[modules.owner] ||
        req.c[modules.owner].exports.client !== client ||
        !current.cache || typeof current.cache.has !== 'function' ||
        typeof current.cache.set !== 'function' ||
        !overlay || typeof overlay.confirmationViewId !== 'function' ||
        typeof overlay.buildDetailViews !== 'function') return false;
    try {
      var id = overlay.confirmationViewId(product);
      if (!current.cache.has(id)) return false;
      var input = built.refreshInputs;
      if (!object(input) || typeof input.browseCategoryId !== 'string')
        return false;
      var details = overlay.buildDetailViews(storeSafe, {},
        input.browseCategoryId);
      if (!details || !Array.isArray(details.confirmationViews)) return false;
      var raw = null;
      for (var i = 0; i < details.confirmationViews.length; ++i)
        if (details.confirmationViews[i].id === id) {
          if (raw) return false;
          raw = details.confirmationViews[i];
        }
      if (!object(raw) || raw.type !== 'STORE_STANDARD_VIEW' ||
          raw.entityType !== 'VIEW' || !Array.isArray(raw.children))
        return false;
      var back = 0, expectedLink = 'EMS_VIEW:' +
        built.productDetails[product];
      for (i = 0; i < raw.children.length; ++i) {
        var child = raw.children[i], attrs = child && child.attributes;
        if (!object(child) || !object(attrs)) return false;
        if (attrs.isButton === true || attrs.isFocusable === true ||
            attrs.link) {
          if (++back !== 1 || child.name !== 'KFC confirmation-back' ||
              attrs.isButton !== true || attrs.isFocusable !== true ||
              attrs.link !== expectedLink ||
              !object(child.telemetryData) ||
              child.telemetryData.interactLink !== expectedLink)
            return false;
        }
      }
      if (back !== 1) return false;
      var factory = req(modules.factory) && req(modules.factory).default;
      if (!factory || typeof factory.factory !== 'function') return false;
      var entity = Reflect.apply(factory.factory, factory, [raw, current]);
      if (!object(entity) || entity.id !== id ||
          entity.entityType !== 'VIEW' || entity.type !== raw.type)
        return false;
      current.cache.set(id, entity);
      counts.progressRefreshes++;
      return true;
    } catch (_) { return false; }
  }
  function attach(candidate, ownerClient, safe, stockBuilt, bindings) {
    if (req || !overlay || typeof candidate !== 'function' ||
        !Array.isArray(candidate.m) || !candidate.c ||
        !object(ownerClient) || !object(safe) ||
        !object(stockBuilt) || !object(stockBuilt.refreshInputs))
      return false;
    var selected = null;
    if (root.__kfcNativeDynamicCandidateV1 === true &&
             root.__kfcNativeOptionalRolesV1 &&
             typeof root.__kfcNativeOptionalRolesV1.inspect === 'function')
      selected = root.__kfcNativeOptionalRolesV1.inspect(
        candidate, ownerClient, bindings);
    else if (root.__kfcNativeDynamicCandidateV1 !== true &&
             candidate.s === 600 && candidate.m.length === 1778)
      selected = {owner: 49, factory: 378};
    if (!selected || !Number.isInteger(selected.owner) ||
        !candidate.c[selected.owner] ||
        candidate.c[selected.owner].exports.client !== ownerClient ||
        !Number.isInteger(selected.factory) ||
        selected.factory < 0 || selected.factory >= candidate.m.length ||
        typeof candidate.m[selected.factory] !== 'function' ||
        (root.__kfcNativeDynamicCandidateV1 === true &&
          !candidate.c[selected.factory]))
      return false;
    modules = selected;
    req = candidate; client = ownerClient; storeSafe = safe;
    built = stockBuilt; counts.attached = 1; counts.stage = 1;
    return true;
  }
  function setCurrentExperience(value) {
    if (!req || !client || !object(value) ||
        !object(value.cache) ||
        typeof value.cache.has !== 'function' ||
        typeof value.cache.set !== 'function' ||
        !value.cache.has(CART)) return false;
    for (var i = 0; i < built.detailIds.length; ++i)
      if (!value.cache.has(built.detailIds[i])) return false;
    // The native cache may be announced again without any account change.
    // Preserve a completed refresh for the same cache. A different cache must
    // receive fresh detail Entities even if the account signature is equal.
    if (current !== value) {
      lastState = '';
      counts.stage = 2;
    }
    current = value; counts.cacheReady = 1;
    return refresh();
  }
  function status() {
    return {attached: counts.attached, cacheReady: counts.cacheReady,
      refreshes: counts.refreshes, unchanged: counts.unchanged,
      rejected: counts.rejected, progressRefreshes: counts.progressRefreshes,
      stage: counts.stage,
      failure: counts.failure};
  }
  function detach() {
    req = client = current = storeSafe = built = modules = null;
    lastState = lastCheckingRouteKey = '';
    counts.attached = counts.cacheReady = counts.stage = 0;
    counts.failure = 0;
  }
  root.KfcTen20NativeStockRefresh = {attach: attach,
    setCurrentExperience: setCurrentExperience, refresh: refresh,
    refreshConfirmation: refreshConfirmation,
    status: status, detach: detach};
})(typeof globalThis !== 'undefined' ? globalThis : this);
