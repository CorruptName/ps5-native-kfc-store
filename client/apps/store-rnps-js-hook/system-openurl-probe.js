/* Read-only Store-thread navigation probe. The system and OTA bundles both
 * import global.base_dll; their LinkingPS wrappers retain its native module
 * object and read OpenURL at call time. This observes that shared method
 * without requiring the already-loaded system module table. It never changes
 * a URL, return value, exception, navigation decision, or install state. */
(function (root) {
  'use strict';
  var slot = '__kfcStoreSystemOpenUrlProbeV1';
  if (!root || root[slot]) return;

  var uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  var viewUrl = /^psgamestore:browse\?viewId=([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})&context=elysion$/i;
  var categoryUrl = /^psgamestore:browse\?categoryId=([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})&localizedKey=[^&]{0,80}&context=elysion$/i;
  var maxReports = 16;
  var maxMs = 300000;
  var nativeModule = null;
  var original = null;
  var wrapped = null;
  var expected = null;
  var timer = null;
  var began = 0;
  var emissions = 0;
  var last = '';
  // 0 idle, 1 observing, 2 unavailable shape, 3 stopped, 4 overwritten.
  var state = 0;
  // Count-only shape stage. 1 base, 2 modules, 3 linking module,
  // 4 own OpenURL descriptor, 5 writable, 6 callable, 7 OpenURLArg,
  // 8 CanOpenURL, 9 assignment, 10 exception. Zero means no shape failure.
  var shape = 0;
  var calls = 0, category = 0, detail = 0, confirmation = 0;
  var search = 0, signIn = 0, unmatched = 0, errors = 0;

  function bump(value) { return value < 65535 ? value + 1 : 65535; }
  function own(value, key) {
    return Reflect.apply(Object.prototype.hasOwnProperty, value, [key]);
  }
  function remember(id, kind) {
    if (typeof id !== 'string' || !uuid.test(id) ||
        own(expected, id.toLowerCase()))
      return false;
    expected[id.toLowerCase()] = kind;
    return true;
  }
  function report() {
    return 'kfcurl1|' + state + '|' + calls + '|' + category + '|' +
      detail + '|' + confirmation + '|' + search + '|' + signIn + '|' +
      unmatched + '|' + errors + '|' + shape;
  }
  function stopTimer() {
    if (timer !== null) { root.clearTimeout(timer); timer = null; }
  }
  function poll() {
    if (state !== 1) return;
    if (nativeModule.OpenURL !== wrapped) {
      state = 4;
      stopTimer();
      return;
    }
    var next = report();
    // System bundle #639 replaces log/info/debug with no-op functions.
    var sink = root.console && root.console.warn;
    if (next !== last && emissions < maxReports &&
        typeof sink === 'function') {
      try { sink.call(root.console, next); last = next; emissions = bump(emissions); }
      catch (_) { errors = bump(errors); }
    }
    if (Date.now() - began >= maxMs || emissions >= maxReports) {
      stopTimer();
      return;
    }
    timer = root.setTimeout(poll, 500);
  }
  function startTelemetry() {
    if (state !== 1 || typeof root.setTimeout !== 'function' ||
        typeof root.clearTimeout !== 'function') return false;
    stopTimer();
    began = Date.now();
    emissions = 0;
    last = '';
    poll();
    return true;
  }

  function install(categoryId) {
    if (state === 1) return nativeModule.OpenURL === wrapped;
    if (state !== 0 || typeof categoryId !== 'string' ||
        !uuid.test(categoryId) || !root.Reflect ||
        typeof root.Reflect.apply !== 'function') return false;
    try {
      var full = root.KfcFullOverlay;
      var adapter = root.__kfcStoreFetchAdapterV1;
      if (!full || typeof full.detailViewId !== 'function' ||
          typeof full.confirmationViewId !== 'function' ||
          typeof full.utilityViewIds !== 'function' ||
          !adapter || typeof adapter.syntheticCategoryPage !== 'function' ||
          typeof adapter.isSyntheticProductId !== 'function') return false;
      var page = adapter.syntheticCategoryPage(categoryId, 0, 1000);
      if (!page || !Array.isArray(page.products) || !page.products.length ||
          page.products.length > 1000 ||
          page.products.length !== page.totalNumProducts) return false;
      expected = Object.create(null);
      if (!remember(categoryId, 1)) return false;
      for (var i = 0; i < page.products.length; ++i) {
        var product = page.products[i];
        if (!product || typeof product.id !== 'string' ||
            !adapter.isSyntheticProductId(product.id) ||
            !remember(full.detailViewId(product.id), 2) ||
            !remember(full.confirmationViewId(product.id), 3)) {
          expected = null;
          return false;
        }
      }
      var utility = full.utilityViewIds();
      if (!utility || !remember(utility.search, 4)) return false;
      // Fixed synthetic action markers. These are observation targets only.
      if (!remember('4b464353-4541-8000-8004-4b4643534541', 4) ||
          !remember('4b464353-4947-8000-8005-4b4643534947', 5)) return false;
      var base = root.base_dll;
      if (!base) { shape = 1; state = 2; return false; }
      var modules = base && base.NativeModules;
      if (!modules) { shape = 2; state = 2; return false; }
      var candidate = modules && modules.VshNMApplicationLinkingPSModule;
      if (!candidate) { shape = 3; state = 2; return false; }
      var descriptor = candidate &&
        Object.getOwnPropertyDescriptor(candidate, 'OpenURL');
      if (!descriptor) { shape = 4; state = 2; return false; }
      if (!descriptor.writable) { shape = 5; state = 2; return false; }
      if (typeof descriptor.value !== 'function') {
        shape = 6; state = 2; return false;
      }
      if (typeof candidate.OpenURLArg !== 'function') {
        shape = 7; state = 2; return false;
      }
      if (typeof candidate.CanOpenURL !== 'function') {
        shape = 8; state = 2; return false;
      }
      nativeModule = candidate;
      original = descriptor.value;
      wrapped = function (url) {
        calls = bump(calls);
        var kind = 0;
        try {
          if (typeof url === 'string' && url.length <= 160) {
            var match = viewUrl.exec(url) || categoryUrl.exec(url);
            if (match && own(expected, match[1].toLowerCase()))
              kind = expected[match[1].toLowerCase()];
          }
          if (kind === 1) category = bump(category);
          else if (kind === 2) detail = bump(detail);
          else if (kind === 3) confirmation = bump(confirmation);
          else if (kind === 4) search = bump(search);
          else if (kind === 5) signIn = bump(signIn);
          else unmatched = bump(unmatched);
        } catch (_) { errors = bump(errors); }
        return Reflect.apply(original, this, arguments);
      };
      candidate.OpenURL = wrapped;
      if (candidate.OpenURL !== wrapped) {
        candidate.OpenURL = original;
        nativeModule = null;
        original = null;
        wrapped = null;
        shape = 9;
        state = 2;
        return false;
      }
      state = 1;
      startTelemetry();
      return true;
    } catch (_) {
      errors = bump(errors);
      shape = 10;
      if (nativeModule && wrapped && nativeModule.OpenURL === wrapped)
        nativeModule.OpenURL = original;
      nativeModule = null;
      original = null;
      wrapped = null;
      state = 2;
      return false;
    }
  }
  function stop() {
    stopTimer();
    if (nativeModule && wrapped && nativeModule.OpenURL === wrapped)
      nativeModule.OpenURL = original;
    nativeModule = null;
    original = null;
    wrapped = null;
    expected = null;
    state = 3;
  }
  function status() {
    return {state: state, calls: calls, category: category, detail: detail,
      confirmation: confirmation, search: search, signIn: signIn,
      unmatched: unmatched, errors: errors, shape: shape,
      emissions: emissions};
  }
  root[slot] = {install: install, startTelemetry: startTelemetry,
    stop: stop, status: status, report: report};
})(typeof globalThis !== 'undefined' ? globalThis : this);
