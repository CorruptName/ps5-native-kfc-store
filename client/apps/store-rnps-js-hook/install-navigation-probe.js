/* Read-only diagnostic for a synthetic Store detail CTA reaching OTA module
 * #524 executeActions. A matching action is not proof of a physical press and
 * never authorizes an install. It delegates the original action unchanged. */
(function (root) {
  'use strict';
  var slot = '__kfcStoreInstallNavigationProbeV1';
  if (!root || root[slot]) return;
  var prefix = 'KF0000-KFCB00000_00-';
  var confirmation = /^([0-9a-f]{8})-([0-9a-f]{4})-8([0-9a-f]{3})-8([0-9a-f])00-4b4643494e53$/;
  var state = 'idle';
  var table = null, previousFactory = null, factoryShim = null;
  var actionExport = null, previousExecute = null, executeShim = null;
  var storeRequire = null, systemNavigatorRef = null;
  var systemCaptureAttempted = false;
  var calls = 0, matches = 0, errors = 0;
  var lastProduct = '', lastView = '';
  var lastActionType = '', lastTargetType = '';
  var lastRouteSource = 'none', lastRouteName = 'none';
  var lastRouteLink = '-';
  var detail = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]00-4b4643444554$/;

  function bump(value) { return value < 65535 ? value + 1 : value; }
  function own(object, key) {
    return Reflect.apply(Object.prototype.hasOwnProperty, object, [key]);
  }
  function selected(actions) {
    if (!Array.isArray(actions) || actions.length !== 1 || !actions[0] ||
        actions[0].type !== 'NAVIGATE' ||
        actions[0].targetType !== 'EMS_VIEW' ||
        typeof actions[0].target !== 'string') return null;
    var view = actions[0].target;
    var parts = confirmation.exec(view);
    if (!parts) return null;
    var product = prefix +
      (parts[1] + parts[2] + parts[3] + parts[4]).toUpperCase();
    var adapter = root.__kfcStoreFetchAdapterV1;
    if (!adapter || typeof adapter.syntheticDetailViewId !== 'function')
      return null;
    var detail = adapter.syntheticDetailViewId(product);
    if (typeof detail !== 'string' || detail.length !== 36 ||
        detail.slice(0, 24) + '4b4643494e53' !== view) return null;
    return {product: product, view: view};
  }
  function ownValue(object, key) {
    if (!object || (typeof object !== 'object' &&
        typeof object !== 'function')) return null;
    var descriptor = Object.getOwnPropertyDescriptor(object, key);
    return descriptor && own(descriptor, 'value') ? descriptor.value : null;
  }
  function captureSystemRef() {
    if (systemCaptureAttempted) return;
    systemCaptureAttempted = true;
    try {
      // The system App returns a hook-free element tree. Its fourth child
      // carries the mounted #1501 navigator ref, also used by account routing.
      var app = ownValue(ownValue(root, 'application'), 'default');
      if (typeof app !== 'function') return;
      var element = Reflect.apply(app, undefined, []);
      for (var i = 0; i < 4; ++i)
        element = ownValue(ownValue(element, 'props'), 'children');
      var ref = ownValue(element, 'ref');
      if (ref && typeof ref === 'object' && own(ref, 'current'))
        systemNavigatorRef = ref;
    } catch (_) { errors = bump(errors); }
  }
  function linkText(link) {
    if (typeof link === 'string') return link;
    if (link && typeof link === 'object' && link.type === 'EMS_VIEW' &&
        typeof link.id === 'string') return 'EMS_VIEW:' + link.id;
    return '';
  }
  function activeRoute(source, nav) {
    var routes = nav && nav.routes;
    var index = nav && nav.index;
    if (!Array.isArray(routes) || routes.length < 1 || routes.length > 64 ||
        typeof index !== 'number' || Math.floor(index) !== index ||
        index < 0 || index >= routes.length) return null;
    var top = routes[index];
    if (!top || typeof top !== 'object') return null;
    var name = top.routeName === 'StandaloneView' ?
      'StandaloneView' : top.routeName === 'Main' ? 'Main' : 'other';
    var link = linkText(top.params && top.params.link);
    var id = link.slice(9);
    return {source: source, name: name,
      link: name === 'StandaloneView' &&
        link.indexOf('EMS_VIEW:') === 0 && detail.test(id) ? id : '-'};
  }
  function routeSnapshot() {
    if (!systemNavigatorRef) captureSystemRef();
    var current = systemNavigatorRef && systemNavigatorRef.current;
    var system = activeRoute('system', current &&
      (current._navState || (current.state && current.state.nav)));
    if (system && system.name !== 'Main') return system;
    var cached = storeRequire && storeRequire.c && storeRequire.c[86];
    var service = cached && cached.i === 86 && cached.exports &&
      cached.exports.NavigationService;
    var ref = service && service.navigatorRef &&
      service.navigatorRef.current;
    var ota = activeRoute('ota', ref && ref.state && ref.state.nav);
    return ota || system || {source: 'none', name: 'none', link: '-'};
  }
  function decorate(exports) {
    var descriptor = exports &&
      Object.getOwnPropertyDescriptor(exports, 'executeActions');
    if (!descriptor || !descriptor.writable ||
        typeof descriptor.value !== 'function') {
      state = 'unsupported_export';
      return;
    }
    var prior = descriptor.value;
    var next = function (actions) {
      calls = bump(calls);
      if (state === 'ready') {
        try {
          var match = selected(actions);
          if (match) {
            var route = {source: 'none', name: 'none', link: '-'};
            try { route = routeSnapshot(); }
            catch (_) { errors = bump(errors); }
            matches = bump(matches);
            lastProduct = match.product;
            lastView = match.view;
            lastActionType = 'NAVIGATE';
            lastTargetType = 'EMS_VIEW';
            lastRouteSource = route.source;
            lastRouteName = route.name;
            lastRouteLink = route.link;
          }
        } catch (_) { errors = bump(errors); }
      }
      return Reflect.apply(prior, this, arguments);
    };
    try {
      exports.executeActions = next;
      if (exports.executeActions !== next) throw new Error('readonly');
      actionExport = exports;
      previousExecute = prior;
      executeShim = next;
      state = 'ready';
    } catch (_) { state = 'unsupported_export'; }
  }
  function armVisualOnly() {
    if (state !== 'idle' || !root.Reflect ||
        typeof root.Reflect.apply !== 'function') return false;
    state = 'armed';
    return true;
  }
  function captureVisualLoader(req) {
    if (state !== 'armed' || typeof req !== 'function' || req.s !== 606 ||
        !Array.isArray(req.m) || req.m.length !== 1774 ||
        typeof req.m[606] !== 'function' ||
        typeof req.m[524] !== 'function' || !req.c ||
        !req.c[606] || req.c[606].i !== 606) return false;
    storeRequire = req;
    captureSystemRef();
    if (own(req.c, 524)) {
      var cachedAction = req.c[524];
      if (!cachedAction || cachedAction.i !== 524) return false;
      state = 'captured';
      decorate(cachedAction.exports);
      return state === 'ready';
    }
    table = req.m;
    previousFactory = table[524];
    factoryShim = function (module, exports, innerRequire) {
      if (table[524] === factoryShim) table[524] = previousFactory;
      var result = Reflect.apply(previousFactory, this,
        [module, exports, innerRequire]);
      if (state === 'captured') decorate(module && module.exports);
      return result;
    };
    try {
      table[524] = factoryShim;
      state = table[524] === factoryShim ? 'captured' : 'unsupported_table';
      return state === 'captured';
    } catch (_) { state = 'unsupported_table'; return false; }
  }
  function finishBundle() { if (state === 'armed') state = 'entry_missed'; }
  function uninstall() {
    if (table && factoryShim && table[524] === factoryShim)
      try { table[524] = previousFactory; } catch (_) { errors = bump(errors); }
    if (actionExport && executeShim &&
        actionExport.executeActions === executeShim)
      try { actionExport.executeActions = previousExecute; }
      catch (_) { errors = bump(errors); }
    storeRequire = null;
    systemNavigatorRef = null;
    state = 'stopped';
  }
  function status() {
    return {state: state, calls: calls, matches: matches, errors: errors,
      lastProduct: lastProduct, lastView: lastView,
      lastActionType: lastActionType, lastTargetType: lastTargetType,
      lastRouteSource: lastRouteSource, lastRouteName: lastRouteName,
      lastRouteLink: lastRouteLink};
  }
  root[slot] = {armVisualOnly: armVisualOnly,
    captureVisualLoader: captureVisualLoader, finishBundle: finishBundle,
    uninstall: uninstall, status: status};
})(typeof globalThis !== 'undefined' ? globalThis : this);
