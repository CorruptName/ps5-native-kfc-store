/* 10.20 native Store account UI. The Store receives public status only; the
 * native worker owns the PS5 keyboard, credentials, and backend exchange. */
(function (root, makeApi) {
  'use strict';
  // Keep the live account hooks if a Store executor repeats model stages.
  var api = root && root.KfcTen20NativeAccount || makeApi(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KfcTen20NativeAccount = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var VIEW = {
    account: 'cafe1024-0000-5000-8000-000000000001',
    sign_in: 'cafe1024-0000-5000-8000-000000000002',
    register: 'cafe1024-0000-5000-8000-000000000003'
  };
  var NONCE = /^[0-9a-f]{32}$/;
  var PRODUCT = /^KF0000-KFCB00000_00-[0-9A-F]{16}$/;
  var ACCOUNT_STATES = ['signed_out', 'pending', 'signed_in', 'error'];
  var PHASES = ['idle', 'editing', 'submitting', 'error', 'complete'];
  var PREFIX = {
    sign_in: 'kfcsl1|', sign_in_password: 'kfclp1|',
    sign_in_submit: 'kfcls1|', register_account: 'kfcsr1|',
    register_password: 'kfcrp1|', register_confirm: 'kfcrc1|',
    register_submit: 'kfcrs1|', sign_out: 'kfclo1|',
    cancel_form: 'kfclx1|'
  };
  var req = null, owner = null, client = null, current = null;
  var modules = null;
  var priorSelect = null, priorSelectDescriptor = null, selectShim = null;
  var utilityExports = null, utilityPrior = null, utilityShim = null;
  var factoryPrior = null, factoryShim = null;
  var nonce = '', statusNonce = '', detailId = '', sequence = 0;
  var configured = false;
  var armed = false, attached = false, polling = false, timer = null;
  var installPolling = false, installGeneration = 0;
  var watchdog = null, requestGeneration = 0, revision = -1;
  var formStatus = null, accountState = null, rawViews = null;
  var renderedCache = null, renderedState = '', renderedEntries = null;
  var selectedMode = '', accountRouteOpen = false;
  var nativeInstallStatusSeen = false;
  var installAvailabilityEpoch = '', installAvailabilityStartedMs = 0;
  var counts = {presses: 0, status: 0, rejects: 0, errors: 0};
  var installPoll = {attempts: 0, httpOk: 0, accepted: 0,
    rejected: 0, failures: 0, skip: 0, nonceReady: 0};
  // Fixed numeric stages only; no account state, nonce, URL, or field content.
  // stage: 1 attach attempt, 2 attached, 3 cache check, 4 cache ready,
  // 5 status request, 6 valid status. Failure codes remain in their own slots.
  var diagnostic = {stage: 0, attachFail: 0, cacheFail: 0,
    polls: 0, pollErrors: 0};
  function traceBoundary(stage) {
    try {
      var trace = root.KfcTen20NativeLifecycleTrace;
      if (trace && typeof trace.mark === 'function') trace.mark(stage);
    } catch (_) {}
  }
  function bounded(value) {
    return Math.max(0, Math.min(99, Math.floor(value || 0)));
  }
  function emitDiagnostic() {
    var line = 'kfct20g|1|' + bounded(diagnostic.stage) + '|' +
      bounded(diagnostic.attachFail) + '|' +
      bounded(diagnostic.cacheFail) + '|' +
      bounded(diagnostic.polls) + '|' +
      bounded(diagnostic.pollErrors);
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
      else if (root.console && typeof root.console.log === 'function')
        root.console.log(line);
    } catch (_) {}
  }
  // Public numeric flow only: status acceptance and native detail refresh.
  // No account ID, credentials, URL, or backend response is logged.
  function emitFlowDiagnostic() {
    var refresh = root.KfcTen20NativeStockRefresh, state = null;
    try {
      if (refresh && typeof refresh.status === 'function')
        state = refresh.status();
    } catch (_) {}
    var accountCode = !accountState ? 0 :
      accountState.state === 'signed_out' ? 1 :
      accountState.state === 'pending' ? 2 :
      accountState.state === 'signed_in' ? 3 : 4;
    var line = 'kfct20a|1|' + bounded(counts.status) + '|' +
      bounded(counts.rejects) + '|' + accountCode + '|' +
      bounded(state && state.stage) + '|' +
      bounded(state && state.failure) + '|' +
      bounded(state && state.refreshes) + '|' +
      bounded(state && state.rejected);
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
      else if (root.console && typeof root.console.log === 'function')
        root.console.log(line);
    } catch (_) {}
  }
  function emitInstallPollDiagnostic() {
    // Fixed bounded counters only; never expose the nonce or response body.
    var line = 'kfct20p|1|' + bounded(installPoll.attempts) + '|' +
      bounded(installPoll.httpOk) + '|' +
      bounded(installPoll.accepted) + '|' +
      bounded(installPoll.rejected) + '|' +
      bounded(installPoll.failures) + '|' +
      bounded(installPoll.skip) + '|' +
      bounded(installPoll.nonceReady);
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
      else if (root.console && typeof root.console.log === 'function')
        root.console.log(line);
    } catch (_) {}
  }
  function attachFailure(candidate, storeClient, decorated, bindings) {
    if (attached) return 1;
    if (!root.Reflect || typeof root.Reflect.apply !== 'function') return 2;
    if (typeof candidate !== 'function' ||
        !Array.isArray(candidate.m) || !candidate.c) return 3;
    if (root.__kfcNativeDynamicCandidateV1 === true &&
             root.__kfcNativeOptionalRolesV1 &&
             typeof root.__kfcNativeOptionalRolesV1.inspect === 'function')
      modules = root.__kfcNativeOptionalRolesV1.inspect(
        candidate, storeClient, bindings);
    else if (root.__kfcNativeDynamicCandidateV1 !== true) {
      if (candidate.s === 600 && candidate.m.length !== 1778)
        return 3;
      if (candidate.s === 600 && candidate.m.length === 1778)
        modules = {owner: 49, utility: 56, navigation: 82,
          route: 186, factory: 378};
    }
    if (!modules || !Number.isInteger(modules.owner) ||
        !candidate.c[modules.owner] ||
        candidate.c[modules.owner].i !== modules.owner ||
        !candidate.c[modules.owner].exports ||
        candidate.c[modules.owner].exports.client !== storeClient) return 4;
    if (!object(storeClient) || !object(storeClient.hooks) ||
        typeof storeClient.hooks.onSelect !== 'function') return 5;
    if (!object(decorated) ||
        typeof decorated.anchorDetailId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]00-4b4643444554$/.test(
          decorated.anchorDetailId)) return 6;
    // A cold Store may not load navigation or utility exports until their
    // controls are opened. Account status and cached detail rendering need
    // only the already loaded Entity factory; the account control is added
    // later if its own roles appear naturally.
    var required = root.__kfcNativeDynamicCandidateV1 === true ?
      [modules.factory] : [modules.utility, modules.navigation,
        modules.route, modules.factory];
    if (required.some(function (index) {
            return !Number.isInteger(index) || index < 0 ||
              index >= candidate.m.length ||
              typeof candidate.m[index] !== 'function';
          }) || (root.__kfcNativeDynamicCandidateV1 === true &&
          !candidate.c[modules.factory])) return 7;
    return 0;
  }

  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }
  function own(value, key) {
    return Object.prototype.hasOwnProperty.call(value, key);
  }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function hex8(value) {
    return ('00000000' + value.toString(16)).slice(-8);
  }
  function componentId(index) {
    return 'cafe1024-1000-5000-8000-' +
      ('000000000000' + index.toString(16)).slice(-12) + '-001-en-GB';
  }
  function zoneId(index) {
    return 'cafe1024-2000-5000-8000-' +
      ('000000000000' + index.toString(16)).slice(-12);
  }
  function linkText(value) {
    if (typeof value === 'string') return value;
    return object(value) && value.type === 'EMS_VIEW' &&
      typeof value.id === 'string' ? 'EMS_VIEW:' + value.id : '';
  }
  function detailViewId(productId) {
    if (!PRODUCT.test(productId)) throw new TypeError('product ID');
    var suffix = productId.slice(-16).toLowerCase();
    return suffix.slice(0, 8) + '-' + suffix.slice(8, 12) + '-8' +
      suffix.slice(12, 15) + '-8' + suffix.slice(15) +
      '00-4b4643444554';
  }
  function firstProduct(storeSafe) {
    if (!object(storeSafe) || !Array.isArray(storeSafe.categoryPages))
      throw new TypeError('Store catalog');
    var fallback = '';
    for (var p = 0; p < storeSafe.categoryPages.length; ++p) {
      var page = storeSafe.categoryPages[p];
      if (!page || !Array.isArray(page.products)) continue;
      for (var i = 0; i < page.products.length; ++i) {
        var item = page.products[i];
        if (item && PRODUCT.test(item.id)) {
          if (item.packageKind === 'base') return item.id;
          if (!fallback) fallback = item.id;
        }
      }
    }
    if (!fallback) throw new TypeError('no synthetic Store product');
    return fallback;
  }
  function text(index, value, y, options) {
    var opts = options || {}, link = opts.link || '';
    var attrs = {text: value, fontSize: opts.large ? 'SizeLarge' :
      'SizeNormal', isFocusable: !!link, isButton: !!link,
      reportingName: 'KFC account ' + index,
      sendAnalyticsImpression: false};
    if (link) {
      attrs.link = link;
      if (opts.first) attrs.defaultFocus = 1;
    }
    var id = componentId(index);
    var component = {id: id, name: 'KFC account ' + index,
      componentType: 'SIMPLE-TEXT', zoneId: zoneId(index),
      offsetX: 172, offsetY: y, offsetZ: 2,
      width: 1576, height: opts.large ? 80 : 65,
      attributes: attrs, telemetryData: {emsComponentId: id,
        emsZoneId: zoneId(index)}, criteriaGroups: {text: ''}};
    if (link) component.telemetryData.interactLink = link;
    return component;
  }
  function view(id, name, children) {
    return {id: id, type: 'STORE_STANDARD_VIEW', entityType: 'VIEW',
      blueprintId: zoneId(id === VIEW.account ? 40 :
        id === VIEW.sign_in ? 41 : 42),
      attributes: {width: 1920, height: 820, offsetX: 0, offsetY: 0,
        offsetZ: 0, reportingName: name, fixedExperience: false,
        fixedVC: false}, extendedAttributes: {pixelDensity: 2},
      children: children, hasExperiment: false,
      telemetryData: {emsViewId: id}, criteriaGroups: {text: ''}};
  }
  function safeMessage(value) {
    return typeof value === 'string' && value.length <= 100 &&
      !/[\u0000-\u001f\u007f-\u009f]/.test(value);
  }
  function statusLine(account) {
    if (!account) return 'Checking KFC Store account...';
    if (account.state === 'signed_in') return 'Signed in to KFC Store';
    if (account.state === 'pending') return 'Account access pending';
    if (account.state === 'signed_out') return 'Signed out of KFC Store';
    return 'Account status unavailable';
  }
  function accountView(account) {
    var children = [text(1, 'KFC Store account', 92, {large: true}),
      text(2, statusLine(account), 194),
      text(3, account && account.consoleId ?
        'Console ID: ' + account.consoleId :
        'Use your KFC Store account to install packages.', 261)];
    if (!account || account.state !== 'signed_in') {
      children.push(text(4, 'Sign in', 365,
        {link: 'EMS_VIEW:' + VIEW.sign_in, first: true}));
      children.push(text(5, 'Create account', 455,
        {link: 'EMS_VIEW:' + VIEW.register}));
    } else {
      children.push(text(6, 'Sign out', 365,
        {link: 'EMS_VIEW:' + VIEW.account, first: true}));
    }
    return view(VIEW.account, 'KFC Store account', children);
  }
  function formView(mode, status) {
    var registering = mode === 'register';
    var id = registering ? VIEW.register : VIEW.sign_in;
    var title = registering ? 'Create a KFC Store account' :
      'Sign in to KFC Store';
    var fields = status && status.mode === mode ? status : null;
    var busy = fields && (fields.phase === 'editing' ||
      fields.phase === 'submitting');
    var nextField = !fields || !fields.usernameEntered ? 0 :
      !fields.passwordEntered ? 1 :
      registering && !fields.confirmEntered ? 2 : 3;
    var line = fields && fields.message ? fields.message :
      'Use the PS5 keyboard. Your password is not shown in Store.';
    var children = [text(registering ? 20 : 10, title, 92, {large: true}),
      text(registering ? 21 : 11, line, 180),
      text(registering ? 22 : 12,
        fields && fields.usernameEntered ? 'Username entered' :
          'Enter username', 280,
        {link: 'EMS_VIEW:' + id, first: nextField === 0}),
      text(registering ? 23 : 13,
        fields && fields.passwordEntered ? 'Password entered' :
          'Enter password', 370,
        {link: 'EMS_VIEW:' + id, first: nextField === 1})];
    if (registering)
      children.push(text(24, fields && fields.confirmEntered ?
        'Confirmation entered' : 'Confirm password', 460,
        {link: 'EMS_VIEW:' + id, first: nextField === 2}));
    children.push(text(registering ? 25 : 14,
      busy ? 'Please wait...' : registering ? 'Create account' : 'Sign in',
      registering ? 550 : 470,
      {link: 'EMS_VIEW:' + id, first: nextField === 3}));
    children.push(text(registering ? 26 : 15, 'Cancel',
      registering ? 640 : 560, {link: 'EMS_VIEW:' + VIEW.account}));
    return view(id, title, children);
  }
  function viewSet(account, form) {
    return [accountView(account), formView('sign_in', form),
      formView('register', form)];
  }
  function decorateSeed(seed, storeSafe) {
    if (!object(seed) || !object(seed.experience) ||
        !Array.isArray(seed.experience.views) || !object(storeSafe))
      throw new TypeError('native Store seed');
    var product = firstProduct(storeSafe);
    var detail = detailViewId(product), found = false;
    for (var i = 0; i < seed.experience.views.length; ++i) {
      if (seed.experience.views[i].id === detail) found = true;
      if (seed.experience.views[i].id === VIEW.account ||
          seed.experience.views[i].id === VIEW.sign_in ||
          seed.experience.views[i].id === VIEW.register)
        throw new TypeError('account view ID collision');
    }
    if (!found) throw new TypeError('anchor detail absent');
    var decorated = clone(seed), views = viewSet(null, null);
    for (i = 0; i < views.length; ++i)
      decorated.experience.views.push(views[i]);
    return {seed: decorated, anchorDetailId: detail};
  }
  function validPublicQueue(value) {
    if (value === null) return true;
    if (!object(value) || Object.keys(value).length !== 5 ||
        value.version !== 1 || typeof value.online !== 'boolean' ||
        typeof value.truncated !== 'boolean' ||
        !Number.isInteger(value.unmappedCount) ||
        value.unmappedCount < 0 || value.unmappedCount > 1000 ||
        !Array.isArray(value.items) || value.items.length > 50)
      return false;
    var phases = ['queued', 'downloading', 'installing', 'canceling',
      'submitted', 'completed', 'failed', 'canceled'];
    for (var i = 0; i < value.items.length; ++i) {
      var item = value.items[i];
      if (!object(item) || Object.keys(item).length !== 6 ||
          !PRODUCT.test(item.productId) ||
          phases.indexOf(item.phase) < 0 ||
          !Number.isInteger(item.bytes) || item.bytes < 0 ||
          !Number.isInteger(item.total) || item.total < item.bytes ||
          !Number.isInteger(item.progress) || item.progress < 0 ||
          item.progress > 100 || typeof item.stalled !== 'boolean')
        return false;
    }
    try { return JSON.stringify(value).length <= 16384; }
    catch (_) { return false; }
  }
  function validStatus(value) {
    var account = value && value.account;
    if (!object(value) || value.v !== 1 ||
        Object.keys(value).length !== (own(value, 'queue') ? 12 : 11) ||
        !own(value, 'installArm') ||
        (own(value, 'queue') && !validPublicQueue(value.queue)) ||
        typeof value.revision !== 'number' ||
        !isFinite(value.revision) || value.revision < 0 ||
        value.revision > 4294967295 ||
        Math.floor(value.revision) !== value.revision ||
        ['sign_in', 'register'].indexOf(value.mode) < 0 ||
        typeof value.usernameEntered !== 'boolean' ||
        typeof value.passwordEntered !== 'boolean' ||
        typeof value.confirmEntered !== 'boolean' ||
        typeof value.signedOut !== 'boolean' ||
        PHASES.indexOf(value.phase) < 0 ||
        !safeMessage(value.message)) return false;
    if (!object(account) || ACCOUNT_STATES.indexOf(account.state) < 0 ||
        Object.keys(account).length !==
          (account.consoleId === undefined ? 1 : 2))
      return false;
    return account.consoleId === undefined ||
      (typeof account.consoleId === 'string' &&
       /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(
         account.consoleId));
  }
  function validInstallArm(value) {
    if (!object(value) || value.v !== 1 ||
        !/^[0-9a-f]{16}$/.test(value.epochHex) ||
        !NONCE.test(value.capability) ||
        !Array.isArray(value.productIds) ||
        !value.productIds.length || value.productIds.length > 1000)
      return false;
    var seen = Object.create(null);
    for (var i = 0; i < value.productIds.length; ++i) {
      var id = value.productIds[i];
      if (!PRODUCT.test(id) || seen[id]) return false;
      seen[id] = true;
    }
    return true;
  }
  function setPendingInstallAvailability() {
    if (!installAvailabilityStartedMs) {
      var seeded = root.__kfcTen20InitialInstallAvailabilityMsV1;
      installAvailabilityStartedMs = typeof seeded === 'number' &&
        isFinite(seeded) && seeded > 0 && seeded <= Date.now() ?
          seeded : Date.now();
    }
    var elapsed = Date.now() - installAvailabilityStartedMs;
    root.__kfcStoreInstallStateV1 = {state:
      elapsed >= 0 && elapsed < 15000 ?
        'checking_availability' : 'unavailable'};
  }
  function applyInstallArm(value) {
    var install = root.KfcTen20NativeInstall;
    if (!accountState || accountState.state !== 'signed_in' ||
        !validInstallArm(value)) {
      if (accountState && accountState.state !== 'signed_in') {
        nativeInstallStatusSeen = false;
        installAvailabilityEpoch = '';
        installAvailabilityStartedMs = 0;
      }
      if (!nativeInstallStatusSeen && accountState &&
          accountState.state === 'signed_in' &&
          root.__kfcTen20NativeInstallCandidateV1 === true)
        setPendingInstallAvailability();
      else if (!nativeInstallStatusSeen && root.__kfcStoreInstallStateV1)
        delete root.__kfcStoreInstallStateV1;
      else if (nativeInstallStatusSeen &&
          root.__kfcStoreInstallStateV1)
        delete root.__kfcStoreInstallStateV1.untilMs;
      if (install && typeof install.refreshActiveDetail === 'function')
        try { install.refreshActiveDetail(); } catch (_) {}
      return false;
    }
    if (!install || typeof install.status !== 'function' ||
        typeof install.armShapeAndNativeConfirmation !== 'function' ||
        typeof install.setStatusNonce !== 'function') return false;
    var state = install.status();
    if (state.state === 'attached') {
      if (!install.armShapeAndNativeConfirmation({
        shapeAndNativeConfirmationVerified: true,
        capability: value.capability, epochHex: value.epochHex,
        productIds: value.productIds})) return false;
      state = install.status();
    }
    if (state.state !== 'armed' && state.state !== 'ready') return false;
    if (!state.statusNonceReady &&
        !install.setStatusNonce(statusNonce)) return false;
    var display = root.__kfcStoreInstallStateV1;
    if (!nativeInstallStatusSeen) {
      if (installAvailabilityEpoch !== value.epochHex) {
        // Preserve the first signed-in wait across the first arm. A genuinely
        // new native epoch gets its own bounded availability check.
        if (installAvailabilityEpoch || !installAvailabilityStartedMs)
          installAvailabilityStartedMs = Date.now();
        installAvailabilityEpoch = value.epochHex;
      }
      // A native status reply, rather than an armed JS observer alone,
      // determines when the Install control can become interactive.
      setPendingInstallAvailability();
    }
    else if (object(display) && display.state === 'ready')
      display.untilMs = Date.now() + 3500;
    if (typeof install.refreshActiveDetail === 'function')
      try { install.refreshActiveDetail(); } catch (_) {}
    return true;
  }
  function cache() {
    return current && current.cache &&
      typeof current.cache.has === 'function' &&
      typeof current.cache.set === 'function' ? current.cache : null;
  }
  function nativeCacheReady(candidate) {
    var entries = candidate && candidate.cache;
    return !!(entries && typeof entries.has === 'function' &&
      typeof entries.set === 'function' &&
      entries.has(VIEW.account) && entries.has(VIEW.sign_in) &&
      entries.has(VIEW.register) && entries.has(detailId));
  }
  function refreshViews() {
    if (!attached || !req || !owner || owner.client !== client ||
        !cache()) {
      diagnostic.cacheFail = 11; emitDiagnostic(); return false;
    }
    try {
      var factory = req(modules.factory) &&
        req(modules.factory).default;
      if (!factory || typeof factory.factory !== 'function') {
        diagnostic.cacheFail = 12; emitDiagnostic(); return false;
      }
      var next = viewSet(accountState, formStatus);
      for (var i = 0; i < next.length; ++i) {
        if (!cache().has(next[i].id)) continue;
        var transformed = Reflect.apply(factory.factory, factory,
          [next[i], current]);
        if (!transformed || transformed.id !== next[i].id) {
          diagnostic.cacheFail = 13; emitDiagnostic(); return false;
        }
        cache().set(next[i].id, transformed);
      }
      rawViews = next;
      renderedCache = current.cache;
      renderedState = JSON.stringify([accountState, formStatus]);
      renderedEntries = typeof current.cache.get === 'function' ? [
        current.cache.get(VIEW.account),
        current.cache.get(VIEW.sign_in),
        current.cache.get(VIEW.register)] : null;
      return true;
    } catch (_) {
      counts.errors++; diagnostic.cacheFail = 14;
      emitDiagnostic(); return false;
    }
  }
  function setCurrentExperience(value) {
    diagnostic.stage = 3; emitDiagnostic();
    if (!attached || !owner || owner.client !== client) {
      diagnostic.cacheFail = 1; emitDiagnostic(); return false;
    }
    if (!nativeCacheReady(value)) {
      diagnostic.cacheFail = 2; emitDiagnostic(); return false;
    }
    // The native facade can announce the same cache after each fetchView.
    // Rebuilding account Entities again while another view is mounted adds
    // no content and can disrupt that view's lifecycle.
    if (current === value && renderedCache === value.cache &&
        renderedState === JSON.stringify([accountState, formStatus]) &&
        renderedEntries && typeof value.cache.get === 'function' &&
        renderedEntries[0] === value.cache.get(VIEW.account) &&
        renderedEntries[1] === value.cache.get(VIEW.sign_in) &&
        renderedEntries[2] === value.cache.get(VIEW.register)) {
      diagnostic.cacheFail = 0; diagnostic.stage = 4; emitDiagnostic();
      if (armed) schedule(0);
      return true;
    }
    current = value;
    if (!refreshViews()) { current = null; return false; }
    diagnostic.cacheFail = 0; diagnostic.stage = 4; emitDiagnostic();
    if (armed) schedule(0);
    return true;
  }
  function currentRoute() {
    try {
      if (!req || !modules || !req.c) return '';
      var service = root.__kfcNativeDynamicCandidateV1 === true ?
        uniqueCachedNavigation().service :
        req.c[modules.navigation] &&
          req.c[modules.navigation].i === modules.navigation &&
          req.c[modules.navigation].exports.NavigationService;
      if (!service || typeof service.getCurrentRoute !== 'function')
        return '';
      var route = Reflect.apply(service.getCurrentRoute, service, []);
      return route && route.params ? linkText(route.params.link) : '';
    } catch (_) { return ''; }
  }
  function refreshMountedAccount() {
    if (!req || !modules || !req.c) return false;
    try {
      var service = root.__kfcNativeDynamicCandidateV1 === true ?
        uniqueCachedNavigation().service :
        req.c[modules.navigation] &&
          req.c[modules.navigation].i === modules.navigation &&
          req.c[modules.navigation].exports.NavigationService;
      if (!service || typeof service.getCurrentRoute !== 'function' ||
          !service.navigatorRef || !service.navigatorRef.current ||
          typeof service.navigatorRef.current.dispatch !== 'function')
        return false;
      var route = Reflect.apply(service.getCurrentRoute, service, []);
      var link = linkText(route && route.params && route.params.link);
      if (!route || route.routeName !== 'StandaloneView' ||
          !route.key || [VIEW.account, VIEW.sign_in, VIEW.register]
            .indexOf(link.slice(9)) < 0 ||
          link.slice(0, 9) !== 'EMS_VIEW:') return false;
      Reflect.apply(service.navigatorRef.current.dispatch,
        service.navigatorRef.current, [{type: 'Navigation/REPLACE',
          key: route.key, routeName: 'StandaloneView',
          params: route.params, immediate: true}]);
      return true;
    } catch (_) { counts.errors++; return false; }
  }
  function publicStateSignature() {
    try { return JSON.stringify([
      root.__kfcStoreAccountStateV1 || null,
      root.__kfcStoreQueueStateV1 || null,
      root.__kfcStoreInstallStateV1 || null]); }
    catch (_) { return ''; }
  }
  function refreshStockIfChanged(before) {
    if (before === publicStateSignature()) return;
    var stockRefresh = root.KfcTen20NativeStockRefresh;
    try {
      if (stockRefresh && typeof stockRefresh.refresh === 'function' &&
          typeof stockRefresh.status === 'function' &&
          stockRefresh.status().cacheReady)
        stockRefresh.refresh();
    } catch (_) {}
  }
  function applyStatus(value) {
    traceBoundary(3);
    if (!attached || !req || !client || !owner ||
        owner.client !== client || !nativeCacheReady(current)) {
      counts.rejects++; emitFlowDiagnostic();
      traceBoundary(4);
      return false;
    }
    var before = publicStateSignature();
    var acceptable = validStatus(value);
    if (!acceptable || value.revision < revision) {
      if (!acceptable && value && (!own(value, 'queue') ||
          !validPublicQueue(value.queue))) {
        try { delete root.__kfcStoreQueueStateV1; } catch (_) {}
        refreshStockIfChanged(before);
      }
      counts.rejects++; emitFlowDiagnostic();
      traceBoundary(4);
      return false;
    }
    var changed = value.revision !== revision || !accountState ||
      accountState.state !== value.account.state ||
      accountState.consoleId !== value.account.consoleId;
    revision = value.revision;
    formStatus = {mode: value.mode, phase: value.phase,
      usernameEntered: value.usernameEntered,
      passwordEntered: value.passwordEntered,
      confirmEntered: value.confirmEntered,
      message: value.message};
    accountState = {state: value.account.state};
    if (value.account.consoleId)
      accountState.consoleId = value.account.consoleId;
    root.__kfcStoreAccountStateV1 = clone(accountState);
    if (own(value, 'queue') && value.queue !== null)
      root.__kfcStoreQueueStateV1 = clone(value.queue);
    else try { delete root.__kfcStoreQueueStateV1; } catch (_) {}
    root.__kfcStoreNativeFormStateV1 = {
      v: 1, revision: revision, mode: formStatus.mode,
      phase: formStatus.phase,
      usernameEntered: formStatus.usernameEntered,
      passwordEntered: formStatus.passwordEntered,
      confirmEntered: formStatus.confirmEntered,
      signedOut: value.signedOut, message: formStatus.message};
    counts.status++;
    if (changed && refreshViews() &&
        value.phase !== 'editing' && value.phase !== 'submitting')
      refreshMountedAccount();
    applyInstallArm(value.installArm);
    refreshStockIfChanged(before);
    emitFlowDiagnostic();
    traceBoundary(4);
    return true;
  }
  function pollInstall() {
    var install = root.__kfcStoreInstallPressObserverV1;
    installPoll.nonceReady = install &&
      typeof install.status === 'function' &&
      install.status().statusNonceReady ? 1 : 0;
    if (installPolling || !armed || !accountState ||
        accountState.state !== 'signed_in' || !install ||
        typeof install.status !== 'function' ||
        typeof install.applyNativeStatus !== 'function' ||
        !installPoll.nonceReady) {
      installPoll.skip = installPolling ? 1 : !armed ? 2 :
        !accountState || accountState.state !== 'signed_in' ? 3 :
        !install || typeof install.status !== 'function' ||
        typeof install.applyNativeStatus !== 'function' ? 4 : 5;
      emitInstallPollDiagnostic();
      return false;
    }
    installPolling = true;
    installPoll.attempts++;
    installPoll.skip = 0;
    emitInstallPollDiagnostic();
    var generation = ++installGeneration, controller = null;
    var options = {method: 'GET', credentials: 'omit', cache: 'no-store'};
    if (typeof root.AbortController === 'function') {
      try {
        controller = new root.AbortController();
        options.signal = controller.signal;
      } catch (_) { controller = null; }
    }
    var timeout = typeof root.setTimeout === 'function' ?
      root.setTimeout(function () {
        if (generation !== installGeneration) return;
        ++installGeneration; installPolling = false;
        if (controller) try { controller.abort(); } catch (_) {}
        installPoll.failures++; emitInstallPollDiagnostic();
      }, 2500) : null;
    function settle() {
      if (generation !== installGeneration) return false;
      if (timeout !== null && typeof root.clearTimeout === 'function')
        root.clearTimeout(timeout);
      installPolling = false;
      return true;
    }
    try {
      root.fetch('http://127.0.0.1:19182/kfc-store-install/v1/' +
        statusNonce, options).then(function (response) {
        if (!response || response.status !== 200 ||
            typeof response.json !== 'function') throw new Error('install');
        installPoll.httpOk++; emitInstallPollDiagnostic();
        return response.json();
      }).then(function (value) {
        if (!settle()) return;
        if (install.applyNativeStatus(value)) {
          nativeInstallStatusSeen = true;
          installPoll.accepted++;
        } else {
          counts.rejects++;
          installPoll.rejected++;
        }
        emitInstallPollDiagnostic();
      }, function () {
        if (settle()) {
          counts.errors++;
          installPoll.failures++; emitInstallPollDiagnostic();
        }
      });
    } catch (_) {
      if (settle()) {
        counts.errors++;
        installPoll.failures++; emitInstallPollDiagnostic();
      }
    }
    return true;
  }
  function clearTimer() {
    if (timer !== null && typeof root.clearTimeout === 'function')
      root.clearTimeout(timer);
    timer = null;
  }
  function clearWatchdog() {
    if (watchdog !== null && typeof root.clearTimeout === 'function')
      root.clearTimeout(watchdog);
    watchdog = null;
  }
  function schedule(delay) {
    if (!armed || !nativeCacheReady(current) || timer !== null ||
        typeof root.setTimeout !== 'function') return;
    timer = root.setTimeout(function () { timer = null; poll(); }, delay);
  }
  function poll() {
    if (!armed || !nativeCacheReady(current) || polling || !statusNonce ||
        typeof root.fetch !== 'function') return;
    polling = true;
    traceBoundary(1);
    diagnostic.stage = 5; diagnostic.polls++;
    emitDiagnostic();
    var generation = ++requestGeneration;
    var controller = null;
    var options = {method: 'GET', credentials: 'omit', cache: 'no-store'};
    if (typeof root.AbortController === 'function') {
      try {
        controller = new root.AbortController();
        options.signal = controller.signal;
      } catch (_) { controller = null; }
    }
    function settle() {
      if (generation !== requestGeneration) return false;
      clearWatchdog(); polling = false;
      return true;
    }
    if (typeof root.setTimeout === 'function')
      watchdog = root.setTimeout(function () {
        if (generation !== requestGeneration) return;
        ++requestGeneration; polling = false; watchdog = null;
        if (controller) try { controller.abort(); } catch (_) {}
        counts.errors++; diagnostic.pollErrors++;
        emitDiagnostic(); schedule(3000);
        traceBoundary(2);
      }, 2500);
    try {
      root.fetch('http://127.0.0.1:19182/kfc-store-account/v1/' +
        statusNonce, options).then(function (response) {
        if (!response || response.status !== 200 ||
            typeof response.json !== 'function') throw new Error('status');
        return response.json();
      }).then(function (value) {
        if (!settle()) return;
        if (applyStatus(value)) {
          diagnostic.stage = 6; emitDiagnostic(); pollInstall();
        } else {
          diagnostic.pollErrors++; emitDiagnostic();
        }
        schedule(selectedMode ? 300 : 1500);
        traceBoundary(2);
      }, function () {
        if (!settle()) return;
        counts.errors++; diagnostic.pollErrors++;
        emitDiagnostic(); schedule(3000);
        traceBoundary(2);
      });
    } catch (_) {
      if (settle()) {
        counts.errors++; diagnostic.pollErrors++;
        emitDiagnostic(); schedule(3000);
        traceBoundary(2);
      }
    }
  }
  function emit(kind, inPlace) {
    if (!armed || !PREFIX[kind] || !detailId ||
        !root.console || typeof root.console.warn !== 'function' ||
        sequence >= 0xffffffff) return false;
    try {
      var next = sequence + 1;
      root.console.warn(PREFIX[kind] + nonce + '|' + detailId + '|' +
        hex8(next) + (inPlace ? '|1' : ''));
      sequence = next; counts.presses++;
      return true;
    } catch (_) { counts.errors++; return false; }
  }
  function allowedAction(kind) {
    if (!accountState || !formStatus || !armed ||
        root.__kfcStoreNativeLoginArmedV1 !== true ||
        formStatus.phase === 'editing' ||
        formStatus.phase === 'submitting') return false;
    var signedIn = accountState.state === 'signed_in';
    if (kind === 'sign_out') return signedIn;
    if (signedIn) return false;
    if (kind === 'sign_in' || kind === 'register_account') return true;
    if (kind === 'sign_in_password' ||
        kind === 'register_password')
      return formStatus.usernameEntered;
    if (kind === 'register_confirm')
      return formStatus.usernameEntered && formStatus.passwordEntered;
    if (kind === 'sign_in_submit')
      return formStatus.usernameEntered && formStatus.passwordEntered;
    if (kind === 'register_submit')
      return formStatus.usernameEntered && formStatus.passwordEntered &&
        formStatus.confirmEntered;
    return false;
  }
  function actionForComponent(id) {
    var map = {};
    map[componentId(6)] = 'sign_out';
    map[componentId(12)] = 'sign_in';
    map[componentId(13)] = 'sign_in_password';
    map[componentId(14)] = 'sign_in_submit';
    map[componentId(22)] = 'register_account';
    map[componentId(23)] = 'register_password';
    map[componentId(24)] = 'register_confirm';
    map[componentId(25)] = 'register_submit';
    return map[id] || '';
  }
  function onSelect(link, model) {
    var value = linkText(link), attrs = model && model.attributes;
    var kind = model && actionForComponent(model.id);
    if (kind) {
      var expected = kind === 'sign_out' ? VIEW.account :
        kind.indexOf('register') === 0 ? VIEW.register : VIEW.sign_in;
      var exact = this === client.hooks && arguments.length === 2 &&
        owner && owner.client === client && object(model) &&
        model.componentType === 'SIMPLE-TEXT' && object(attrs) &&
        attrs.isFocusable === true && attrs.isButton === true &&
        value === 'EMS_VIEW:' + expected &&
        linkText(attrs.link) === value &&
        currentRoute() === 'EMS_VIEW:' + expected &&
        allowedAction(kind);
      if (exact && emit(kind, kind !== 'sign_out')) {
        selectedMode = kind.indexOf('register') === 0 ? 'register' :
          kind === 'sign_out' ? '' : 'sign_in';
        schedule(0);
        return;
      }
      counts.rejects++;
      return; // Never turn an account action into navigation.
    }
    if (model && (model.id === componentId(15) ||
        model.id === componentId(26))) {
      if (armed) emit('cancel_form', false);
      selectedMode = '';
    }
    var result = Reflect.apply(priorSelect, this, arguments);
    if (model && result !== false && model.id === componentId(4))
      selectedMode = 'sign_in';
    if (model && result !== false && model.id === componentId(5))
      selectedMode = 'register';
    return result;
  }
  function dataProperty(value, key) {
    if (!value || (typeof value !== 'object' &&
        typeof value !== 'function')) return undefined;
    try {
      for (var depth = 0; value && depth < 4; ++depth) {
        var descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (descriptor) return Object.prototype.hasOwnProperty.call(
          descriptor, 'value') ? descriptor.value : undefined;
        value = Object.getPrototypeOf(value);
        if (value === Object.prototype || value === Function.prototype)
          break;
      }
    } catch (_) {}
    return undefined;
  }
  function navigationShape(service) {
    var ref = dataProperty(service, 'navigatorRef');
    var mounted = dataProperty(ref, 'current');
    return typeof dataProperty(service, 'navigate') === 'function' &&
      typeof dataProperty(service, 'getCurrentRoute') === 'function' &&
      typeof dataProperty(mounted, 'dispatch') === 'function';
  }
  function uniqueCachedNavigation() {
    var result = {count: -1, id: null, service: null};
    if (!req || !req.c || !Array.isArray(req.m)) return result;
    try {
      var keys = Object.keys(req.c), count = 0;
      if (keys.length > 4096) return result;
      for (var i = 0; i < keys.length; ++i) {
        var key = keys[i];
        if (!/^(0|[1-9][0-9]{0,3})$/.test(key)) continue;
        var id = Number(key), record = req.c[key];
        if (id >= req.m.length || !record ||
            dataProperty(record, 'i') !== id) continue;
        var exports = dataProperty(record, 'exports');
        var named = dataProperty(exports, 'NavigationService');
        var direct = dataProperty(exports, 'default');
        var first = navigationShape(named) ? named : null;
        var second = navigationShape(direct) ? direct : null;
        if (first) {
          if (++count > 1) return {count: count, id: null,
            service: null};
          result.id = id; result.service = first;
        }
        if (second && second !== first) {
          if (++count > 1) return {count: count, id: null,
            service: null};
          result.id = id; result.service = second;
        }
      }
      result.count = count;
      return result;
    } catch (_) { return {count: -1, id: null, service: null}; }
  }
  function navigateAccount() {
    if (!attached || !current || !owner || owner.client !== client)
      return false;
    try {
      if (!nativeCacheReady(current)) return false;
      var accountEntity = current.cache.get(VIEW.account);
      if (!object(accountEntity) || accountEntity.id !== VIEW.account ||
          accountEntity.entityType !== 'VIEW' ||
          accountEntity.type !== 'STORE_STANDARD_VIEW' ||
          !refreshViews()) return false;
      accountEntity = current.cache.get(VIEW.account);
      if (!object(accountEntity) || accountEntity.id !== VIEW.account ||
          accountEntity.entityType !== 'VIEW' ||
          accountEntity.type !== 'STORE_STANDARD_VIEW' ||
          !renderedEntries || renderedEntries[0] !== accountEntity)
        return false;
      if (root.__kfcNativeDynamicCandidateV1 === true &&
          !Number.isInteger(modules.navigation)) {
        // The live Store's SELECT handler already opens exact seeded
        // EMS_VIEW links. A cold profile may not load NavigationService at
        // all; send only our validated account Entity through that handler.
        var hooks = client.hooks;
        // A uniquely loaded service may appear after this utility shim was
        // armed. Continue using the exact native selection route until the
        // bridge upgrades both navigation and route together. Ambiguity is
        // always a refusal.
        var navigationCount = uniqueCachedNavigation().count;
        if (navigationCount < 0 || navigationCount > 1 ||
            !hooks || typeof hooks.onSelect !== 'function' ||
            !utilityExports ||
            !req.c[modules.utility] ||
            req.c[modules.utility].exports !== utilityExports)
          return false;
        var selected = Reflect.apply(hooks.onSelect, hooks,
          [{type: 'EMS_VIEW', id: VIEW.account, args: []}]);
        accountRouteOpen = selected !== false;
        selectedMode = '';
        return accountRouteOpen;
      }
      if (!Number.isInteger(modules.route) ||
          !Number.isInteger(modules.navigation) ||
          !req.c[modules.route] || !req.c[modules.navigation]) return false;
      var routes = req.c[modules.route].exports;
      var service = root.__kfcNativeDynamicCandidateV1 === true ?
        uniqueCachedNavigation().service :
        req.c[modules.navigation].exports.NavigationService;
      if (!routes || !routes.ROUTE ||
          routes.ROUTE.STANDALONE_VIEW !== 'StandaloneView' ||
          !service || typeof service.navigate !== 'function') return false;
      refreshViews();
      var result = Reflect.apply(service.navigate, service,
        ['StandaloneView', {link: 'EMS_VIEW:' + VIEW.account,
          isInternalDeeplink: true}]);
      accountRouteOpen = result !== false;
      selectedMode = '';
      return accountRouteOpen;
    } catch (_) { counts.errors++; return false; }
  }
  function decorateUtility(exports) {
    var descriptor = exports &&
      Object.getOwnPropertyDescriptor(exports, 'default');
    if (!descriptor || !descriptor.writable ||
        typeof descriptor.value !== 'function' ||
        !object(exports.TYPE) || exports.TYPE.WISHLIST !== 'WISHLIST')
      return false;
    utilityPrior = descriptor.value;
    utilityShim = function (type) {
      if (type === 'WISHLIST' && navigateAccount()) return true;
      return Reflect.apply(utilityPrior, this, arguments);
    };
    exports.default = utilityShim;
    if (exports.default !== utilityShim) return false;
    utilityExports = exports;
    return true;
  }
  function attach(storeRequire, storeClient, decorated, bindings) {
    diagnostic.stage = 1; diagnostic.attachFail = 0; emitDiagnostic();
    var failure = attachFailure(storeRequire, storeClient,
      decorated, bindings);
    if (failure) {
      modules = null;
      diagnostic.attachFail = failure; emitDiagnostic(); return false;
    }
    var views = decorated.seed && decorated.seed.experience &&
      decorated.seed.experience.views;
    if (!Array.isArray(views)) {
      modules = null;
      diagnostic.attachFail = 8; emitDiagnostic(); return false;
    }
    if (!views.some(function (item) { return item.id === VIEW.account; }) ||
        !views.some(function (item) { return item.id === VIEW.sign_in; }) ||
        !views.some(function (item) { return item.id === VIEW.register; })) {
      modules = null;
      diagnostic.attachFail = 8; emitDiagnostic(); return false;
    }
    req = storeRequire;
    owner = req.c[modules.owner].exports; client = storeClient;
    detailId = decorated.anchorDetailId;
    priorSelect = client.hooks.onSelect; selectShim = onSelect;
    try {
      // Keep the last attempted operation if Hermes throws before a guard can
      // report its explicit failure. These codes contain no account data.
      diagnostic.attachFail = 12;
      priorSelectDescriptor = Object.getOwnPropertyDescriptor(client.hooks,
        'onSelect') || null;
      // 10.20 Hooks.onSelect is a getter-only property on its prototype.
      // Shadow it on this instance; preserve an earlier route shim if present.
      Object.defineProperty(client.hooks, 'onSelect', {
        configurable: true, enumerable: priorSelectDescriptor ?
          priorSelectDescriptor.enumerable : false,
        writable: true, value: selectShim
      });
      diagnostic.attachFail = 13;
      if (client.hooks.onSelect !== selectShim) {
        diagnostic.attachFail = 9; throw new Error('select');
      }
      diagnostic.attachFail = 14;
      if (root.__kfcNativeDynamicCandidateV1 !== true &&
          Number.isInteger(modules.utility) &&
          req.c[modules.utility]) {
        diagnostic.attachFail = 15;
        if (!decorateUtility(req.c[modules.utility].exports)) {
          diagnostic.attachFail = 10; throw new Error('utility');
        }
      } else if (root.__kfcNativeDynamicCandidateV1 !== true) {
        diagnostic.attachFail = 16;
        factoryPrior = req.m[modules.utility];
        factoryShim = function (mod) {
          if (req && req.m[modules.utility] === factoryShim)
            req.m[modules.utility] = factoryPrior;
          var result = Reflect.apply(factoryPrior, this, arguments);
          if (attached && !decorateUtility(mod && mod.exports)) detach();
          return result;
        };
        diagnostic.attachFail = 17;
        req.m[modules.utility] = factoryShim;
        diagnostic.attachFail = 18;
        if (req.m[modules.utility] !== factoryShim) {
          diagnostic.attachFail = 11; throw new Error('factory');
        }
      }
    } catch (_) {
      emitDiagnostic(); detach(); return false;
    }
    attached = true;
    diagnostic.attachFail = 0;
    diagnostic.stage = 2; emitDiagnostic();
    if (configured) armed = true;
    if (client.currentExperience &&
        typeof client.currentExperience.then === 'function')
      client.currentExperience.then(setCurrentExperience, function () {});
    else if (client.currentExperience)
      setCurrentExperience(client.currentExperience);
    return true;
  }
  function upgradeOptionalRoles(bindings) {
    if (!attached || !req || !modules ||
        root.__kfcNativeDynamicCandidateV1 !== true ||
        !root.__kfcNativeOptionalRolesV1 ||
        typeof root.__kfcNativeOptionalRolesV1.inspect !== 'function')
      return false;
    var selected = root.__kfcNativeOptionalRolesV1.inspect(req, client,
      bindings);
    if (!selected || selected.owner !== modules.owner ||
        selected.factory !== modules.factory ||
        !Number.isInteger(selected.utility) ||
        !req.c[selected.utility] || !nativeCacheReady(current))
      return false;
    // A null navigation role is acceptable only if none of the naturally
    // loaded exports has that shape. More than one match remains ambiguous.
    var navigation = uniqueCachedNavigation();
    var navigationCount = navigation.count;
    if (navigationCount < 0 || navigationCount > 1 ||
        (navigationCount === 1 &&
         (Number.isInteger(selected.navigation) &&
          selected.navigation !== navigation.id)) ||
        (navigationCount === 0 &&
         Number.isInteger(selected.navigation))) return false;
    var routeReady = navigationCount &&
      Number.isInteger(selected.route) && req.c[selected.route];
    modules.navigation = routeReady ? navigation.id : null;
    modules.route = routeReady ? selected.route : null;
    if (utilityExports) return true;
    if (!decorateUtility(req.c[selected.utility].exports)) return false;
    modules.utility = selected.utility;
    return true;
  }
  function arm(options) {
    if (configured || armed || !object(options) ||
        !NONCE.test(options.nonce) ||
        !NONCE.test(options.statusNonce) ||
        typeof root.fetch !== 'function' ||
        typeof root.setTimeout !== 'function') return false;
    nonce = options.nonce; statusNonce = options.statusNonce;
    sequence = 0; configured = true;
    if (attached) { armed = true; schedule(0); }
    return true;
  }
  function detach() {
    ++requestGeneration; ++installGeneration;
    clearTimer(); clearWatchdog();
    if (client && selectShim && client.hooks &&
        client.hooks.onSelect === selectShim)
      try {
        if (priorSelectDescriptor)
          Object.defineProperty(client.hooks, 'onSelect',
            priorSelectDescriptor);
        else delete client.hooks.onSelect;
      } catch (_) {}
    if (utilityExports && utilityExports.default === utilityShim)
      try { utilityExports.default = utilityPrior; } catch (_) {}
    if (req && modules && factoryShim &&
        req.m[modules.utility] === factoryShim)
      try { req.m[modules.utility] = factoryPrior; } catch (_) {}
    req = owner = client = current = priorSelect =
      priorSelectDescriptor = selectShim = null;
    modules = null;
    utilityExports = utilityPrior = utilityShim = null;
    factoryPrior = factoryShim = null;
    nonce = statusNonce = detailId = ''; sequence = 0;
    configured = armed = attached = polling = installPolling = false;
    selectedMode = ''; accountRouteOpen = false;
    nativeInstallStatusSeen = false;
    installAvailabilityEpoch = ''; installAvailabilityStartedMs = 0;
    accountState = formStatus = rawViews = null; revision = -1;
    renderedCache = null; renderedState = ''; renderedEntries = null;
    if (root.__kfcStoreAccountStateV1)
      delete root.__kfcStoreAccountStateV1;
  }
  function status() {
    return {configured: configured, attached: attached, armed: armed,
      statusReady: !!accountState,
      accountRouteOpen: accountRouteOpen, presses: counts.presses,
      statusReplies: counts.status, rejected: counts.rejects,
      errors: counts.errors};
  }
  return {decorateSeed: decorateSeed, attach: attach, arm: arm,
    setCurrentExperience: setCurrentExperience, detach: detach,
    upgradeOptionalRoles: upgradeOptionalRoles,
    status: status, validStatus: validStatus, accountViewId: VIEW.account,
    signInViewId: VIEW.sign_in, registerViewId: VIEW.register};
});
