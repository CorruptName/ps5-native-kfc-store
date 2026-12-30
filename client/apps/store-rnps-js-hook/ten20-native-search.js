/* Private 10.20 native Store Search. Installs only after the captured 10.20
 * loader is identified by the caller and the exact module shape is present.
 * Reuses the nonce-bound native IME mailbox. Query text is never logged. */
(function (root, makeApi) {
  'use strict';
  // Preserve the API that owns a live Search export and mailbox nonce when
  // model stages are evaluated again in the same Store executor.
  var api = root && root.KfcTen20NativeSearch || makeApi(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KfcTen20NativeSearch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var SEARCH_VIEW = '4b464355-544c-8000-8001-4b464355544c';
  var NONCE = /^[0-9a-f]{32}$/;
  var PRODUCT = /^KF0000-KFCB00000_00-[A-F0-9]{16}$/;
  var ART = /^https?:\/\/[^\/?#@\s]+\/[^#@\s]*$/i;
  var MAX_PRODUCTS = 1000;
  var PAGE_SIZE = 8;
  var MAX_PAGES = Math.ceil(MAX_PRODUCTS / PAGE_SIZE);
  var req = null, owner = null, client = null, storeSafe = null;
  var modules = null, nativeBindings = null;
  var current = null, active = false, armed = false, nonce = '';
  var sequence = 0, lastPressAt = 0;
  var factoryShim = null, originalFactory = null;
  var searchExport = null, originalSearch = null, wrappedSearch = null;
  var utilityShim = null, counters = {presses: 0, results: 0, rejected: 0,
    errors: 0};
  // kfcsrch2: attach state/reason, submit state/reason, navigation
  // mode/reason, presses/results/errors. All fields are decimal 0..99.
  // Attach reasons: 1 already active elsewhere, 2 invalid inputs or an
  // occupied utility adapter, 3 role refusal, 4 factory shape, 5 owner,
  // 6 uncached utility, 7 export decoration, 8 lazy factory write,
  // 9 exception. Submit reasons: 1 precondition, 2 catalog, 3 matching,
  // 4 views, 5 factory, 6 registration, 7 navigation, 8 exception.
  // Navigation reasons: 1 stale loader, 2 owner/role, 3 ambiguous service,
  // 4 route, 5 fallback hook, 6 native call, 7 result entity.
  var diagnostic = {attachState:0, attachReason:0, submitState:0,
    submitReason:0, navigateMode:0, navigateReason:0};
  var lastReport = '';
  function bounded(value) {
    return Number.isInteger(value) && value >= 0 ?
      Math.min(value, 99) : 99;
  }
  function emitDiagnostic() {
    if (root.__kfcNativeDynamicCandidateV1 !== true) return;
    var line = 'kfcsrch2|' + bounded(diagnostic.attachState) + '|' +
      bounded(diagnostic.attachReason) + '|' +
      bounded(diagnostic.submitState) + '|' +
      bounded(diagnostic.submitReason) + '|' +
      bounded(diagnostic.navigateMode) + '|' +
      bounded(diagnostic.navigateReason) + '|' +
      bounded(counters.presses) + '|' +
      bounded(counters.results) + '|' + bounded(counters.errors);
    if (line === lastReport) return;
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function') {
        lastReport = line;
        root.__kfcTen20NativeDiagnosticLogV1(line);
      }
    } catch (_) {}
  }
  function refuseAttach(reason) {
    diagnostic.attachState = 1;
    diagnostic.attachReason = reason;
    emitDiagnostic();
    return false;
  }
  function navigationStatus(mode, reason) {
    diagnostic.navigateMode = mode;
    diagnostic.navigateReason = reason;
    return false;
  }

  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }
  function id(kind, number) {
    var value = (kind * 1048576 + number).toString(16);
    return 'cafe1022-0000-5000-8000-' +
      ('000000000000' + value).slice(-12);
  }
  function component(kind, number, type, x, y, width, height, attrs) {
    var componentId = id(kind, number) + '-001-en-GB';
    var zoneId = id(kind + 10, number);
    return { id: componentId, name: 'KFC Search ' + type,
      componentType: type, zoneId: zoneId, offsetX: x, offsetY: y,
      offsetZ: 2, width: width, height: height, attributes: attrs,
      telemetryData: { emsComponentId: componentId, emsZoneId: zoneId },
      criteriaGroups: { text: '' } };
  }
  function text(kind, number, value, x, y, width, height, attrs) {
    var attributes = { text: value, isFocusable: false, isButton: false,
      fontSize: 'SizeNormal', reportingName: 'KFC Search text',
      sendAnalyticsImpression: false };
    if (attrs) for (var key in attrs)
      if (Object.prototype.hasOwnProperty.call(attrs, key))
        attributes[key] = attrs[key];
    return component(kind, number, 'SIMPLE-TEXT', x, y, width,
      height, attributes);
  }
  function image(product, index, x, y, detailId, first) {
    var images = product.media.images, url = '';
    for (var i = 0; i < images.length; ++i)
      if (images[i] && images[i].type === 'GAMEHUB_COVER_ART') {
        url = images[i].url; break;
      }
    if (!url) url = images[0].url;
    var link = 'EMS_VIEW:' + detailId;
    var result = component(4, index, 'IMAGE', x, y, 350, 210,
      { imageUrl: url, altText: product.name, isFocusable: true,
        link: link, defaultFocus: first ? 1 : undefined,
        reportingName: 'KFC Search result',
        sendAnalyticsImpression: false });
    result.telemetryData.interactLink = link;
    return result;
  }
  function products() {
    if (!object(storeSafe) || !Array.isArray(storeSafe.categoryPages))
      return null;
    var result = [], seen = Object.create(null);
    for (var p = 0; p < storeSafe.categoryPages.length; ++p) {
      var page = storeSafe.categoryPages[p];
      if (!page || !Array.isArray(page.products)) return null;
      for (var q = 0; q < page.products.length; ++q) {
        var product = page.products[q];
        if (!object(product) || !PRODUCT.test(product.id) ||
            typeof product.name !== 'string' || !product.name.length ||
            product.name.length > 200 ||
            !object(product.media) || !Array.isArray(product.media.images) ||
            !product.media.images.length) return null;
        for (var a = 0; a < product.media.images.length; ++a) {
          var art = product.media.images[a];
          if (!object(art) || typeof art.url !== 'string' ||
              art.url.length > 2000 || !ART.test(art.url)) return null;
        }
        if (!seen[product.id]) { result.push(product); seen[product.id] = true; }
        if (result.length > MAX_PRODUCTS) return null;
      }
    }
    return result;
  }
  function validQuery(value) {
    return typeof value === 'string' && value.length >= 1 &&
      value.length <= 80 && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value) &&
      value.trim().length > 0;
  }
  function matching(query, catalog) {
    var words = query.toLowerCase().trim().split(/\s+/);
    if (words.length > 8) return null;
    var matches = [];
    for (var i = 0; i < catalog.length; ++i) {
      var item = catalog[i], name = item.name.toLowerCase();
      var hit = true;
      for (var w = 0; w < words.length; ++w)
        if (name.indexOf(words[w]) < 0) { hit = false; break; }
      if (hit) matches.push({product: item,
        rank: name === query.toLowerCase().trim() ? 0 :
          name.indexOf(query.toLowerCase().trim()) === 0 ? 1 : 2,
        index: i});
    }
    matches.sort(function (a, b) {
      return a.rank - b.rank || a.index - b.index;
    });
    return matches.map(function (item) { return item.product; });
  }
  function buildViews(query, matches, cache) {
    var count = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
    if (count > MAX_PAGES) throw new TypeError('too many Search pages');
    var views = [];
    for (var page = 0; page < count; ++page) {
      var viewId = id(1, page + 1);
      var children = [text(2, page + 1, 'Search results', 172, 90,
        1576, 70, {fontSize: 'SizeLarge'}),
        text(3, page + 1, query, 172, 160, 1576, 48)];
      var chunk = matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
      if (!chunk.length)
        children.push(text(5, page + 1, 'No matching packages',
          172, 270, 1200, 60));
      for (var i = 0; i < chunk.length; ++i) {
        var product = chunk[i], detailId =
          root.KfcTen20NativeRoutes.detailViewId(product.id);
        if (!cache.has(detailId))
          throw new TypeError('Search detail absent from native cache');
        var x = 172 + (i % 4) * 390;
        var y = 250 + Math.floor(i / 4) * 290;
        children.push(image(product, page * PAGE_SIZE + i + 1,
          x, y, detailId, i === 0));
        children.push(text(6, page * PAGE_SIZE + i + 1,
          product.name, x, y + 218, 350, 50));
      }
      if (page + 1 < count)
        children.push(text(7, page + 1, 'Next results', 1450, 740,
          300, 50, {isFocusable: true, isButton: true,
            link: 'EMS_VIEW:' + id(1, page + 2), defaultFocus: 99}));
      views.push({ id: viewId, type: 'STORE_STANDARD_VIEW',
        entityType: 'VIEW', blueprintId: id(8, page + 1),
        attributes: {width: 1920, height: 820, offsetX: 0,
          offsetY: 0, offsetZ: 0, reportingName: 'KFC Search',
          fixedExperience: false, fixedVC: false},
        extendedAttributes: {pixelDensity: 2}, children: children,
        hasExperiment: false, telemetryData: {emsViewId: viewId},
        criteriaGroups: {text: ''} });
    }
    return views;
  }
  function observeCurrent() {
    try {
      if (!client || !client.currentExperience ||
          !root.Promise || typeof root.Promise.resolve !== 'function')
        return false;
      var expectedClient = client;
      root.Promise.resolve(client.currentExperience).then(function (value) {
        if (client === expectedClient) setCurrentExperience(value);
      }, function () { counters.errors++; });
      return true;
    } catch (_) { counters.errors++; return false; }
  }
  function setCurrentExperience(value) {
    if (!active || !owner || owner.client !== client ||
        !value || !value.cache ||
        typeof value.cache.has !== 'function' ||
        typeof value.cache.set !== 'function') return false;
    current = value;
    return true;
  }
  function ownData(value, name) {
    if (!value || (typeof value !== 'object' &&
        typeof value !== 'function')) return undefined;
    try {
      var descriptor = Object.getOwnPropertyDescriptor(value, name);
      return descriptor && Object.prototype.hasOwnProperty.call(
        descriptor, 'value') ? descriptor.value : undefined;
    } catch (_) { return undefined; }
  }
  function dynamicNavigation(viewId) {
    if (!nativeBindings || !req || !req.c || !Array.isArray(req.m) ||
        req.s !== nativeBindings.entryId ||
        req.m.length !== nativeBindings.moduleCount ||
        Object.keys(req.c).length > 4096 || !modules ||
        !root.__kfcNativeOptionalRolesV1 ||
        typeof root.__kfcNativeOptionalRolesV1.inspect !== 'function')
      return navigationStatus(3, 1);
    var live = root.__kfcNativeOptionalRolesV1.inspect(req, client,
      nativeBindings);
    if (!live || live.owner !== modules.owner ||
        live.utility !== modules.utility ||
        live.factory !== modules.factory ||
        !req.c[live.owner] ||
        ownData(ownData(req.c[live.owner], 'exports'), 'client') !== client)
      return navigationStatus(3, 2);
    var keys = Object.keys(req.c), found = null, foundId = -1;
    for (var i = 0; i < keys.length; ++i) {
      if (!/^(0|[1-9][0-9]{0,3})$/.test(keys[i])) continue;
      var id = Number(keys[i]);
      if (id >= req.m.length) continue;
      var module = ownData(req.c, keys[i]);
      if (!module || ownData(module, 'i') !== id) continue;
      var exports = ownData(module, 'exports');
      var names = ['NavigationService', 'default'], match = null;
      for (var n = 0; n < names.length; ++n) {
        var service = ownData(exports, names[n]);
        var ref = ownData(service, 'navigatorRef');
        var mounted = ownData(ref, 'current');
        if (typeof ownData(service, 'navigate') !== 'function' ||
            typeof ownData(service, 'getCurrentRoute') !== 'function' ||
            typeof ownData(mounted, 'dispatch') !== 'function') continue;
        if (match && match !== service)
          return navigationStatus(3, 3);
        match = service;
      }
      if (!match) continue;
      if (found) return navigationStatus(3, 3);
      found = match; foundId = id;
    }
    if (!found) {
      if (Number.isInteger(live.navigation))
        return navigationStatus(3, 3);
      // A Store with no observed navigator can use its existing onSelect
      // path. A duplicate observed service always refuses above.
      var hooks = client && client.hooks;
      if (!hooks || typeof hooks.onSelect !== 'function')
        return navigationStatus(3, 5);
      diagnostic.navigateMode = 3;
      diagnostic.navigateReason = 6;
      if (root.Reflect.apply(hooks.onSelect, hooks,
          [{type:'EMS_VIEW', id:viewId, args:[]}]) === false)
        return false;
      diagnostic.navigateMode = 1;
      diagnostic.navigateReason = 0;
      return true;
    }
    if (live.navigation !== foundId ||
        !Number.isInteger(live.route) ||
        live.route < 0 || live.route >= req.m.length ||
        !req.c[live.route] ||
        ownData(req.c[live.route], 'i') !== live.route ||
        ownData(ownData(ownData(req.c[live.route], 'exports'), 'ROUTE'),
          'STANDALONE_VIEW') !== 'StandaloneView')
      return navigationStatus(3, 4);
    diagnostic.navigateMode = 3;
    diagnostic.navigateReason = 6;
    if (root.Reflect.apply(found.navigate, found,
      ['StandaloneView', {link:'EMS_VIEW:' + viewId,
        isInternalDeeplink:true}]) === false) return false;
    diagnostic.navigateMode = 2;
    diagnostic.navigateReason = 0;
    return true;
  }
  function navigate(viewId) {
    if (root.__kfcNativeDynamicCandidateV1 === true) {
      // Search results are inserted into the current client cache. A
      // uniquely loaded native navigator must open their exact Store view;
      // onSelect returning true alone does not prove a route was displayed.
      if (!current || !current.cache ||
          typeof current.cache.get !== 'function')
        return navigationStatus(3, 7);
      var entity = current.cache.get(viewId);
      if (!object(entity) || entity.id !== viewId ||
          entity.entityType !== 'VIEW' ||
          entity.type !== 'STORE_STANDARD_VIEW')
        return navigationStatus(3, 7);
      return dynamicNavigation(viewId);
    }
    var routes = req(modules.route), navigation = req(modules.navigation);
    var service = navigation && navigation.NavigationService;
    if (!routes || !routes.ROUTE ||
        routes.ROUTE.STANDALONE_VIEW !== 'StandaloneView' ||
        !service || !service.navigatorRef ||
        !service.navigatorRef.current ||
        typeof service.navigatorRef.current.dispatch !== 'function' ||
        typeof service.navigate !== 'function') return false;
    return Reflect.apply(service.navigate, service,
      ['StandaloneView', {link: 'EMS_VIEW:' + viewId,
        isInternalDeeplink: true}]) !== false;
  }
  function submitSearchQuery(query) {
    if (!active || !armed || !validQuery(query) ||
        !owner || owner.client !== client || !current ||
        !root.KfcTen20NativeRoutes ||
        typeof root.KfcTen20NativeRoutes.detailViewId !== 'function') {
      counters.rejected++;
      diagnostic.submitState = 1;
      diagnostic.submitReason = 1;
      emitDiagnostic();
      return false;
    }
    diagnostic.submitState = 2;
    diagnostic.submitReason = 0;
    diagnostic.navigateMode = 0;
    diagnostic.navigateReason = 0;
    var step = 2;
    try {
      var catalog = products();
      if (!catalog) throw new TypeError('catalog unavailable');
      step = 3;
      var matches = matching(query, catalog);
      if (!matches) throw new TypeError('query words');
      step = 4;
      var raws = buildViews(query, matches, current.cache);
      step = 5;
      var factory = req(modules.factory) && req(modules.factory).default;
      if (!factory || typeof factory.factory !== 'function')
        throw new TypeError('native view factory missing');
      var transformed = [];
      for (var i = 0; i < raws.length; ++i) {
        var view = Reflect.apply(factory.factory, factory, [raws[i], current]);
        if (!view || view.id !== raws[i].id)
          throw new TypeError('native Search view rejected');
        transformed.push(view);
      }
      for (i = 0; i < transformed.length; ++i)
        current.cache.set(transformed[i].id, transformed[i]);
      step = 6;
      var routes = root.KfcTen20NativeRoutes;
      if (typeof routes.registerSearchViews === 'function' &&
          !routes.registerSearchViews(transformed.map(function (view) {
            return view.id;
          }))) throw new TypeError('native Search cache route unavailable');
      step = 7;
      if (!navigate(raws[0].id)) throw new TypeError('Search route unavailable');
      counters.results++;
      diagnostic.submitState = 3;
      diagnostic.submitReason = 0;
      emitDiagnostic();
      return true;
    } catch (_) {
      counters.errors++;
      diagnostic.submitState = 4;
      diagnostic.submitReason = step;
      emitDiagnostic();
      return false;
    }
  }
  function press() {
    observeCurrent();
    var mailbox = root.__kfcStoreSearchMailboxClientV1;
    if (!active || !armed || !current || !owner || owner.client !== client ||
        root.__kfcStoreNativeSearchArmedV1 !== true ||
        !mailbox || typeof mailbox.start !== 'function' ||
        !root.console || typeof root.console.warn !== 'function' ||
        sequence >= 4294967295) {
      counters.rejected++; return false;
    }
    // A single native Search action can invoke the utility export twice.
    // During that short window, keep the first request nonce. The native
    // listener accepts only its first marker, so restarting the JS mailbox
    // would leave the two sides on different sequences. A later press may
    // retry after the user cancels the keyboard.
    try {
      var mailboxStatus = typeof mailbox.status === 'function' ?
        mailbox.status() : null;
      var now = Date.now();
      if (mailboxStatus && mailboxStatus.state === 2 && lastPressAt > 0 &&
          now >= lastPressAt && now - lastPressAt < 2000) return true;
    } catch (_) { counters.errors++; return false; }
    var next = sequence + 1;
    try {
      if (!mailbox.start(next, nonce)) {
        counters.rejected++; return false;
      }
      lastPressAt = Date.now();
      root.console.warn('kfcsearch1|' + nonce + '|' + SEARCH_VIEW + '|' +
        ('00000000' + next.toString(16)).slice(-8));
      sequence = next;
      counters.presses++;
      emitDiagnostic();
      return true;
    } catch (_) {
      if (typeof mailbox.stop === 'function')
        try { mailbox.stop(); } catch (_) {}
      counters.errors++; return false;
    }
  }
  function decorateSearch(exports) {
    var descriptor = exports &&
      Object.getOwnPropertyDescriptor(exports, 'default');
    if (!descriptor || !descriptor.writable ||
        typeof descriptor.value !== 'function' ||
        !object(exports.TYPE) || exports.TYPE.SEARCH !== 'SEARCH' ||
        exports.TYPE.WISHLIST !== 'WISHLIST') return false;
    originalSearch = descriptor.value;
    wrappedSearch = function (type) {
      if (type === 'SEARCH' && press()) return true;
      return Reflect.apply(originalSearch, this, arguments);
    };
    exports.default = wrappedSearch;
    if (exports.default !== wrappedSearch) return false;
    searchExport = exports;
    return true;
  }
  function attach(candidate, options, bindings) {
    if (active) {
      if (object(options) && req === candidate &&
          client === options.client &&
          root.__kfcStoreUtilityAdapterV1 === utilityShim) {
        diagnostic.attachState = 2;
        diagnostic.attachReason = 0;
        emitDiagnostic();
        return true;
      }
      return refuseAttach(1);
    }
    if (!object(options) ||
        typeof candidate !== 'function' || !Array.isArray(candidate.m) ||
        !object(candidate.c) || !object(options.client) ||
        !object(options.storeSafe) || root.__kfcStoreUtilityAdapterV1 ||
        !root.Reflect || typeof root.Reflect.apply !== 'function')
      return refuseAttach(2);
    var selected = null;
    try {
      if (root.__kfcNativeDynamicCandidateV1 === true &&
          root.__kfcNativeOptionalRolesV1 &&
          typeof root.__kfcNativeOptionalRolesV1.inspect === 'function')
        selected = root.__kfcNativeOptionalRolesV1.inspect(
          candidate, options.client, bindings);
      else if (root.__kfcNativeDynamicCandidateV1 !== true &&
          options.firmware === '10.20' && candidate.s === 600 &&
          candidate.m.length === 1778 &&
          candidate.c[49] && candidate.c[49].exports &&
          candidate.c[49].exports.client === options.client)
        selected = {owner: 49, utility: 56, navigation: 82,
          route: 186, factory: 378};
    } catch (_) { return refuseAttach(9); }
    var required = root.__kfcNativeDynamicCandidateV1 === true ?
      [selected && selected.utility, selected && selected.factory] :
      [selected && selected.utility, selected && selected.navigation,
        selected && selected.route, selected && selected.factory];
    if (!selected) return refuseAttach(3);
    if (required.some(function (index) {
            return !Number.isInteger(index) || index < 0 ||
              index >= candidate.m.length ||
              typeof candidate.m[index] !== 'function';
          })) return refuseAttach(4);
    if (!Number.isInteger(selected.owner) ||
        !candidate.c[selected.owner] ||
        candidate.c[selected.owner].exports.client !== options.client ||
        typeof candidate.m[candidate.s] !== 'function')
      return refuseAttach(5);
    // Unknown bundles may only use already loaded helpers. The 10.20 path
    // retains its checked lazy utility factory wrapper below.
    if (root.__kfcNativeDynamicCandidateV1 === true &&
        !candidate.c[selected.utility])
      return refuseAttach(6);
    req = candidate;
    modules = selected;
    nativeBindings = root.__kfcNativeDynamicCandidateV1 === true ?
      bindings : null;
    owner = candidate.c[selected.owner].exports;
    client = options.client;
    storeSafe = options.storeSafe;
    active = true;
    utilityShim = {submitSearchQuery: submitSearchQuery};
    root.__kfcStoreUtilityAdapterV1 = utilityShim;
    if (req.c[modules.utility]) {
      try {
        if (!decorateSearch(req.c[modules.utility].exports)) {
          detach(); return refuseAttach(7);
        }
      } catch (_) {
        detach(); return refuseAttach(9);
      }
    } else {
      originalFactory = req.m[modules.utility];
      factoryShim = function (mod, exports, innerReq) {
        if (req && req.m[modules.utility] === factoryShim)
          req.m[modules.utility] = originalFactory;
        var result = Reflect.apply(originalFactory, this, arguments);
        if (active) {
          try {
            if (!decorateSearch(mod && mod.exports)) {
              detach(); refuseAttach(7);
            }
          } catch (_) { detach(); refuseAttach(9); }
        }
        return result;
      };
      try {
        req.m[modules.utility] = factoryShim;
        if (req.m[modules.utility] !== factoryShim)
          throw new TypeError('Search factory is fixed');
      } catch (_) { detach(); return refuseAttach(8); }
    }
    observeCurrent();
    diagnostic.attachState = 2;
    diagnostic.attachReason = 0;
    emitDiagnostic();
    return true;
  }
  function arm(options) {
    var mailbox = root.__kfcStoreSearchMailboxClientV1;
    if (!options || !NONCE.test(options.nonce) ||
        !mailbox || typeof mailbox.arm !== 'function' ||
        !mailbox.arm({nonce: options.nonce})) return false;
    nonce = options.nonce;
    armed = true;
    sequence = 0;
    lastPressAt = 0;
    observeCurrent();
    return true;
  }
  function detach() {
    active = armed = false;
    if (req && modules && factoryShim &&
        req.m[modules.utility] === factoryShim)
      req.m[modules.utility] = originalFactory;
    if (searchExport && searchExport.default === wrappedSearch)
      searchExport.default = originalSearch;
    if (root.__kfcStoreUtilityAdapterV1 === utilityShim)
      delete root.__kfcStoreUtilityAdapterV1;
    req = owner = client = storeSafe = current = modules =
      nativeBindings = null;
    nonce = '';
    lastPressAt = 0;
    factoryShim = originalFactory = searchExport = originalSearch =
      wrappedSearch = utilityShim = null;
  }
  function status() {
    return {active: active, armed: armed, cacheReady: !!current,
      bundleIdentity: 'shape-only',
      attachState: diagnostic.attachState,
      attachReason: diagnostic.attachReason,
      submitState: diagnostic.submitState,
      submitReason: diagnostic.submitReason,
      navigateMode: diagnostic.navigateMode,
      navigateReason: diagnostic.navigateReason,
      presses: counters.presses, results: counters.results,
      rejected: counters.rejected, errors: counters.errors};
  }
  return {attach: attach, arm: arm, observeCurrent: observeCurrent,
    setCurrentExperience: setCurrentExperience,
    submitSearchQuery: submitSearchQuery, detach: detach, status: status};
});
