/* Read-only shape probe for the active Elysion route. The caller supplies the
 * already captured, verified OTA require function after the Store bundle has
 * mounted. No navigation action, timer, network request, or state write occurs.
 * Only fixed numeric shape data is logged; route keys/params stay private. */
(function (root) {
  'use strict';
  var slot = '__kfcStoreLiveRouteShapeProbeV1';
  if (!root || root[slot]) return;
  var attempts = 0, routeKind = 0, depth = 0, index = 0;
  var keyPresent = 0, methods = 0, matches = 0, errors = 0;

  function ownValue(object, key) {
    if (!object || (typeof object !== 'object' &&
        typeof object !== 'function')) return undefined;
    var descriptor = Object.getOwnPropertyDescriptor(object, key);
    return descriptor && Object.prototype.hasOwnProperty.call(descriptor,
      'value') ? descriptor.value : undefined;
  }
  function boundedInt(value, limit) {
    return typeof value === 'number' && isFinite(value) &&
      Math.floor(value) === value && value >= 0 && value <= limit;
  }
  function status() {
    return {attempts: attempts, routeKind: routeKind, depth: depth,
      index: index, keyPresent: keyPresent, methods: methods,
      matches: matches, errors: errors};
  }
  function report() {
    return 'kfcvr1|' + attempts + '|' + routeKind + '|' + depth +
      '|' + index + '|' + keyPresent + '|' + methods + '|' +
      matches + '|' + errors;
  }
  function inspect(requireStore) {
    attempts = attempts < 65535 ? attempts + 1 : attempts;
    routeKind = depth = index = keyPresent = methods = matches = errors = 0;
    try {
      if (typeof requireStore !== 'function') return false;
      var routeExports = requireStore(178);
      var names = routeExports && routeExports.ROUTE;
      if (!names || names.MAIN !== 'Main' ||
          names.STANDALONE_VIEW !== 'StandaloneView') return false;
      var exports = requireStore(86);
      var service = exports && exports.NavigationService;
      if (!service || typeof service !== 'object') return false;
      if (typeof ownValue(service, 'getCurrentRoute') === 'function')
        methods |= 1;
      if (typeof ownValue(service, 'setParams') === 'function')
        methods |= 2;
      if (typeof ownValue(service, 'navigate') === 'function')
        methods |= 4;
      if (typeof ownValue(service, 'replace') === 'function')
        methods |= 8;
      var ref = ownValue(service, 'navigatorRef');
      var current = ownValue(ref, 'current');
      if (!current) return false;
      if (typeof ownValue(current, 'dispatch') === 'function' ||
          typeof ownValue(Object.getPrototypeOf(current), 'dispatch') ===
            'function') methods |= 16;
      var state = ownValue(current, 'state');
      var nav = ownValue(state, 'nav');
      var routes = ownValue(nav, 'routes');
      var active = ownValue(nav, 'index');
      if (!Array.isArray(routes) || routes.length < 1 ||
          routes.length > 64 || !boundedInt(active, routes.length - 1))
        return false;
      depth = routes.length;
      index = active;
      var route = routes[active];
      if (!route || typeof route !== 'object') return false;
      var routeName = ownValue(route, 'routeName');
      routeKind = routeName === names.MAIN ? 1 :
        routeName === names.STANDALONE_VIEW ? 2 : 3;
      var key = ownValue(route, 'key');
      keyPresent = typeof key === 'string' && key.length > 0 &&
        key.length <= 128 ? 1 : 0;
      if (methods & 1) {
        var observed = Reflect.apply(ownValue(service, 'getCurrentRoute'),
          service, []);
        matches = observed === route ? 1 : 0;
      }
      return true;
    } catch (_) {
      errors = errors < 65535 ? errors + 1 : errors;
      return false;
    } finally {
      var sink = root.console && root.console.warn;
      if (typeof sink === 'function') {
        try { sink.call(root.console, report()); } catch (_) {}
      }
    }
  }
  root[slot] = {inspect: inspect, status: status, report: report};
})(typeof globalThis !== 'undefined' ? globalThis : this);
