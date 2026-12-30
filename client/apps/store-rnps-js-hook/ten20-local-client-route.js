/* Private 10.20 diagnostic route for standalone EMS_VIEW navigation.
 * #49 exports the active EMS client; its provider obtains the instance from
 * #1340.createEmsClient. The standalone route calls that client's getView(id)
 * directly. Only the two displayed landing IDs and one detail ID are local.
 */
(function (root, makeApi) {
  'use strict';
  var api = makeApi();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KfcTen20LocalClientRoute = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }

  function arm(req, plan, runtime) {
    function fail(stage) {
      if (runtime && typeof runtime.onRouteFailure === 'function') {
        try { runtime.onRouteFailure(stage); } catch (_) {}
      }
      return null;
    }
    var validator = runtime && runtime.KfcTen20LocalDetailRoute &&
      runtime.KfcTen20LocalDetailRoute.validate;
    if (typeof validator !== 'function' || !runtime.Promise ||
        typeof runtime.Promise.resolve !== 'function' ||
        typeof Reflect === 'undefined' ||
        typeof Reflect.apply !== 'function') return fail(1);
    if (typeof req !== 'function' || req.s !== 600) return fail(2);
    if (!Array.isArray(req.m) || req.m.length !== 1778)
      return fail(3);
    if (!req.c || !req.c[600] ||
        typeof req.m[600] !== 'function' ||
        typeof req.m[1268] !== 'function') return fail(4);
    if (!req.c[49] || typeof req.m[49] !== 'function') return fail(5);
    if (!req.c[1340] || typeof req.m[1340] !== 'function')
      return fail(6);
    var views = validator(plan);
    if (!views) return fail(7);
    if (plan.cardTargets.length !== 1 ||
        plan.detailViews.length !== 1 ||
        plan.model.menuItems[0].landingView.children.some(function (card) {
          return card.attributes && card.attributes.isFocusable === true;
        }) ||
        plan.model.menuItems[1].landingView.children.filter(function (card) {
          return card.attributes && card.attributes.isFocusable === true;
        }).length !== 1) return fail(8);
    var landingViews = Object.create(null);
    for (var tab = 0; tab < 2; ++tab) {
      var menu = plan.model.menuItems[tab];
      var landing = menu && menu.landingView;
      if (!landing || landing.type !== 'STORE_STANDARD_VIEW' ||
          !/^cafe1020-0000-5000-8000-[0-9a-f]{12}$/.test(landing.id) ||
          !menu.landingLink || menu.landingLink.type !== 'EMS_VIEW' ||
          menu.landingLink.id !== landing.id ||
          !Array.isArray(landing.children) || landing.children.length > 32 ||
          Object.prototype.hasOwnProperty.call(views, landing.id) ||
          Object.prototype.hasOwnProperty.call(landingViews, landing.id))
        return fail(17);
      landingViews[landing.id] = landing;
    }
    var owner = req.c[49].exports;
    var factory = req.c[1340].exports;
    if (!object(owner) ||
        !Object.prototype.hasOwnProperty.call(owner, 'client'))
      return fail(9);
    if (!object(factory)) return fail(10);
    var descriptor;
    try { descriptor = Object.getOwnPropertyDescriptor(factory,
      'createEmsClient'); } catch (_) { return fail(11); }
    if (!descriptor) return fail(12);
    if (descriptor.configurable !== true) return fail(13);
    if (descriptor.writable !== true) return fail(14);
    if (typeof descriptor.value !== 'function') return fail(15);
    var priorFactory = descriptor.value;
    var wrappedClients = [];
    var active = true;
    var counts = { armed: 0, clients: 0, hits: 0,
      landingHits: 0, detailHits: 0, delegated: 0, errors: 0 };

    function bump(name) {
      if (counts[name] < 99) counts[name] += 1;
      observe();
    }

    function localHit(kind) {
      if (counts.hits < 99) counts.hits += 1;
      if (counts[kind] < 99) counts[kind] += 1;
      observe();
    }

    function snapshot() {
      var current = owner.client;
      var ownsCurrent = false;
      for (var i = 0; i < wrappedClients.length; ++i)
        if (wrappedClients[i].client === current) ownsCurrent = true;
      return { armed: counts.armed, clients: counts.clients,
        activeClient: active && ownsCurrent ? 1 : 0,
        hits: counts.hits, landingHits: counts.landingHits,
        detailHits: counts.detailHits, delegated: counts.delegated,
        errors: counts.errors };
    }

    function observe() {
      if (typeof runtime.onRouteStatus === 'function') {
        try { runtime.onRouteStatus(snapshot()); } catch (_) {}
      }
    }

    function wrapClient(client) {
      if (!object(client) ||
          typeof client.getView !== 'function' ||
          typeof client.getCategory !== 'function' ||
          wrappedClients.length >= 2) {
        bump('errors');
        return;
      }
      for (var i = 0; i < wrappedClients.length; ++i)
        if (wrappedClients[i].client === client) return;
      var own;
      try { own = Object.getOwnPropertyDescriptor(client, 'getView'); }
      catch (_) { bump('errors'); return; }
      if (own && (own.configurable !== true || own.writable !== true ||
                  typeof own.value !== 'function') ||
          !own && !Object.isExtensible(client)) {
        bump('errors');
        return;
      }
      var prior = client.getView;
      var wrapper = function (id) {
        if (active && owner.client === client && this === client &&
            arguments.length === 1 && typeof id === 'string') {
          var isLanding = Object.prototype.hasOwnProperty.call(
            landingViews, id);
          var isDetail = Object.prototype.hasOwnProperty.call(views, id);
          if (isLanding || isDetail) {
            try {
              var copy = JSON.parse(JSON.stringify(
                isLanding ? landingViews[id] : views[id]));
              localHit(isLanding ? 'landingHits' : 'detailHits');
              return runtime.Promise.resolve(copy);
            } catch (_) { bump('errors'); }
          }
        }
        bump('delegated');
        return Reflect.apply(prior, this, arguments);
      };
      try {
        Object.defineProperty(client, 'getView', {
          value: wrapper, writable: true, configurable: true,
          enumerable: own ? own.enumerable : false
        });
        if (client.getView !== wrapper) throw new Error('not-installed');
        wrappedClients.push({ client: client, original: own,
          wrapper: wrapper });
        bump('clients');
      } catch (_) {
        bump('errors');
        try {
          if (own) Object.defineProperty(client, 'getView', own);
          else if (client.getView === wrapper) delete client.getView;
        } catch (_) {}
      }
    }

    var wrapperFactory = function () {
      var client = Reflect.apply(priorFactory, this, arguments);
      if (active && typeof owner.default === 'function' &&
          Object.prototype.hasOwnProperty.call(owner, 'client'))
        wrapClient(client);
      return client;
    };
    wrapperFactory.prototype = priorFactory.prototype;
    try {
      Object.defineProperty(factory, 'createEmsClient', {
        value: wrapperFactory, writable: true,
        enumerable: descriptor.enumerable, configurable: true
      });
      if (factory.createEmsClient !== wrapperFactory)
        throw new Error('not-installed');
    } catch (_) {
      try {
        if (factory.createEmsClient === wrapperFactory)
          Object.defineProperty(factory, 'createEmsClient', descriptor);
      } catch (_) {}
      return fail(16);
    }
    counts.armed = 1;
    observe();
    return {
      snapshot: snapshot,
      stop: function () {
        active = false;
        try {
          if (factory.createEmsClient === wrapperFactory)
            Object.defineProperty(factory, 'createEmsClient', descriptor);
        } catch (_) {}
        for (var i = wrappedClients.length - 1; i >= 0; --i) {
          var held = wrappedClients[i];
          try {
            if (held.client.getView === held.wrapper) {
              if (held.original)
                Object.defineProperty(held.client, 'getView', held.original);
              else delete held.client.getView;
            }
          } catch (_) {}
        }
        counts.armed = 0;
        observe();
      }
    };
  }

  return { arm: arm };
});
