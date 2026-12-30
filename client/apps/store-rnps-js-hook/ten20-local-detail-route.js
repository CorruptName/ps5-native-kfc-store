/* Private 10.20 diagnostic: exact local EMS_VIEW routes only. No product,
 * account, search, package or Install actions. The native caller must gate
 * firmware and loader shape before evaluating this Store-thread script.
 */
(function (root, makeApi) {
  'use strict';
  var api = makeApi();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KfcTen20LocalDetailRoute = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }

  function actionFree(view) {
    var pending = [view], seen = 0;
    while (pending.length) {
      if (++seen > 128) return false;
      var value = pending.pop();
      if (!value || typeof value !== 'object') continue;
      var keys = Object.keys(value);
      for (var i = 0; i < keys.length; ++i) {
        var key = keys[i];
        if (key === 'action' || key === 'route' || key === 'link' ||
            key === 'interactLink' ||
            ((key === 'isFocusable' || key === 'isButton' ||
              key === 'sendAnalyticsImpression') && value[key] === true))
          return false;
        pending.push(value[key]);
      }
    }
    return true;
  }

  function routeMap(plan) {
    if (!object(plan) || !object(plan.model) ||
        !Array.isArray(plan.model.menuItems) ||
        plan.model.menuItems.length !== 2 ||
        !Array.isArray(plan.detailViews) ||
        !Array.isArray(plan.cardTargets) ||
        plan.detailViews.length < 1 || plan.detailViews.length > 5 ||
        plan.cardTargets.length < 1 || plan.cardTargets.length > 5)
      return null;
    var views = Object.create(null), cards = Object.create(null);
    for (var d = 0; d < plan.detailViews.length; ++d) {
      var pair = plan.detailViews[d];
      var view = pair && pair.view;
      if (!object(pair) || !object(view) ||
          !/^cafe1020-0000-5000-8000-[0-9a-f]{12}$/.test(view.id) ||
          view.type !== 'STORE_STANDARD_VIEW' ||
          !Array.isArray(view.children) || view.children.length > 8 ||
          views[view.id] || !actionFree(view)) return null;
      views[view.id] = view;
    }
    for (var t = 0; t < plan.cardTargets.length; ++t) {
      var target = plan.cardTargets[t];
      if (!object(target) || typeof target.componentId !== 'string' ||
          cards[target.componentId] || !views[target.viewId]) return null;
      cards[target.componentId] = target.viewId;
    }
    var matched = 0;
    for (var m = 0; m < plan.model.menuItems.length; ++m) {
      var menu = plan.model.menuItems[m];
      var landing = menu && menu.landingView;
      if (!object(menu) || menu.isPreCachedFeatureScroll !== true ||
          !object(landing) || !Array.isArray(landing.children) ||
          landing.children.length > 32 || !menu.landingLink ||
          menu.landingLink.type !== 'EMS_VIEW' ||
          menu.landingLink.id !== landing.id) return null;
      for (var c = 0; c < landing.children.length; ++c) {
        var card = landing.children[c];
        var attrs = card && card.attributes;
        if (!object(card) || !object(attrs)) return null;
        var viewId = cards[card.id];
        if (viewId) {
          var expected = 'EMS_VIEW:' + viewId;
          if (card.componentType !== 'IMAGE' ||
              attrs.isFocusable !== true || attrs.link !== expected ||
              !card.telemetryData ||
              card.telemetryData.interactLink !== expected) return null;
          ++matched;
        } else if (attrs.isFocusable === true || attrs.link !== undefined ||
                   card.telemetryData &&
                   card.telemetryData.interactLink !== undefined) return null;
      }
    }
    return matched === plan.cardTargets.length ? views : null;
  }

  function arm(req, plan, runtime) {
    if (!runtime || !runtime.Promise ||
        typeof runtime.Promise.resolve !== 'function' ||
        typeof Reflect === 'undefined' ||
        typeof Reflect.apply !== 'function' ||
        typeof req !== 'function' || req.s !== 600 ||
        !Array.isArray(req.m) || req.m.length !== 1778 ||
        !req.c || !req.c[600] || !req.c[1268] ||
        typeof req.m[600] !== 'function' ||
        typeof req.m[1268] !== 'function' ||
        typeof req.m[1263] !== 'function') return null;
    var views = routeMap(plan);
    if (!views) return null;
    var exports = req.c[1268].exports;
    if (!object(exports) || typeof exports.fetchExperience !== 'function')
      return null;
    var descriptor;
    try { descriptor = Object.getOwnPropertyDescriptor(exports, 'fetchView'); }
    catch (_) { return null; }
    if (!descriptor || descriptor.configurable !== true ||
        descriptor.writable !== true ||
        typeof descriptor.value !== 'function') return null;
    var prior = descriptor.value;
    var active = true;
    var wrapper = function (link) {
      if (active && arguments.length === 1 && object(link) &&
          link.type === 'EMS_VIEW' &&
          Object.prototype.hasOwnProperty.call(views, link.id)) {
        try {
          return runtime.Promise.resolve(JSON.parse(
            JSON.stringify(views[link.id])));
        } catch (_) {}
      }
      return Reflect.apply(prior, this, arguments);
    };
    try {
      Object.defineProperty(exports, 'fetchView', {
        value: wrapper, writable: true,
        enumerable: descriptor.enumerable, configurable: true
      });
      if (exports.fetchView !== wrapper) return null;
    } catch (_) { return null; }
    return {
      stop: function () {
        active = false;
        try {
          if (exports.fetchView === wrapper)
            Object.defineProperty(exports, 'fetchView', descriptor);
        } catch (_) {}
      }
    };
  }

  return { arm: arm, validate: routeMap };
});
