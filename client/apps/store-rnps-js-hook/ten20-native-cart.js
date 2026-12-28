/* Route the original 10.20 Store's cart icon to the seeded KFC install queue.
 * The top icon calls module #287 default.cart() without a checkout payload.
 * Calls with a payload retain the native checkout implementation. */
(function (root, makeApi) {
  'use strict';
  // Keep the live Cart export wrapper across repeated model evaluation.
  var api = root && root.KfcTen20NativeCart || makeApi(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KfcTen20NativeCart = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var CART_VIEW = '4b464355-544c-8000-8003-4b464355544c';
  var req = null, client = null, owner = null, current = null;
  var modules = null;
  var nativeBindings = null;
  var factory = null, factoryShim = null;
  var cartExport = null, originalCart = null, wrappedCart = null;
  var attached = false;
  var counts = {presses: 0, routed: 0, delegated: 0, rejected: 0};

  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }
  function bump(key) {
    if (counts[key] < 99) { counts[key] += 1; emit(); }
  }
  function emit() {
    var line = 'kfct20e|' + (attached ? 1 : 0) + '|' +
      (cartEntity() ? 1 : 0) + '|' + counts.presses + '|' +
      counts.routed + '|' + counts.delegated + '|' +
      counts.rejected;
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
      else if (root.console && typeof root.console.log === 'function')
        root.console.log(line);
    } catch (_) {}
  }
  function cartEntity() {
    if (!current || !current.cache ||
        typeof current.cache.has !== 'function' ||
        typeof current.cache.get !== 'function' ||
        !current.cache.has(CART_VIEW)) return null;
    var entity = current.cache.get(CART_VIEW);
    return object(entity) && entity.id === CART_VIEW &&
      entity.entityType === 'VIEW' &&
      entity.type === 'STORE_STANDARD_VIEW' ? entity : null;
  }
  function setCurrentExperience(value) {
    if (!attached || !owner || owner.client !== client ||
        !object(value) || !object(value.cache) ||
        typeof value.cache.has !== 'function' ||
        typeof value.cache.get !== 'function' ||
        !value.cache.has(CART_VIEW)) return false;
    current = value;
    if (!cartEntity()) { current = null; return false; }
    emit();
    return true;
  }
  function ownData(value, name) {
    if (!value || (typeof value !== 'object' &&
        typeof value !== 'function')) return null;
    try {
      var descriptor = Object.getOwnPropertyDescriptor(value, name);
      return descriptor && Object.prototype.hasOwnProperty.call(
        descriptor, 'value') ? descriptor.value : null;
    } catch (_) { return null; }
  }
  function dynamicNavigation() {
    if (!req || !req.c || !Array.isArray(req.m) ||
        !modules || !nativeBindings ||
        req.s !== nativeBindings.entryId ||
        req.m.length !== nativeBindings.moduleCount ||
        Object.keys(req.c).length > 4096 ||
        !root.__kfcNativeOptionalRolesV1 ||
        typeof root.__kfcNativeOptionalRolesV1.inspect !== 'function')
      return {ambiguous: true};
    // Chrome can load NavigationService after Cart attaches. Recheck the
    // current Store-owned relation, then use only the unique live cached
    // role. Never promote an ID remembered from another Store evaluation.
    var live = root.__kfcNativeOptionalRolesV1.inspect(
      req, client, nativeBindings);
    if (!live || live.owner !== modules.owner ||
        live.cart !== modules.cart ||
        !req.c[live.owner] ||
        ownData(ownData(req.c[live.owner], 'exports'), 'client') !== client ||
        (Number.isInteger(modules.route) &&
         live.route !== modules.route)) return {ambiguous: true};
    var keys = Object.keys(req.c), found = null, foundId = -1;
    for (var i = 0; i < keys.length; ++i) {
      if (!/^(0|[1-9][0-9]{0,3})$/.test(keys[i])) continue;
      var id = Number(keys[i]), module = req.c[keys[i]];
      if (id >= req.m.length || !module || ownData(module, 'i') !== id)
        continue;
      var exports = ownData(module, 'exports');
      var names = ['NavigationService', 'default'], match = null;
      for (var n = 0; n < names.length; ++n) {
        var service = ownData(exports, names[n]);
        var ref = ownData(service, 'navigatorRef');
        var mounted = ownData(ref, 'current');
        if (typeof ownData(service, 'navigate') !== 'function' ||
            typeof ownData(service, 'getCurrentRoute') !== 'function' ||
            typeof ownData(mounted, 'dispatch') !== 'function') continue;
        if (match && match !== service) return {ambiguous: true};
        match = service;
      }
      if (!match) continue;
      if (found) return {ambiguous: true};
      found = match; foundId = id;
    }
    if (found && live.navigation !== foundId)
      return {ambiguous: true};
    if (!found && Number.isInteger(live.navigation))
      return {ambiguous: true};
    return {service: found, route: live.route};
  }
  function nativeSelectCart() {
    // The live Store handler already routes exact seeded EMS_VIEW links.
    var hooks = client && client.hooks;
    if (!hooks || typeof hooks.onSelect !== 'function') return false;
    return root.Reflect.apply(hooks.onSelect, hooks,
      [{type:'EMS_VIEW', id:CART_VIEW, args:[]}]) !== false;
  }
  function navigateCart() {
    if (!attached || !owner || owner.client !== client || !cartEntity())
      return false;
    try {
      if (root.__kfcNativeDynamicCandidateV1 === true) {
        var selected = dynamicNavigation();
        if (selected.ambiguous) return false;
        if (!selected.service) return nativeSelectCart();
        var cachedRoute = Number.isInteger(selected.route) &&
          req.c[selected.route];
        var routeExports = cachedRoute &&
          ownData(cachedRoute, 'exports');
        var routeNames = ownData(routeExports, 'ROUTE');
        if (!cachedRoute || cachedRoute.i !== selected.route ||
            ownData(routeNames, 'STANDALONE_VIEW') !== 'StandaloneView')
          return false;
        return root.Reflect.apply(selected.service.navigate,
          selected.service, ['StandaloneView',
            {link: 'EMS_VIEW:' + CART_VIEW,
              isInternalDeeplink: true}]) !== false;
      }
      var routes = req(modules.route), navigation = req(modules.navigation);
      var service = navigation && navigation.NavigationService;
      if (!routes || !routes.ROUTE ||
          routes.ROUTE.STANDALONE_VIEW !== 'StandaloneView' ||
          !service || !service.navigatorRef ||
          !service.navigatorRef.current ||
          typeof service.navigatorRef.current.dispatch !== 'function' ||
          typeof service.navigate !== 'function' ||
          !root.Reflect || typeof root.Reflect.apply !== 'function')
        return false;
      return root.Reflect.apply(service.navigate, service,
        ['StandaloneView', {link: 'EMS_VIEW:' + CART_VIEW,
          isInternalDeeplink: true}]) !== false;
    } catch (_) { return false; }
  }
  function decorate(exports) {
    var value = exports && exports.default;
    var descriptor = value &&
      Object.getOwnPropertyDescriptor(value, 'cart');
    if (!object(value) || !descriptor || !descriptor.writable ||
        typeof descriptor.value !== 'function') return false;
    originalCart = descriptor.value;
    wrappedCart = function () {
      if (attached && arguments.length === 0) {
        bump('presses');
        if (navigateCart()) { bump('routed'); return true; }
        bump('rejected');
        return false;
      }
      bump('delegated');
      return root.Reflect.apply(originalCart, this, arguments);
    };
    try {
      Object.defineProperty(value, 'cart', {
        value: wrappedCart, writable: true, configurable: true,
        enumerable: descriptor.enumerable
      });
      if (value.cart !== wrappedCart) return false;
    } catch (_) { return false; }
    cartExport = value;
    return true;
  }
  function attach(candidate, storeClient, bindings) {
    if (attached || typeof candidate !== 'function' ||
        !Array.isArray(candidate.m) || !object(candidate.c) ||
        !object(storeClient) || !root.Reflect ||
        typeof root.Reflect.apply !== 'function') return false;
    var selected = null;
    if (root.__kfcNativeDynamicCandidateV1 === true &&
        root.__kfcNativeOptionalRolesV1 &&
        typeof root.__kfcNativeOptionalRolesV1.inspect === 'function')
      selected = root.__kfcNativeOptionalRolesV1.inspect(
        candidate, storeClient, bindings);
    else if (root.__kfcNativeDynamicCandidateV1 !== true &&
        candidate.s === 600 && candidate.m.length === 1778 &&
        candidate.c[49] && candidate.c[49].i === 49 &&
        candidate.c[49].exports &&
        candidate.c[49].exports.client === storeClient)
      selected = {owner: 49, navigation: 82, route: 186,
        cart: 287};
    if (!selected || !Number.isInteger(selected.owner) ||
        !candidate.c[selected.owner] ||
        candidate.c[selected.owner].exports.client !== storeClient ||
        (root.__kfcNativeDynamicCandidateV1 === true ?
          [selected.cart] : [selected.navigation, selected.route,
            selected.cart]).some(function (index) {
          return !Number.isInteger(index) || index < 0 ||
            index >= candidate.m.length ||
            typeof candidate.m[index] !== 'function';
        }) || (root.__kfcNativeDynamicCandidateV1 === true &&
          !candidate.c[selected.cart]))
      return false;
    req = candidate; client = storeClient;
    modules = selected; owner = candidate.c[selected.owner].exports;
    nativeBindings = root.__kfcNativeDynamicCandidateV1 === true ?
      bindings : null;
    attached = true;
    if (candidate.c[modules.cart]) {
      if (candidate.c[modules.cart].i !== modules.cart ||
          !decorate(candidate.c[modules.cart].exports)) {
        detach(); return false;
      }
    } else {
      factory = candidate.m[modules.cart];
      factoryShim = function (module) {
        if (req && req.m[modules.cart] === factoryShim)
          req.m[modules.cart] = factory;
        var result = root.Reflect.apply(factory, this, arguments);
        if (attached && !decorate(module && module.exports)) detach();
        return result;
      };
      try {
        candidate.m[modules.cart] = factoryShim;
        if (candidate.m[modules.cart] !== factoryShim)
          throw new TypeError('cart factory is fixed');
      } catch (_) { detach(); return false; }
    }
    if (storeClient && storeClient.currentExperience) {
      var observed = storeClient.currentExperience;
      if (typeof observed.then === 'function')
        observed.then(function (value) {
          if (attached && client === storeClient)
            setCurrentExperience(value);
        }, function () {});
      else setCurrentExperience(observed);
    }
    emit();
    return true;
  }
  function detach() {
    attached = false;
    current = null;
    try {
      if (req && modules && factoryShim &&
          req.m[modules.cart] === factoryShim)
        req.m[modules.cart] = factory;
      if (cartExport && cartExport.cart === wrappedCart)
        cartExport.cart = originalCart;
    } catch (_) {}
    req = client = owner = modules = nativeBindings = factory =
      factoryShim = null;
    cartExport = originalCart = wrappedCart = null;
    emit();
  }
  function status() {
    return {attached: attached, cacheReady: !!cartEntity(),
      presses: counts.presses, routed: counts.routed,
      delegated: counts.delegated, rejected: counts.rejected};
  }
  return {attach: attach, setCurrentExperience: setCurrentExperience,
    detach: detach, status: status, cartViewId: CART_VIEW};
});
