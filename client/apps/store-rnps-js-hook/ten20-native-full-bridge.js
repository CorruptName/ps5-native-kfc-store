/* Connect the Store-safe model to the checked native delivery seam.
 * The seed hook owns early loader discovery; the full model recomputes its
 * live owner/client/delivery bindings before replacing the first response.
 * A guarded dynamic candidate keeps optional 10.20 actions disabled when
 * their helper roles cannot be verified. */
(function (root) {
  'use strict';
  if (!root || root.KfcTen20NativeSeed) return;
  var model = root.KfcTen20NativeFullModel;
  var stock = root.KfcTen20NativeStockExperience || null;
  var routes = root.KfcTen20NativeRoutes;
  var account = root.KfcTen20NativeAccount;
  var install = root.KfcTen20NativeInstall;
  if (!model || typeof model.build !== 'function' ||
      typeof model.validSeed !== 'function' ||
      typeof model.armDelivery !== 'function' ||
      !routes || typeof routes.decorate !== 'function' ||
      !account || typeof account.decorateSeed !== 'function' ||
      typeof account.attach !== 'function' ||
      !install || typeof install.attach !== 'function') return;

  var built = null, searchCatalog = null, accountSeed = null;
  var stockBuilt = null, categoryControl = null, activeBindings = null;
  var optionalReq = null, optionalClient = null, optionalCurrent = null;
  var optionalAttempted = false, optionalTimer = null;
  var lateFactoryControl = null;
  var optionalPolls = 0, lastActionReport = '', lastOptionalReport = '';
  var lastLateFactoryReport = '';
  var optionalAttached = {search: false, account: false, install: false,
    cart: false, refresh: false};
  var accountUiReady = false;
  var lastOptionalCounts = null, lastOptionalFactory = null;
  var factoryObservers = [], factoryObservations = [];
  var resolvedFactory = null, resolvedFactoryCache = null;
  var resolvedFactoryExport = null;
  var dynamicCandidate = root.__kfcNativeDynamicCandidateV1 === true;
  // Optional native actions use only exports that the Store has already
  // loaded. The core delivery seam is checked separately by the model. Do
  // not require a module to discover an action helper: that can execute an
  // unrelated Store factory on an unknown bundle.
  function own(value, name) {
    if (!value || (typeof value !== 'object' &&
        typeof value !== 'function')) return undefined;
    try {
      var descriptor = Object.getOwnPropertyDescriptor(value, name);
      return descriptor && Object.prototype.hasOwnProperty.call(
        descriptor, 'value') ? descriptor.value : undefined;
    } catch (_) { return undefined; }
  }
  function unique(values) {
    return values.length === 1 ? values[0] : null;
  }
  function clearOptionalTimer() {
    if (optionalTimer !== null && typeof root.clearTimeout === 'function')
      try { root.clearTimeout(optionalTimer); } catch (_) {}
    optionalTimer = null;
  }
  function scheduleOptionalRetry() {
    if (!dynamicCandidate || optionalAttempted || optionalTimer !== null ||
        optionalPolls >= 216 ||
        typeof root.setTimeout !== 'function')
      return;
    try {
      optionalTimer = root.setTimeout(function () {
        optionalTimer = null;
        if (optionalPolls < 4096) ++optionalPolls;
        if (optionalReq && optionalClient && optionalCurrent)
          root.KfcTen20NativeSeed.attachSearch(optionalReq, optionalClient);
      }, optionalPolls < 180 ? 500 : 10000);
    } catch (_) { optionalTimer = null; }
  }
  function emitOptional(stage, reason, counts, factory) {
    if (!dynamicCandidate) return;
    function count(value) { return Math.min(99, Math.max(0, value || 0)); }
    var line = 'kfcdyn4|' + stage + '|' + reason + '|' +
      count(counts && counts.utility) + '|' +
      count(counts && counts.navigation) + '|' +
      count(counts && counts.route) + '|' +
      count(counts && counts.factory) + '|' +
      count(counts && counts.cart) + '|' +
      (Number.isInteger(factory) && factory >= 0 && factory < 4096 ?
        factory : 9999);
    if (line === lastOptionalReport) return;
    lastOptionalReport = line;
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
    } catch (_) {}
  }
  function emitLateFactory(control) {
    if (!dynamicCandidate) return;
    try {
      var api = root.KfcTen20NativeLateFactory;
      var status = control && typeof control.status === 'function' ?
        control.status() : api && typeof api.lastStatus === 'function' ?
          api.lastStatus() : null;
      if (!status) return;
      function count(value) {
        return Number.isInteger(value) && value >= 0 && value <= 4096 ?
          value : 4096;
      }
      var line = 'kfcdyn5|' + count(status.installed) + '|' +
        count(status.observed) + '|' + count(status.notified) + '|' +
        count(status.rejected) + '|' + count(status.errors) + '|' +
        (status.active ? 1 : 0);
      if (line !== lastLateFactoryReport &&
          typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function') {
        lastLateFactoryReport = line;
        root.__kfcTen20NativeDiagnosticLogV1(line);
      }
    } catch (_) {}
  }
  function seededEntityPrototype(current) {
    try {
      var views = accountSeed && accountSeed.seed &&
        accountSeed.seed.experience && accountSeed.seed.experience.views;
      var ids = stockBuilt && stockBuilt.detailIds;
      var cache = current && current.cache;
      if (!Array.isArray(views) || !Array.isArray(ids) || ids.length < 2 ||
          !cache || typeof cache.has !== 'function' ||
          typeof cache.get !== 'function') return null;
      var proto = null;
      for (var i = 0; i < Math.min(ids.length, 3); ++i) {
        var raw = null;
        for (var j = 0; j < views.length; ++j)
          if (views[j] && views[j].id === ids[i]) {
            raw = views[j]; break;
          }
        if (!raw || !cache.has(ids[i])) return null;
        var entity = cache.get(ids[i]);
        if (!entity || entity === raw ||
            entity.id !== raw.id || entity.entityType !== raw.entityType ||
            entity.type !== raw.type) return null;
        var candidate = Object.getPrototypeOf(entity);
        if (!candidate || candidate === Object.prototype ||
            proto && candidate !== proto) return null;
        proto = candidate;
      }
      return proto;
    } catch (_) { return null; }
  }
  function stopFactoryObservation() {
    for (var i = 0; i < factoryObservers.length; ++i) {
      var record = factoryObservers[i];
      try {
        var live = Object.getOwnPropertyDescriptor(record.target,
          'factory');
        if (live && live.value === record.wrapper)
          Object.defineProperty(record.target, 'factory',
            record.descriptor);
      } catch (_) {}
    }
    factoryObservers = [];
  }
  function observeNaturalFactories(req) {
    if (!stockBuilt || !Array.isArray(stockBuilt.detailIds) ||
        stockBuilt.detailIds.length < 2 || !req || !req.c ||
        factoryObservers.length) return;
    var keys = Object.keys(req.c), candidates = [];
    if (keys.length > 4096) return;
    for (var i = 0; i < keys.length; ++i) {
      var key = keys[i];
      if (!/^(0|[1-9][0-9]{0,3})$/.test(key)) continue;
      var id = Number(key), mod = own(req.c, key);
      if (id >= req.m.length || !mod || mod.i !== id) continue;
      var target = own(own(mod, 'exports'), 'default');
      var descriptor = target && Object.getOwnPropertyDescriptor(target,
        'factory');
      if (descriptor && descriptor.writable &&
          descriptor.configurable &&
          typeof descriptor.value === 'function')
        candidates.push({id: id, target: target,
          descriptor: descriptor});
    }
    if (candidates.length > 32) return;
    for (i = 0; i < candidates.length; ++i) {
      (function (item) {
        var original = item.descriptor.value;
        var wrapper = function () {
          var result = Reflect.apply(original, this, arguments);
          var raw = arguments[0];
          if (raw && result &&
              stockBuilt.detailIds.indexOf(raw.id) >= 0 &&
              result.id === raw.id &&
              result.entityType === raw.entityType &&
              result.type === raw.type &&
              factoryObservations.length < 32)
            factoryObservations.push({id: item.id, viewId: raw.id,
              entity: result});
          return result;
        };
        try {
          Object.defineProperty(item.target, 'factory', {
            value: wrapper, writable: true, configurable: true,
            enumerable: item.descriptor.enumerable
          });
          if (own(item.target, 'factory') === wrapper)
            factoryObservers.push({target: item.target,
              descriptor: item.descriptor, wrapper: wrapper});
        } catch (_) {}
      })(candidates[i]);
    }
  }
  function optionalRoles(req, client, bindings) {
    try {
      var empty = {utility: 0, navigation: 0, route: 0,
        factory: 0, cart: 0};
      if (!dynamicCandidate || !bindings || bindings.state !== 2 ||
          typeof req !== 'function' || !Array.isArray(req.m) ||
          req.m.length < 1 || req.m.length > 4096 ||
          !req.c || typeof req.c !== 'object' ||
          req.s !== bindings.entryId ||
          req.m.length !== bindings.moduleCount) {
        emitOptional(1, 2, empty, null); return null;
      }
      var classifier = root.KfcNativeCapabilityClassifier;
      if (!classifier || typeof classifier.inspect !== 'function') {
        emitOptional(1, 2, empty, null); return null;
      }
      var live = classifier.inspect(req);
      if (!live || live.state !== 2 || live.ownerCount !== 1 ||
          live.facadeCount !== 1 || (live.flags & 32) !== 32 ||
          live.entryId !== bindings.entryId ||
          live.moduleCount !== bindings.moduleCount ||
          live.ownerModule !== bindings.ownerModule ||
          live.clientModule !== bindings.clientModule ||
          live.deliveryModule !== bindings.deliveryModule ||
          live.facadeModule !== bindings.facadeModule ||
          !own(req.c, String(live.ownerModule)) ||
          own(own(own(req.c, String(live.ownerModule)),
            'exports'), 'client') !== client) {
        emitOptional(1, 2, empty, null); return null;
      }
      var keys = Object.keys(req.c);
      if (keys.length > 4096) return null;
      var result = {owner: live.ownerModule};
      var matches = {utility: [], navigation: [], route: [],
        factory: [], cart: []};
      var related = [], observed = Object.create(null);
      var entityProto = seededEntityPrototype(optionalCurrent);
      var cache = optionalCurrent && optionalCurrent.cache;
      if (cache && typeof cache.get === 'function')
        for (var o = 0; o < factoryObservations.length; ++o) {
          var hit = factoryObservations[o];
          if (cache.get(hit.viewId) !== hit.entity) continue;
          if (!observed[hit.id]) observed[hit.id] = Object.create(null);
          observed[hit.id][hit.viewId] = true;
        }
      for (var i = 0; i < keys.length; ++i) {
        var key = keys[i];
        if (!/^(0|[1-9][0-9]{0,3})$/.test(key)) continue;
        var id = Number(key);
        if (id >= req.m.length) continue;
        var module = own(req.c, key);
        if (!module || module.i !== id) continue;
        var exports = own(module, 'exports');
        var value = own(exports, 'default');
        var type = own(exports, 'TYPE');
        if (typeof value === 'function' &&
            own(type, 'SEARCH') === 'SEARCH' &&
            own(type, 'WISHLIST') === 'WISHLIST')
          matches.utility.push(id);
        // Some Store builds re-export NavigationService through an accessor
        // barrel. Do not evaluate that getter. The underlying cached module
        // exposes the same service as a direct default export.
        var service = own(exports, 'NavigationService');
        if (!service && value && typeof value === 'object')
          service = value;
        var ref = own(service, 'navigatorRef');
        var mounted = own(ref, 'current');
        if (typeof own(service, 'navigate') === 'function' &&
            typeof own(service, 'getCurrentRoute') === 'function' &&
            typeof own(mounted, 'dispatch') === 'function')
          matches.navigation.push(id);
        if (own(own(exports, 'ROUTE'), 'STANDALONE_VIEW') ===
            'StandaloneView') matches.route.push(id);
        if (value && typeof own(value, 'factory') === 'function') {
          matches.factory.push(id);
          if (entityProto && own(value, 'prototype') === entityProto &&
              own(entityProto, 'constructor') === value)
            related.push(id);
        }
        if (value && typeof own(value, 'cart') === 'function')
          matches.cart.push(id);
      }
      for (var role in matches)
        if (Object.prototype.hasOwnProperty.call(matches, role))
          result[role] = unique(matches[role]);
      var observedRelated = [];
      for (var observedId in observed)
        if (Object.keys(observed[observedId]).length >= 2)
          observedRelated.push(Number(observedId));
      if (observedRelated.length) {
        if (related.length &&
            (related.length !== 1 || related[0] !== observedRelated[0] ||
             observedRelated.length !== 1))
          related = related.concat(observedRelated);
        else related = observedRelated;
      }
      // The account/stock refresh may replace a seeded Entity after the
      // first proof. Preserve that proof only for the same native cache and
      // identical cached export, never across Store sessions or a new cache.
      if (!related.length && resolvedFactoryCache === cache &&
          Number.isInteger(resolvedFactory) &&
          own(own(req.c, String(resolvedFactory)), 'exports') &&
          own(own(own(req.c, String(resolvedFactory)), 'exports'),
            'default') === resolvedFactoryExport)
        related.push(resolvedFactory);
      result.factory = unique(related);
      if (Number.isInteger(result.factory) && cache) {
        resolvedFactory = result.factory;
        resolvedFactoryCache = cache;
        resolvedFactoryExport = own(own(own(req.c,
          String(result.factory)), 'exports'), 'default');
      }
      var counts = {};
      for (role in matches)
        if (Object.prototype.hasOwnProperty.call(matches, role))
          counts[role] = matches[role].length;
      lastOptionalCounts = counts;
      lastOptionalFactory = result.factory;
      var reason = !related.length ? 5 :
        related.length > 1 ? 4 :
        !Number.isInteger(result.utility) ||
        !Number.isInteger(result.navigation) ||
        !Number.isInteger(result.route) ||
        !Number.isInteger(result.cart) ?
          (counts.utility > 1 || counts.navigation > 1 ||
           counts.route > 1 || counts.cart > 1 ? 4 : 3) : 0;
      emitOptional(reason ? 1 : 2, reason, counts, result.factory);
      return result;
    } catch (_) { emitOptional(1, 2, null, null); return null; }
  }
  root.__kfcNativeOptionalRolesV1 = {inspect: optionalRoles};
  function emitCandidateCatalogStatus(catalog) {
    if (!dynamicCandidate) return;
    var status = null;
    try {
      if (catalog && typeof catalog.status === 'function')
        status = catalog.status();
    } catch (_) {}
    function bounded(value, fallback) {
      return Number.isInteger(value) && value >= 0 && value <= 99 ?
        value : fallback;
    }
    var state = bounded(status && status.state, 0);
    var reason = bounded(status && status.reason, 9);
    var mode = bounded(status && status.mode, 0);
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1('kfcdyn2|' + state +
          '|' + reason + '|' + mode);
    } catch (_) {}
  }
  function attachDynamicOptional(req, client) {
    optionalReq = req; optionalClient = client;
    if (!optionalCurrent) {
      observeNaturalFactories(req);
      root.__kfcTen20NativeActionStatusV1 = {
        search: false, account: false, install: false,
        cart: false, refresh: false,
        categories: !!categoryControl, stockGeometry: !!stockBuilt,
        dynamicCandidate: true, optionalReady: false
      };
      emitOptional(0, 1, null, null);
      return !!categoryControl;
    }
    if (optionalAttempted) return !!categoryControl;
    var selected = optionalRoles(req, client, activeBindings);
    if (!selected) { scheduleOptionalRetry(); return !!categoryControl; }
    // Search and Cart are lazily required by the Store chrome. Observe only
    // natural factory completions, then resolve their live exports before the
    // Store's first action call continues. No unknown factory is invoked here.
    if (!lateFactoryControl && root.KfcTen20NativeLateFactory &&
        typeof root.KfcTen20NativeLateFactory.attach === 'function') {
      lateFactoryControl = root.KfcTen20NativeLateFactory.attach(req,
        function (loaded) {
          if (optionalReq !== req || optionalClient !== client ||
              optionalAttempted || !loaded || !loaded.exports) return;
          var exports = loaded.exports;
          var value = own(exports, 'default');
          var type = own(exports, 'TYPE');
          var service = own(exports, 'NavigationService');
          if (!service && value && typeof value === 'object')
            service = value;
          var route = own(exports, 'ROUTE');
          if (typeof value === 'function' &&
              own(type, 'SEARCH') === 'SEARCH' &&
              own(type, 'WISHLIST') === 'WISHLIST' ||
              value && typeof own(value, 'cart') === 'function' ||
              service && typeof own(service, 'navigate') === 'function' &&
              typeof own(service, 'getCurrentRoute') === 'function' ||
              own(route, 'STANDALONE_VIEW') === 'StandaloneView') {
            emitLateFactory(lateFactoryControl);
            attachDynamicOptional(req, client);
          }
        }, function (status) {
          emitLateFactory({status: function () { return status; }});
        });
      emitLateFactory(lateFactoryControl);
    }
    // Each helper is attached only after its own cached exports are uniquely
    // proven. A cold profile can populate Entity and its native cache before
    // Store chrome loads Search, NavigationService, or Cart.
    var entityReady = Number.isInteger(selected.factory);
    var utilityReady = Number.isInteger(selected.utility);
    var cartRoleReady = Number.isInteger(selected.cart);
    var refresh = root.KfcTen20NativeStockRefresh;
    var search = root.KfcTen20NativeSearch;
    var cart = root.KfcTen20NativeCart;
    var stockInstall = !!stockBuilt &&
      root.__kfcTen20NativeInstallCandidateV1 === true;
    if (entityReady) stopFactoryObservation();
    if (entityReady && !optionalAttached.refresh && refresh &&
        typeof refresh.attach === 'function') {
      optionalAttached.refresh = !!refresh.attach(req, client,
        searchCatalog, stockBuilt, activeBindings);
      if (optionalAttached.refresh &&
          typeof refresh.setCurrentExperience === 'function')
        refresh.setCurrentExperience(optionalCurrent);
    }
    if (entityReady && !optionalAttached.account) {
      optionalAttached.account = !!account.attach(req, client,
        accountSeed, activeBindings);
      if (optionalAttached.account &&
          typeof account.setCurrentExperience === 'function')
        account.setCurrentExperience(optionalCurrent);
    }
    if (optionalAttached.account && stockInstall &&
        !optionalAttached.install) {
      optionalAttached.install = !!install.attach(req, client,
        accountSeed.seed, true, activeBindings);
      if (optionalAttached.install &&
          typeof install.setCurrentExperience === 'function')
        install.setCurrentExperience(optionalCurrent);
    }
    if (optionalAttached.account && utilityReady &&
        typeof account.upgradeOptionalRoles === 'function')
      accountUiReady = accountUiReady ||
        !!account.upgradeOptionalRoles(activeBindings);
    if (entityReady && utilityReady &&
        !optionalAttached.search && search &&
        typeof search.attach === 'function') {
      optionalAttached.search = !!search.attach(req, {
        firmware: root.__kfcTen20NativeFirmwareV1, client: client,
        storeSafe: searchCatalog}, activeBindings);
      if (optionalAttached.search &&
          typeof search.setCurrentExperience === 'function')
        search.setCurrentExperience(optionalCurrent);
    }
    if (cartRoleReady &&
        !optionalAttached.cart && cart &&
        typeof cart.attach === 'function') {
      optionalAttached.cart = !!cart.attach(req, client, activeBindings);
      if (optionalAttached.cart &&
          typeof cart.setCurrentExperience === 'function')
        cart.setCurrentExperience(optionalCurrent);
    }
    var ready = optionalAttached.search && optionalAttached.account &&
      accountUiReady &&
      optionalAttached.cart && optionalAttached.refresh &&
      (!stockInstall || optionalAttached.install);
    optionalAttempted = !!ready;
    root.__kfcTen20NativeActionStatusV1 = {
      search: optionalAttached.search, account: optionalAttached.account,
      install: optionalAttached.install, cart: optionalAttached.cart,
      refresh: optionalAttached.refresh, categories: !!categoryControl,
      stockGeometry: !!stockBuilt, dynamicCandidate: true,
      optionalReady: optionalAttached.search &&
        optionalAttached.account && accountUiReady &&
        optionalAttached.cart &&
        optionalAttached.refresh
    };
    emitOptional(ready ? 3 : 4, ready ? 0 : 6,
      lastOptionalCounts, lastOptionalFactory);
    var line = 'kfcdyn1|1|' + (categoryControl ? '1' : '0') +
      '|' + (optionalAttached.search ? '1' : '0') +
      '|' + (optionalAttached.account ? '1' : '0') +
      '|' + (optionalAttached.cart ? '1' : '0') +
      '|' + (optionalAttached.refresh ? '1' : '0') +
      '|' + (optionalAttached.install ? '1' : '0') +
      '|' + (root.__kfcTen20NativeActionStatusV1.optionalReady ?
        '1' : '0');
    if (line !== lastActionReport) {
      lastActionReport = line;
      try {
        if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
          root.__kfcTen20NativeDiagnosticLogV1(line);
      } catch (_) {}
    }
    if (ready) {
      clearOptionalTimer();
      if (lateFactoryControl) {
        lateFactoryControl.stop();
        emitLateFactory(lateFactoryControl);
        lateFactoryControl = null;
      }
    }
    else scheduleOptionalRetry();
    return !!categoryControl;
  }
  root.KfcTen20NativeSeed = {
    makeSeed: function (storeSafe) {
      if (built) throw new Error('full native model already built');
      var candidate = stock ? stock.build(storeSafe) : model.build(storeSafe);
      var decorated = null;
      if (!stock) {
        decorated = routes.decorate(candidate.experience,
          candidate.cardBindings, storeSafe);
        candidate.experience = decorated.rawExperience;
      }
      accountSeed = account.decorateSeed({profile: candidate.profile,
        experience: candidate.experience}, storeSafe);
      if (!accountSeed || !(stock ?
          stock.validSeed(accountSeed.seed, candidate) :
          model.validSeed(accountSeed.seed)))
        throw new TypeError('full native model contract invalid');
      if (stock) stockBuilt = candidate;
      built = { coverage: candidate.coverage,
        routes: decorated ? decorated.routes.length :
          Object.keys(candidate.productDetails).length,
        stockGeometry: !!stock };
      searchCatalog = storeSafe;
      root.__kfcTen20NativeFullStatusV1 = {
        coverage: candidate.coverage,
        routes: built.routes, stockGeometry: !!stock
      };
      return { profile: accountSeed.seed.profile,
        experience: accountSeed.seed.experience };
    },
    validSeed: function (seed) {
      return stockBuilt ? stock.validSeed(seed, stockBuilt) :
        model.validSeed(seed);
    },
    armDelivery: function (req, client, seed, runtime, bindings) {
      var options = runtime;
      if (stockBuilt) {
        options = { Promise: runtime && runtime.Promise,
          onFailure: runtime && runtime.onFailure,
          onStatus: runtime && runtime.onStatus,
          validSeed: function (value) {
            return stock.validSeed(value, stockBuilt);
          } };
      }
      var control = model.armDelivery(req, client, seed, options, bindings);
      if (!control || !stockBuilt) return control;
      activeBindings = bindings || null;
      var category = stock.armCategories(client, stockBuilt,
        options.Promise);
      var cached = !!(category &&
        routes.armCachedViews(client, stockBuilt.detailIds));
      var products = !!(cached &&
        routes.armProductLinks(client, stockBuilt.productDetails));
      var catalog = root.KfcTen20NativeStockCatalog;
      var pages = products && catalog &&
        typeof catalog.attach === 'function' ?
        catalog.attach(req, stockBuilt, options.Promise, activeBindings) : null;
      emitCandidateCatalogStatus(catalog);
      if (!category || !cached || !products || !pages) {
        activeBindings = null;
        if (pages) pages.stop();
        if (category) category.stop();
        if (typeof routes.stopBridges === 'function')
          routes.stopBridges();
        control.stop();
        return null;
      }
      categoryControl = category;
      return { snapshot: control.snapshot,
        stop: function () {
          clearOptionalTimer();
          if (lateFactoryControl) {
            lateFactoryControl.stop();
            emitLateFactory(lateFactoryControl);
            lateFactoryControl = null;
          }
          stopFactoryObservation();
          if (dynamicCandidate) {
            if (optionalAttached.cart && root.KfcTen20NativeCart &&
                typeof root.KfcTen20NativeCart.detach === 'function')
              root.KfcTen20NativeCart.detach();
            if (optionalAttached.search && root.KfcTen20NativeSearch &&
                typeof root.KfcTen20NativeSearch.detach === 'function')
              root.KfcTen20NativeSearch.detach();
            if (optionalAttached.install &&
                typeof install.uninstall === 'function') install.uninstall();
            if (optionalAttached.account &&
                typeof account.detach === 'function') account.detach();
            if (optionalAttached.refresh &&
                root.KfcTen20NativeStockRefresh &&
                typeof root.KfcTen20NativeStockRefresh.detach === 'function')
              root.KfcTen20NativeStockRefresh.detach();
          }
          pages.stop();
          category.stop();
          routes.stopBridges();
          control.stop();
          activeBindings = null;
          optionalReq = optionalClient = optionalCurrent = null;
          optionalAttempted = false;
          optionalPolls = 0; lastActionReport = '';
          lastLateFactoryReport = '';
          optionalAttached = {search: false, account: false,
            install: false, cart: false, refresh: false};
          accountUiReady = false;
          factoryObservations = [];
          resolvedFactory = resolvedFactoryCache =
            resolvedFactoryExport = null;
        } };
    },
    attachSearch: function (req, client) {
      if (dynamicCandidate) return attachDynamicOptional(req, client);
      var search = root.KfcTen20NativeSearch;
      var cart = root.KfcTen20NativeCart;
      var refresh = root.KfcTen20NativeStockRefresh;
      var searchReady = !!(searchCatalog && search &&
        typeof search.attach === 'function' &&
        search.attach(req, {
          firmware: root.__kfcTen20NativeFirmwareV1, client: client,
          storeSafe: searchCatalog}, activeBindings));
      var accountReady = !!(accountSeed && account.attach(req, client,
        accountSeed, activeBindings));
      var cartReady = !stockBuilt || !!(cart &&
        typeof cart.attach === 'function' &&
        cart.attach(req, client, activeBindings));
      // Attachment is passive. Native code alone opts into the scene
      // challenge candidate and later supplies the epoch-bound Install arm.
      var stockInstall = !!stockBuilt &&
        root.__kfcTen20NativeInstallCandidateV1 === true;
      var installReady = (!stockBuilt || stockInstall) && !!(accountReady &&
        install.attach(req, client, accountSeed.seed, stockInstall,
          activeBindings));
      var refreshReady = !stockBuilt || !!(refresh &&
        typeof refresh.attach === 'function' &&
        refresh.attach(req, client, searchCatalog, stockBuilt,
          activeBindings));
      root.__kfcTen20NativeActionStatusV1 = {
        search: searchReady, account: accountReady, install: installReady,
        cart: cartReady, refresh: refreshReady,
        categories: !!categoryControl,
        stockGeometry: !!stockBuilt
      };
      return searchReady && accountReady && cartReady && refreshReady &&
        (stockBuilt ? !!categoryControl : installReady);
    },
    notifyNativeCache: function (current) {
      var routeReady = !stockBuilt || routes.setNativeCache(current);
      if (dynamicCandidate && routeReady && current && current.cache &&
          typeof current.cache.get === 'function' &&
          optionalReq && optionalClient) {
        optionalCurrent = current;
        if (!optionalAttempted) this.attachSearch(optionalReq,
          optionalClient);
      }
      if (dynamicCandidate) {
        if (optionalAttached.refresh &&
            root.KfcTen20NativeStockRefresh &&
            typeof root.KfcTen20NativeStockRefresh.setCurrentExperience ===
              'function')
          root.KfcTen20NativeStockRefresh.setCurrentExperience(current);
        if (optionalAttached.account)
          account.setCurrentExperience(current);
        if (optionalAttached.install)
          install.setCurrentExperience(current);
        if (optionalAttached.search && root.KfcTen20NativeSearch)
          root.KfcTen20NativeSearch.setCurrentExperience(current);
        if (optionalAttached.cart && root.KfcTen20NativeCart)
          root.KfcTen20NativeCart.setCurrentExperience(current);
        return routeReady;
      }
      var search = root.KfcTen20NativeSearch;
      var cart = root.KfcTen20NativeCart;
      var refresh = root.KfcTen20NativeStockRefresh;
      var searchReady = !!(search && typeof search.setCurrentExperience ===
        'function' && search.setCurrentExperience(current));
      var accountReady = !!(account && typeof account.setCurrentExperience ===
        'function' && account.setCurrentExperience(current));
      var cartReady = !stockBuilt || !!(cart &&
        typeof cart.setCurrentExperience === 'function' &&
        cart.setCurrentExperience(current));
      var installReady = (!stockBuilt ||
        root.__kfcTen20NativeInstallCandidateV1 === true) &&
        !!(install && typeof install.setCurrentExperience ===
        'function' && install.setCurrentExperience(current));
      var refreshReady = !stockBuilt || !!(refresh &&
        typeof refresh.setCurrentExperience === 'function' &&
        refresh.setCurrentExperience(current));
      return routeReady &&
        (dynamicCandidate || (searchReady && accountReady && cartReady &&
        refreshReady && (!!stockBuilt || installReady)));
    },
    status: function () { return built; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
