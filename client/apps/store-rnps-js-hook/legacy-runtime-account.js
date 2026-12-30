/* Native account actions for a runtime-discovered legacy BGS Store.
 * Store JS sees only a native-issued nonce, public account/form status, and
 * synthetic action IDs. Credentials and pairing material stay in native code.
 */
(function (root) {
  'use strict';
  if (!root || root.KfcLegacyRuntimeAccount) return;

  var HEX32 = /^[0-9a-f]{32}$/;
  var DETAIL = /^([0-9a-f]{8})-([0-9a-f]{4})-8([0-9a-f]{3})-8([0-9a-f])00-4b4643444554$/;
  var UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
  var PREFIX = {sign_in: 'kfcsl1|', sign_in_password: 'kfclp1|',
    sign_in_submit: 'kfcls1|', register_account: 'kfcsr1|',
    register_password: 'kfcrp1|', register_confirm: 'kfcrc1|',
    register_submit: 'kfcrs1|', sign_out: 'kfclo1|'};
  var nonce = '', statusNonce = '', sequence = 0, revision = -1;
  var active = false, stopped = false, nativePrepared = false;
  var timer = null, watchdog = null;
  var inFlight = false, requestId = 0, polls = 0, stranded = 0;
  var controller = null, pending = '', pendingAt = 0;
  var matched = null, mountedAction = null, matchedAt = 0, refreshAt = 0;
  var counters = {matched: 0, emitted: 0, declined: 0,
    status: 0, statusErrors: 0, refreshes: 0};

  function own(value, key) {
    if (!value || (typeof value !== 'object' && typeof value !== 'function'))
      return undefined;
    try {
      var descriptor = Object.getOwnPropertyDescriptor(value, key);
      return descriptor && Object.prototype.hasOwnProperty.call(
        descriptor, 'value') ? descriptor.value : undefined;
    } catch (_) { return undefined; }
  }
  function object(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
  function hex8(value) {
    return ('00000000' + (value >>> 0).toString(16)).slice(-8);
  }
  function link(value) {
    return typeof value === 'string' ? value :
      object(value) && (value.type === 'EMS_VIEW' ||
        value.type === 'EMS_CATEGORY') && typeof value.id === 'string' ?
        value.type + ':' + value.id : '';
  }
  function overlay() {
    try {
      var full = root.KfcFullOverlay;
      var adapter = root.__kfcStoreFetchAdapterV1;
      return full && adapter && full.status().active === true &&
        adapter.status().installed === true &&
        adapter.status().detailViewsEnabled === true ?
        {full: full, adapter: adapter} : null;
    } catch (_) { return null; }
  }
  function service() {
    try {
      var bgs = root.KfcDynamicBgsExperience;
      var roles = bgs && typeof bgs.roles === 'function' ? bgs.roles() : null;
      var nav = roles && roles.roles && roles.roles.navigation;
      if (!roles || roles.state !== 2 || !nav) return null;
      var exports = nav.exports;
      var found = own(exports, 'NavigationService') || own(exports, 'default');
      return found && typeof own(found, 'getCurrentRoute') === 'function' &&
        own(found, 'navigatorRef') ? found : null;
    } catch (_) { return null; }
  }
  function route() {
    var found = service();
    if (!found) return null;
    try {
      var current = Reflect.apply(found.getCurrentRoute, found, []);
      return current && current.routeName === 'StandaloneView' &&
        typeof current.key === 'string' && current.key.length > 0 &&
        current.key.length <= 100 && current.params ?
        {service: found, route: current, link: link(current.params.link)} : null;
    } catch (_) { return null; }
  }
  function productForDetail(detail, context) {
    var parts = typeof detail === 'string' ? DETAIL.exec(detail) : null;
    if (!parts) return '';
    var product = 'KF0000-KFCB00000_00-' +
      (parts[1] + parts[2] + parts[3] + parts[4]).toUpperCase();
    try {
      return context.adapter.isSyntheticProductId(product) &&
        context.adapter.syntheticDetailViewId(product) === detail &&
        context.full.detailViewId(product) === detail ? product : '';
    } catch (_) { return ''; }
  }
  function allowed(kind, product, context) {
    var account = root.__kfcStoreAccountStateV1;
    var form = root.__kfcStoreNativeFormStateV1;
    if (!object(account) || account.consoleId ||
        object(form) && (form.phase === 'editing' ||
          form.phase === 'submitting')) return false;
    if (kind === 'sign_out') return account.state === 'signed_in';
    if (account.state !== 'signed_out' && account.state !== 'pending' &&
        account.state !== 'error') return false;
    if (kind === 'sign_in' || kind === 'register_account') return true;
    if (!object(form) || form.mode !==
        (kind.indexOf('register') === 0 ? 'register' : 'sign_in')) return false;
    if (kind === 'sign_in_password' || kind === 'register_password')
      return form.usernameEntered === true;
    if (kind === 'register_confirm')
      return form.usernameEntered === true && form.passwordEntered === true;
    if (kind === 'sign_in_submit')
      return form.usernameEntered === true && form.passwordEntered === true;
    if (kind === 'register_submit')
      return form.usernameEntered === true && form.passwordEntered === true &&
        form.confirmEntered === true;
    return false;
  }
  function identify(action) {
    if (!active || stopped ||
        root.__kfcStoreNativeLoginArmedV1 !== true || !object(action) ||
        action.type !== 'NAVIGATE' ||
        action.targetType !== 'EMS_CATEGORY' ||
        !UUID.test(action.target || '')) return null;
    var context = overlay(), current = route();
    if (!context || !current) return null;
    var full = context.full, kind, detail, product, page;
    try {
      kind = full.accountActionCategoryKind(action.target);
      detail = full.accountActionCategoryDetailView(action.target);
      product = productForDetail(detail, context);
      page = kind === 'sign_out' ? full.signOutPageViewId(product) :
        kind.indexOf('register') === 0 ? full.registerPageViewId(product) :
        full.loginPageViewId(product);
    } catch (_) { return null; }
    if (!PREFIX[kind] || !product || !UUID.test(page || '') ||
        current.link !== 'EMS_VIEW:' + page ||
        !allowed(kind, product, context)) return null;
    return {kind: kind, category: action.target, detail: detail,
      product: product, page: page};
  }
  function match(action) {
    var value = identify(action);
    if (!value) return null;
    matched = value; matchedAt = Date.now(); ++counters.matched;
    return value;
  }
  function validAccount(value) {
    return object(value) &&
      ['signed_out', 'signed_in', 'pending', 'error'].indexOf(value.state) >= 0 &&
      (value.consoleId === undefined || UUID.test(value.consoleId));
  }
  function validStatus(value) {
    return object(value) && value.v === 1 &&
      Number.isInteger(value.revision) && value.revision >= 0 &&
      value.revision <= 4294967295 &&
      (value.mode === 'sign_in' || value.mode === 'register') &&
      typeof value.usernameEntered === 'boolean' &&
      typeof value.passwordEntered === 'boolean' &&
      typeof value.confirmEntered === 'boolean' &&
      typeof value.signedOut === 'boolean' &&
      ['idle', 'editing', 'submitting', 'error', 'complete']
        .indexOf(value.phase) >= 0 &&
      typeof value.message === 'string' && value.message.length <= 100 &&
      !/[\u0000-\u001f\u007f-\u009f]/.test(value.message) &&
      (value.account === undefined || value.account === null ||
        validAccount(value.account));
  }
  function refresh() {
    var now = Date.now();
    if (now < refreshAt || now - refreshAt < 150) return;
    refreshAt = now;
    try {
      var cold = root.KfcColdBgsSeed;
      if (!cold || typeof cold.refreshPublicViews !== 'function' ||
          cold.refreshPublicViews() !== true) return;
      ++counters.refreshes;
      var current = route();
      if (!current || !mountedAction ||
          current.link !== 'EMS_VIEW:' + mountedAction.page) return;
      var navigator = current.service.navigatorRef &&
        current.service.navigatorRef.current;
      if (!navigator || typeof navigator.dispatch !== 'function') return;
      var params = {link: current.link, isInternalDeeplink: true};
      if (current.route.params.exitOnBack === true) params.exitOnBack = true;
      Reflect.apply(navigator.dispatch, navigator,
        [{type: 'Navigation/REPLACE', key: current.route.key,
          routeName: 'StandaloneView', params: params, immediate: true}]);
    } catch (_) { ++counters.statusErrors; }
  }
  function applyStatus(value) {
    if (!validStatus(value)) { ++counters.statusErrors; return; }
    ++counters.status;
    if (value.revision < revision) return;
    var changed = value.revision !== revision;
    revision = value.revision;
    root.__kfcStoreNativeFormStateV1 = {v: 1, revision: value.revision,
      mode: value.mode, usernameEntered: value.usernameEntered,
      passwordEntered: value.passwordEntered,
      confirmEntered: value.confirmEntered, signedOut: value.signedOut,
      phase: value.phase, message: value.message};
    if (validAccount(value.account)) {
      var current = root.__kfcStoreAccountStateV1;
      if (!object(current) || current.state !== value.account.state ||
          current.consoleId !== value.account.consoleId) {
        root.__kfcStoreAccountStateV1 = {state: value.account.state};
        if (value.account.consoleId)
          root.__kfcStoreAccountStateV1.consoleId = value.account.consoleId;
        changed = true;
      }
    }
    if (changed) refresh();
    if (pending && value.phase !== 'editing' &&
        (value.phase === 'complete' || value.phase === 'error' ||
          value.message === 'Username entered.' ||
          value.message === 'Password entered.' ||
          value.message === 'Confirmation entered.' ||
          value.signedOut === true)) pending = '';
  }
  function schedule(delay) {
    if (!active || stopped || !statusNonce || timer !== null ||
        typeof root.setTimeout !== 'function') return;
    timer = root.setTimeout(function () { timer = null; poll(); }, delay);
  }
  function poll() {
    if (!active || stopped || !statusNonce || inFlight || stranded >= 2 ||
        typeof root.fetch !== 'function') return;
    if (polls >= 300) return;
    ++polls; inFlight = true;
    var request = ++requestId, expired = false;
    var options = {method: 'GET', credentials: 'omit', cache: 'no-store'};
    if (typeof root.AbortController === 'function') try {
      controller = new root.AbortController();
      options.signal = controller.signal;
    } catch (_) { controller = null; }
    function current() { return active && !stopped && request === requestId; }
    function settled() {
      if (!current()) return false;
      inFlight = false; controller = null;
      if (watchdog !== null) root.clearTimeout(watchdog);
      watchdog = null;
      return true;
    }
    try {
      var reply = root.fetch('http://127.0.0.1:19182/kfc-store-account/v1/' +
        statusNonce, options);
      if (!reply || typeof reply.then !== 'function')
        throw new Error('native-account-status');
      watchdog = root.setTimeout(function () {
        if (!current() || !inFlight) return;
        expired = true; ++stranded; ++counters.statusErrors;
        ++requestId; inFlight = false; watchdog = null;
        var abort = controller; controller = null;
        if (abort) try { abort.abort(); } catch (_) {}
        if (stranded < 2) schedule(500);
      }, 2500);
      reply.then(function (response) {
        if (!current()) return null;
        if (!response || response.status !== 200 ||
            typeof response.json !== 'function')
          throw new Error('native-account-response');
        return response.json();
      }).then(function (value) {
        if (expired) { if (stranded) --stranded; return; }
        if (!settled()) return;
        applyStatus(value);
        if (pending || Date.now() - pendingAt < 15000)
          schedule(400);
        else schedule(3000);
      }, function () {
        if (expired) { if (stranded) --stranded; return; }
        if (!settled()) return;
        ++counters.statusErrors;
        schedule(pending ? 500 : 3000);
      });
    } catch (_) {
      if (settled()) { ++counters.statusErrors; schedule(1000); }
    }
  }
  function dispatch(value) {
    var now = Date.now();
    if (!matched || value !== matched || now < matchedAt ||
        now - matchedAt > 250) { ++counters.declined; return false; }
    matched = null;
    var same = identify({type: 'NAVIGATE', targetType: 'EMS_CATEGORY',
      target: value.category});
    if (!same || same.kind !== value.kind || same.detail !== value.detail ||
        !root.console || typeof root.console.warn !== 'function' ||
        sequence >= 0xffffffff || pending) {
      ++counters.declined; return false;
    }
    var next = sequence + 1;
    try {
      root.console.warn(PREFIX[value.kind] + nonce + '|' + value.detail +
        '|' + hex8(next) + (value.kind === 'sign_out' ? '' : '|1'));
    } catch (_) { ++counters.declined; return false; }
    sequence = next; pending = value.kind; pendingAt = now;
    mountedAction = value;
    ++counters.emitted; schedule(0);
    return true;
  }
  function arm(options) {
    if (active || !object(options) ||
        !HEX32.test(options.nonce) ||
        !HEX32.test(options.statusNonce) ||
        root.__kfcStoreNativeLoginArmedV1 !== true ||
        typeof root.fetch !== 'function') return false;
    stopped = false; polls = stranded = 0; revision = -1;
    nonce = options.nonce; statusNonce = options.statusNonce;
    active = true; schedule(0); return true;
  }
  function disarm() {
    stopped = true; active = false; nonce = statusNonce = '';
    nativePrepared = false;
    matched = mountedAction = null; pending = '';
    ++requestId; inFlight = false;
    if (timer !== null) root.clearTimeout(timer);
    if (watchdog !== null) root.clearTimeout(watchdog);
    timer = watchdog = null;
    if (controller) try { controller.abort(); } catch (_) {}
    controller = null;
  }
  function prepareNative() {
    var bootstrap = root.KfcStoreFamilyBootstrap;
    var delivery = root.KfcNativeDeliveryCaptured;
    var native = root.KfcTen20NativeAccount;
    try {
      var family = bootstrap && bootstrap.status();
      var captured = delivery && delivery.status();
      if (!active || stopped || !HEX32.test(nonce) ||
          !HEX32.test(statusNonce) ||
          root.__kfcStoreRuntimeFamilyActionCandidateV1 !== true ||
          root.__kfcNativeDynamicCandidateV1 !== true ||
          !family || family.state !== 3 || family.family !== 2 ||
          !captured || captured.state !== 3 ||
          !native || typeof native.arm !== 'function') return false;
      if (nativePrepared) return true;
      if (!native.arm({nonce: nonce, statusNonce: statusNonce})) return false;
      nativePrepared = true;
      return true;
    } catch (_) { return false; }
  }
  function switchToNative() {
    if (!prepareNative() || !nativePrepared) return false;
    try {
      disarm();
      return true;
    } catch (_) { return false; }
  }
  function status() {
    return {armed: active && !stopped, presses: counters.emitted,
      matches: counters.matched, declined: counters.declined,
      status: counters.status, statusErrors: counters.statusErrors,
      refreshes: counters.refreshes, revision: revision};
  }
  var api = Object.freeze({arm: arm, disarm: disarm,
    prepareNative: prepareNative,
    switchToNative: switchToNative,
    match: match, dispatch: dispatch, status: status});
  Object.defineProperty(root, 'KfcLegacyRuntimeAccount',
    {value: api, configurable: true});
  root.__kfcStoreLegacyAccountActionV1 = api;
})(typeof globalThis === 'object' ? globalThis : this);
