'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const scripts = ['legacy-bgs-capability-classifier.js',
  'legacy-bgs-role-resolver.js', 'legacy-runtime-companions.js'];

function fixture(ids) {
  const timers = new Map();
  let nextTimer = 0;
  function tick() {
    const first = timers.keys().next();
    if (first.done) return false;
    const callback = timers.get(first.value);
    timers.delete(first.value);
    callback();
    return true;
  }
  const context = vm.createContext({
    setTimeout(fn) { const id = ++nextTimer; timers.set(id, fn); return id; },
    clearTimeout(id) { timers.delete(id); }
  });
  for (const name of scripts) vm.runInContext(source(name), context);
  const originalCall = vm.runInContext('Function.prototype.call', context);
  vm.runInContext(`
    var requires = [], nativeCalls = 0, nativeActions = null;
    var nativeActionCalls = [], nativeActionLinks = [];
    var nativeActionFailure = false;
    var modules = new Array(${ids.count}), cache = {};
    function req(id) {
      requires.push(id);
      if (cache[id]) return cache[id].exports;
      var module = cache[id] = {i: id, exports: {}};
      modules[id].call(module.exports, module, module.exports, req);
      return module.exports;
    }
    req.s = ${ids.entry}; req.m = modules; req.c = cache;
    modules[${ids.entry}] = function () {};
    cache[${ids.entry}] = {i: ${ids.entry}, exports: {}};
    function Source() {}
    Source.prototype.loadBgsExperience = function () {};
    Source.prototype.getNavTree = function () {
      return Promise.resolve({items: [{id: 'tab-1'}]});
    };
    Source.prototype.getView = function () {
      return Promise.resolve({children: [{zoneId: 'zone-1'}]});
    };
    modules[${ids.bgs}] = function () {};
    cache[${ids.bgs}] = {i: ${ids.bgs}, exports: {default: Source}};
    modules[${ids.catalog}] = function (m, e) {
      function CatalogServerDataSource() {}
      CatalogServerDataSource.prototype.getCategory = function () {
        ++nativeCalls; return Promise.resolve({stock: true});
      };
      e.CatalogServerDataSource = CatalogServerDataSource;
    };
    modules[${ids.product}] = function (m, e) {
      e.getProduct = function () { ++nativeCalls; return Promise.resolve({stock: true}); };
    };
    modules[${ids.actions}] = function (m, e) {
      e.executeActions = function (actions) {
        nativeActions = actions; nativeActionCalls.push(actions);
        if (actions.length === 1 && actions[0].type === 'NAVIGATE' &&
            actions[0].targetType === 'EMS_VIEW')
          nativeActionLinks.push('psgamestore:browse?viewId=' +
            actions[0].target + '&context=elysion');
        return nativeActionFailure ? false : actions;
      };
    };
    modules[${ids.image}] = function (m, e) {
      e.getNetworkImageURL = function (url) { return 'proxy:' + url; };
      e.getBoxArtUrl = function () { return 'stock'; };
    };
    modules[${ids.search}] = function (m, e) {
      e.TYPE = {SEARCH: 'SEARCH', WISHLIST: 'WISHLIST'};
      e.default = function () { return 'stock-search'; };
    };
    modules[${ids.cart}] = function (m, e) {
      e.default = {cart: function () { return 'stock-cart'; }};
    };
    modules[${ids.routes}] = function (m, e) {
      e.ROUTE = {STANDALONE_VIEW: 'StandaloneView'};
    };
    modules[${ids.navigation}] = function (m, e) {
      e.NavigationService = {navigatorRef: {current: {dispatch() {},
        state: {nav: {index: 0,
          routes: [{routeName: 'Main', key: 'main-1'}]}}}},
        navigate(route, payload) {
          this.last = [route, payload];
          const nav = this.navigatorRef.current.state.nav;
          nav.routes.push({routeName: route, params: payload,
            key: 'search-1'});
          nav.index = nav.routes.length - 1;
          return true;
        },
        goBack() {
          const nav = this.navigatorRef.current.state.nav;
          nav.routes.pop(); nav.index = nav.routes.length - 1;
        },
        setParams() {}};
    };
    var exitCalls = 0, searchRegistered = [];
    modules[${ids.count - 1}] = function (m, e) {
      e.exitApp = function () { ++exitCalls; };
    };
    var productId = 'kfc-product-1', categoryId = 'kfc-category-1';
    var artUrl = 'http://local-store/art/cover.png';
    var adapter = {
      status() { return {installed: true, detailViewsEnabled: true}; },
      isSyntheticCategory(id) { return id === categoryId; },
      syntheticCategoryPage(id, offset, limit) {
        return {categoryId: id, offset: offset, limit: limit,
          products: [{id: productId, media: {images: [{url: artUrl}]}}]};
      },
      isSyntheticProductId(id) { return id === productId; },
      syntheticProductDetail(id) { return {id: id, media: {images: [{url: artUrl}]}}; },
      syntheticDetailViewId(id) { return id === productId ? 'detail-view' : null; },
      syntheticExperience() { return {views: [{imageUrl: artUrl}]}; }
    };
    globalThis.__kfcStoreFetchAdapterV1 = adapter;
    globalThis.KfcColdBgsSeed = {registerSearchResult(id) {
      searchRegistered.push(id); return true;
    }};
    globalThis.KfcFullOverlay = {
      status() { return {installed: true, active: true}; },
      isSyntheticCategory() { return false; },
      detailViewId(id) { return id === productId ? 'detail-view' : null; },
      confirmationViewId(id) { return id === productId ? 'confirm-view' : null; },
      hasCommittedUtilityViews() { return true; },
      utilityViewIds() { return {
        search: '4b464355-544c-8000-8001-4b464355544c',
        wishlist: '4b464355-544c-8000-8002-4b464355544c',
        cart: '4b464355-544c-8000-8003-4b464355544c'}; }
    };
  `, context);
  const report = context.KfcLegacyBgsRoleResolver.inspect(context.req);
  assert.equal(report.state, 2);
  assert.equal(context.KfcLegacyCompanions.armCaptured(context.req, {
    activeBundle: true, entryId: ids.entry, moduleCount: ids.count,
    roles: report
  }), true);
  return {context, originalCall, expire: tick, tick,
    pendingTimers() { return timers.size; }};
}

test('late naturally loaded visual roles work with shifted IDs and no eager require', async () => {
  for (const ids of [
    {entry: 123, count: 1500, bgs: 700, catalog: 701, product: 702,
      actions: 703, image: 704, search: 705, cart: 706, routes: 707,
      navigation: 708},
    {entry: 605, count: 1764, bgs: 1108, catalog: 552, product: 553,
      actions: 554, image: 555, search: 556, cart: 557, routes: 558,
      navigation: 559}
  ]) {
    const f = fixture(ids), c = f.context;
    assert.equal(c.requires.length, 0, 'companion may not load modules');
    const catalog = c.req(ids.catalog);
    const product = c.req(ids.product);
    const actions = c.req(ids.actions);
    const images = c.req(ids.image);
    const search = c.req(ids.search);
    const cart = c.req(ids.cart);
    c.req(ids.routes); c.req(ids.navigation);
    assert.equal(c.requires.length, 8, 'only test-driven natural loads');
    const page = await new catalog.CatalogServerDataSource()
      .getCategory(c.categoryId, 20, 20, 0);
    assert.equal(page.products[0].id, c.productId);
    assert.equal((await product.getProduct(c.productId)).id, c.productId);
    assert.equal((await product.getProduct('sony')).stock, true);
    const input = [{type: 'NAVIGATE', targetType: 'PRODUCT',
      target: c.productId}];
    actions.executeActions(input);
    assert.equal(c.nativeActions[0].targetType, 'EMS_VIEW');
    assert.equal(c.nativeActions[0].target, 'detail-view');
    assert.equal(c.nativeActionLinks[0],
      'psgamestore:browse?viewId=detail-view&context=elysion');
    assert.equal(input[0].targetType, 'PRODUCT');
    assert.equal(images.getNetworkImageURL(c.artUrl), c.artUrl);
    assert.equal(images.getNetworkImageURL('https://sony/art'),
      'proxy:https://sony/art');
    assert.equal(search.default('SEARCH'), true);
    assert.equal(cart.default.cart(), true);
    assert.equal(c.req(ids.navigation).NavigationService.last, undefined,
      'utility navigation must not open a separate standalone route');
    assert.equal(JSON.stringify(c.nativeActionCalls.slice(-2).map(actions =>
      [actions[0].type, actions[0].targetType, actions[0].target])),
      JSON.stringify([
      ['NAVIGATE', 'EMS_VIEW', '4b464355-544c-8000-8001-4b464355544c'],
      ['NAVIGATE', 'EMS_VIEW', '4b464355-544c-8000-8003-4b464355544c']
    ]), 'Search and Cart use the same Store-owned action path as cards');
    assert.equal(c.nativeActionLinks[2],
      'psgamestore:browse?viewId=4b464355-544c-8000-8003-4b464355544c&context=elysion',
      'Cart uses the same Store link route as a product card');
    const status = c.KfcLegacyCompanions.status();
    assert.equal(status.utility.searchHandlerCalls, 1);
    assert.equal(status.utility.searchUtilityOpened, 1);
    assert.equal(status.utility.cartHandlerCalls, 1);
    assert.equal(status.utility.cartUtilityOpened, 1);
    assert.equal(status.utility.navigationAttempts, 2);
    assert.equal(status.utility.navigationReturned, 2);
    assert.equal(status.roles.catalog, true);
    assert.equal(status.roles.product, true);
    assert.equal(status.roles.actions, true);
    assert.equal(status.roles.image, true);
    assert.equal(status.roles.search, true);
    assert.equal(status.roles.cart, true);
    f.expire();
    assert.equal(c.KfcLegacyCompanions.status().state, 3);
    assert.equal(vm.runInContext('Function.prototype.call', c),
      f.originalCall);
    c.KfcLegacyCompanions.uninstall();
    assert.equal((await product.getProduct('sony')).stock, true);
  }
});

test('natural lazy Search factory is decorated before its first press', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  f.expire();
  assert.equal(c.KfcLegacyCompanions.status().state, 3);
  assert.equal(c.requires.length, 0, 'lazy observer does not load modules');
  assert.ok(c.KfcLegacyCompanions.status().lazyFactories > 0);
  c.req(ids.actions);
  const search = c.req(ids.search);
  const cart = c.req(ids.cart);
  c.req(ids.routes); c.req(ids.navigation);
  assert.equal(c.KfcLegacyCompanions.status().roles.search, true);
  assert.equal(c.KfcLegacyCompanions.status().roles.cart, true);
  assert.equal(c.KfcLegacyCompanions.status().roles.navigation, true);
  assert.ok(c.KfcLegacyCompanions.status().lazyFactoryCalls >= 4);
  assert.equal(c.KfcLegacyCompanions.status().lazyFactories, 0,
    'remaining factory wrappers are restored once utility roles resolve');
  assert.equal(search.default('SEARCH'), true);
  assert.equal(cart.default.cart(), true);
  assert.equal(c.req(ids.navigation).NavigationService.last, undefined);
  assert.equal(c.nativeActions[0].target,
    '4b464355-544c-8000-8003-4b464355544c');
  c.KfcLegacyCompanions.uninstall();
});

test('Cart waits for a verified Store action executor instead of taking a standalone route', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  const cart = c.req(ids.cart);
  c.req(ids.routes); c.req(ids.navigation);
  assert.equal(c.KfcLegacyCompanions.status().roles.actions, false);
  assert.equal(cart.default.cart(), false);
  assert.equal(c.nativeActionCalls.length, 0);
  assert.equal(c.req(ids.navigation).NavigationService.last, undefined);
  c.req(ids.actions);
  assert.equal(c.KfcLegacyCompanions.status().roles.actions, true);
  assert.equal(cart.default.cart(), true);
  assert.equal(c.nativeActions[0].target,
    '4b464355-544c-8000-8003-4b464355544c');
  assert.equal(c.req(ids.navigation).NavigationService.last, undefined);
  c.KfcLegacyCompanions.uninstall();
});

test('first top-bar Search press loads its deeplink module and reaches KFC', () => {
  // The 14.42 Store top bar naturally does: require(search).default(
  // require(search).TYPE.SEARCH). The factory must be observed before the
  // require call returns to this press callback.
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  c.req(ids.cart); c.req(ids.routes); c.req(ids.navigation);
  vm.runInContext(`modules[700] = function (m,e,req) {
    e.pressSearch = function () {
      var target = req(556);
      return target.default(target.TYPE.SEARCH);
    };
  };`, c);
  const topbar = c.req(700);
  vm.runInContext(`var kfcSearchPresses = 0;
    globalThis.KfcLegacyRuntimeSearch = {press() {
      ++kfcSearchPresses; return true;
    }};`, c);
  const originalSearchFactory = c.req.m[ids.search];
  f.expire();
  assert.equal(c.KfcLegacyCompanions.status().roles.search, false);
  assert.equal(topbar.pressSearch(), true);
  assert.equal(c.req.m[ids.search], originalSearchFactory,
    'natural factory identity is restored before require returns');
  assert.equal(c.req(ids.search), c.req.c[ids.search].exports,
    'the Store receives its own cached exports object');
  assert.equal(c.req.c[ids.search].exports.TYPE.SEARCH, 'SEARCH');
  assert.equal(c.kfcSearchPresses, 1);
  assert.equal(c.KfcLegacyCompanions.status().utility.searchBridgeAccepted, 1);
  assert.equal(c.KfcLegacyCompanions.status().lazyFactories, 0);
  c.KfcLegacyCompanions.uninstall();
});

test('lazy factory exceptions and Store cleanup restore original factories', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  vm.runInContext(`modules[777] = function () {
    throw new Error('factory failure');
  };`, c);
  const searchFactory = c.req.m[ids.search];
  const throwingFactory = c.req.m[777];
  f.expire();
  assert.notEqual(c.req.m[ids.search], searchFactory);
  assert.notEqual(c.req.m[777], throwingFactory);
  assert.throws(() => c.req(777), /factory failure/);
  assert.equal(c.req.m[777], throwingFactory,
    'throwing factory is restored without changing its exception');
  c.KfcLegacyCompanions.uninstall();
  assert.equal(c.req.m[ids.search], searchFactory);
  assert.equal(c.KfcLegacyCompanions.status().lazyFactories, 0);
});

test('a throwing role inspection cannot replace a successful Store factory return', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  vm.runInContext(`modules[777] = function (m, e) {
    e.TYPE = {SEARCH: 'SEARCH', WISHLIST: 'WISHLIST'};
    return 4815;
  };`, c);
  const original = c.req.m[777];
  f.expire();
  assert.notEqual(c.req.m[777], original);
  // Only the final loader-identity read in inspectRoles throws. Reads made
  // by the classifier itself still see the real entry ID.
  vm.runInContext(`Object.defineProperty(req, 's', {
    configurable: true,
    get() {
      var caller = (new Error()).stack.split('\\n')[2] || '';
      if (caller.indexOf('inspectRoles') !== -1)
        throw new Error('role inspection fault');
      return 605;
    }
  });`, c);
  const module = {i: 777, exports: {}};
  c.req.c[777] = module;
  const result = c.req.m[777].call(module.exports,
    module, module.exports, c.req);
  assert.equal(result, 4815, 'observer failure must preserve factory return');
  assert.equal(module.exports.TYPE.SEARCH, 'SEARCH');
  assert.equal(c.req.m[777], original);
  assert.equal(c.KfcLegacyCompanions.status().state, 5);
  assert.equal(c.KfcLegacyCompanions.status().lazyFactories, 0);
});

test('sparse late refresh discovers naturally loaded icons without an explicit host scan', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  f.expire();
  assert.equal(c.KfcLegacyCompanions.status().state, 3);
  assert.equal(f.pendingTimers(), 1);
  const search = c.req(ids.search);
  const cart = c.req(ids.cart);
  c.req(ids.actions);
  c.req(ids.routes);
  vm.runInContext(`modules[559] = function (m, e) {
    e.default = {navigatorRef: {current: {dispatch() {}}},
      navigate(route, payload) { this.last = [route, payload]; return true; },
      setParams() {}};
  };`, c);
  const service = c.req(ids.navigation).default;
  assert.equal(c.KfcLegacyCompanions.status().roles.search, true);
  f.tick();
  assert.equal(c.KfcLegacyCompanions.status().roles.search, true);
  assert.equal(c.KfcLegacyCompanions.status().roles.cart, true);
  assert.equal(c.KfcLegacyCompanions.status().roles.navigation, true);
  assert.equal(f.pendingTimers(), 0, 'background timer stops once roles resolve');
  assert.equal(search.default('SEARCH'), true);
  assert.equal(cart.default.cart(), true);
  assert.equal(service.last, undefined,
    'Store action routing does not use the standalone navigator');
  assert.equal(c.nativeActions[0].target,
    '4b464355-544c-8000-8003-4b464355544c');
  assert.equal(c.requires.length, 5, 'no module was required by the hook');
  c.KfcLegacyCompanions.uninstall();
});

test('a wrapped icon routes through verified actions without a late navigator', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  f.expire();
  const search = c.req(ids.search);
  const cart = c.req(ids.cart);
  c.req(ids.actions);
  c.req(ids.routes);
  f.tick();
  assert.equal(c.KfcLegacyCompanions.status().roles.navigation, false);
  const navigation = c.req(ids.navigation).NavigationService;
  assert.equal(search.default('SEARCH'), true);
  assert.equal(cart.default.cart(), true);
  assert.equal(navigation.last, undefined);
  assert.equal(c.nativeActions[0].target,
    '4b464355-544c-8000-8003-4b464355544c');
  c.KfcLegacyCompanions.uninstall();
  assert.equal(f.pendingTimers(), 0);
});

test('late refresh budget ends after eight sparse cache checks', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  f.expire();
  let ticks = 0;
  while (f.tick()) ++ticks;
  assert.equal(ticks, 8);
  assert.equal(f.pendingTimers(), 0);
  assert.equal(c.KfcLegacyCompanions.status().roles.search, false);
  assert.equal(c.requires.length, 0);
  c.KfcLegacyCompanions.uninstall();
});

test('Search bridge receives Search press and can route exact local results', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  c.req(ids.actions);
  const search = c.req(ids.search);
  c.req(ids.routes);
  const service = c.req(ids.navigation).NavigationService;
  c.req(ids.count - 1);
  vm.runInContext(`var searchPresses = 0;
    globalThis.KfcLegacyRuntimeSearch = {
      press() { ++searchPresses; return true; }
    };`, c);
  assert.equal(search.default('SEARCH'), true);
  assert.equal(c.searchPresses, 1);
  assert.equal(c.KfcLegacyCompanions.status().utility.searchBridgeAccepted, 1);
  assert.equal(c.KfcLegacyCompanions.status().utility.navigationAttempts, 0);
  assert.equal(service.last, undefined,
    'typed search handles first press before view navigation');
  const resultId = '4b464353-5253-8000-8006-012345abcdef';
  assert.equal(c.KfcLegacyCompanions.navigateSearchResult(resultId), true);
  assert.equal(c.nativeActions, null);
  assert.equal(service.last[0], 'StandaloneView');
  assert.equal(service.last[1].link, 'EMS_VIEW:' + resultId);
  assert.equal(c.searchRegistered[0], resultId);
  assert.equal(c.KfcLegacyCompanions.status().utility.navigationReturned, 1);
  assert.equal(c.KfcLegacyCompanions.status().searchBackHandled, 0);
  c.req(ids.count - 1).exitApp();
  assert.equal(c.exitCalls, 0, 'exact Search Back suppresses Store exit');
  assert.equal(c.KfcLegacyCompanions.status().searchBackHandled, 1);
  service.goBack();
  assert.equal(service.navigatorRef.current.state.nav.index, 0);
  c.req(ids.count - 1).exitApp();
  assert.equal(c.exitCalls, 1, 'other exitApp calls delegate');
  assert.equal(c.KfcLegacyCompanions.status().searchBackRefused, 1);
  assert.equal(c.KfcLegacyCompanions.navigateSearchResult('sony-view'), false);
  assert.equal(c.nativeActions, null);
  c.KfcLegacyCompanions.uninstall();
});

test('Search Back guard follows a naturally loaded exit factory on first Back', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  c.req(ids.actions); c.req(ids.routes); c.req(ids.navigation);
  const exitId = ids.count - 1;
  assert.equal(c.requires.includes(exitId), false);
  assert.equal(c.KfcLegacyCompanions.searchRouteReady(), true,
    'the Store can arm a bounded observer before exitApp is cached');
  assert.equal(c.requires.includes(exitId), false,
    'readiness never eagerly requires the exit module');
  const resultId = '4b464353-5253-8000-8006-012345abcdef';
  assert.equal(c.KfcLegacyCompanions.navigateSearchResult(resultId), true);
  assert.equal(c.searchRegistered[0], resultId);
  const exit = c.req(exitId);
  assert.equal(typeof exit.exitApp, 'function');
  exit.exitApp();
  assert.equal(c.exitCalls, 0,
    'Back receives the guarded export before require returns');
  assert.equal(c.KfcLegacyCompanions.status().searchBackHandled, 1);
  c.req(ids.navigation).NavigationService.goBack();
  exit.exitApp();
  assert.equal(c.exitCalls, 1,
    'unrelated exits still use the original Store handler');
  c.KfcLegacyCompanions.uninstall();
});

test('Search Back guard re-arms lazy factories after the startup observer ends', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  c.req(ids.actions); c.req(ids.search); c.req(ids.cart);
  c.req(ids.routes); c.req(ids.navigation);
  vm.runInContext(`
    modules[11]=function(m,e,r){
      Object.defineProperty(e,'ExitHandler',{
        enumerable:true,get:function(){return r(611);}});
    };
    modules[611]=function(m,e){
      e.exitApp=function(){++exitCalls;};
    };
    modules[${ids.count - 1}]=function(m,e,r){
      var provider=r(11);
      e.exitApp=function(){return provider.ExitHandler.exitApp();};
    };
  `, c);
  assert.equal(f.expire(), true);
  assert.equal(c.KfcLegacyCompanions.status().state, 3);
  assert.equal(c.KfcLegacyCompanions.status().lazyFactories, 0,
    'startup role observation already completed');
  assert.equal(c.KfcLegacyCompanions.searchRouteReady(), true);
  assert.ok(c.KfcLegacyCompanions.status().lazyFactories > 0,
    'Search press re-arms unloaded factories until exact Back');
  const resultId = '4b464353-5253-8000-8006-012345abcdef';
  assert.equal(c.KfcLegacyCompanions.navigateSearchResult(resultId), true);
  const exit = c.req(ids.count - 1);
  assert.deepEqual(Array.from(c.requires.slice(-2)), [ids.count - 1, 11],
    'the Back export loads its provider in the same require');
  assert.ok(c.KfcLegacyCompanions.status().lazyFactories > 0,
    'the observer stays active after finding the first candidate');
  exit.exitApp();
  assert.equal(c.exitCalls, 0);
  assert.equal(c.requires.includes(611), false,
    'the exact result Back never reaches the native exit handler');
  assert.equal(c.KfcLegacyCompanions.status().lazyFactories, 0,
    'the exact result Back ends observation');
  c.req(ids.navigation).NavigationService.goBack();
  exit.exitApp();
  assert.equal(c.requires.at(-1), 611);
  assert.equal(c.exitCalls, 1);
  c.KfcLegacyCompanions.uninstall();
});

test('a second natural exit export before Search navigation declines the result', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  c.req(ids.actions); c.req(ids.routes); c.req(ids.navigation);
  f.expire();
  vm.runInContext(`modules[563]=function(m,e){
    e.exitApp=function(){};
  };`, c);
  assert.equal(c.KfcLegacyCompanions.searchRouteReady(), true);
  c.req(563);
  c.req(ids.count - 1);
  const resultId = '4b464353-5253-8000-8006-012345abcdef';
  assert.equal(c.KfcLegacyCompanions.navigateSearchResult(resultId), false);
  assert.equal(c.searchRegistered.length, 0);
  assert.equal(c.req(ids.navigation).NavigationService.last, undefined);
  c.KfcLegacyCompanions.uninstall();
});

test('a second exit export before result Back invalidates suppression', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  c.req(ids.actions); c.req(ids.search); c.req(ids.cart);
  c.req(ids.routes); c.req(ids.navigation);
  f.expire();
  vm.runInContext(`modules[563]=function(m,e){
    e.exitApp=function(){};
  };`, c);
  const resultId = '4b464353-5253-8000-8006-012345abcdef';
  assert.equal(c.KfcLegacyCompanions.navigateSearchResult(resultId), true);
  c.req(563);
  const actual = c.req(ids.count - 1);
  actual.exitApp();
  assert.equal(c.exitCalls, 1,
    'an ambiguous late exit delegates instead of suppressing the wrong one');
  assert.equal(c.KfcLegacyCompanions.status().searchBackHandled, 0);
  assert.equal(c.KfcLegacyCompanions.searchRouteReady(), false);
  c.KfcLegacyCompanions.uninstall();
});

test('Search Back guard delegates other exits and refuses ambiguous exports', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const first = fixture(ids), c = first.context;
  c.req(ids.actions); c.req(ids.routes); c.req(ids.navigation);
  c.req(ids.count - 1);
  const resultId = '4b464353-5253-8000-8006-012345abcdef';
  assert.equal(c.KfcLegacyCompanions.navigateSearchResult(resultId), true);
  c.req(ids.count - 1).exitApp('foreign-close');
  assert.equal(c.exitCalls, 1, 'exit with arguments delegates');
  const service = c.req(ids.navigation).NavigationService;
  service.navigatorRef.current.state.nav.routes.at(-1).params.link =
    'EMS_VIEW:aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  c.req(ids.count - 1).exitApp();
  assert.equal(c.exitCalls, 2, 'another view cannot suppress exit');
  c.KfcLegacyCompanions.uninstall();

  const second = fixture(ids), d = second.context;
  d.req(ids.actions); d.req(ids.routes); d.req(ids.navigation);
  d.req(ids.count - 1);
  vm.runInContext(`cache[563]={i:563,exports:{exitApp:function(){}}};
    modules[563]=function(){};`, d);
  assert.equal(d.KfcLegacyCompanions.navigateSearchResult(resultId), false);
  assert.equal(d.searchRegistered.length, 0,
    'ambiguous exit role cannot mutate the BGS cache');
  assert.equal(d.req(ids.navigation).NavigationService.last, undefined);
  d.KfcLegacyCompanions.uninstall();
});

test('Search navigation fails closed if exit wrapper changes or a duplicate loads later', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const resultId = '4b464353-5253-8000-8006-012345abcdef';
  const first = fixture(ids), c = first.context;
  c.req(ids.actions); c.req(ids.routes); c.req(ids.navigation);
  c.req(ids.count - 1);
  assert.equal(c.KfcLegacyCompanions.navigateSearchResult(resultId), true);
  const service = c.req(ids.navigation).NavigationService;
  service.goBack();
  c.req(ids.count - 1).exitApp = function () { ++c.exitCalls; };
  assert.equal(c.KfcLegacyCompanions.navigateSearchResult(resultId), false);
  assert.equal(c.searchRegistered.length, 1,
    'changed exit wrapper cannot register a second result');
  assert.equal(service.navigatorRef.current.state.nav.index, 0);
  c.KfcLegacyCompanions.uninstall();

  const second = fixture(ids), d = second.context;
  d.req(ids.actions); d.req(ids.routes); d.req(ids.navigation);
  d.req(ids.count - 1);
  assert.equal(d.KfcLegacyCompanions.navigateSearchResult(resultId), true);
  const secondService = d.req(ids.navigation).NavigationService;
  secondService.goBack();
  vm.runInContext(`cache[563]={i:563,exports:{exitApp:function(){}}};
    modules[563]=function(){};`, d);
  assert.equal(d.KfcLegacyCompanions.navigateSearchResult(resultId), false);
  assert.equal(d.searchRegistered.length, 1,
    'late ambiguous exit export cannot register a second result');
  assert.equal(secondService.navigatorRef.current.state.nav.index, 0);
  d.KfcLegacyCompanions.uninstall();
});

test('utility counters distinguish rejected Search and failed Cart navigation', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  c.req(ids.actions);
  const search = c.req(ids.search);
  const cart = c.req(ids.cart);
  c.req(ids.routes);
  const service = c.req(ids.navigation).NavigationService;
  vm.runInContext(`globalThis.KfcLegacyRuntimeSearch = {
    press() { return false; }
  };`, c);
  c.nativeActionFailure = true;
  assert.equal(search.default('SEARCH'), false);
  assert.equal(cart.default.cart(), false);
  const t = c.KfcLegacyCompanions.status().utility;
  assert.equal(t.searchHandlerCalls, 1);
  assert.equal(t.searchBridgeCalls, 1);
  assert.equal(t.searchBridgeRejected, 1);
  assert.equal(t.searchUtilityAttempts, 1);
  assert.equal(t.searchUtilityOpened, 0);
  assert.equal(t.cartHandlerCalls, 1);
  assert.equal(t.cartUtilityAttempts, 1);
  assert.equal(t.cartUtilityOpened, 0);
  assert.equal(t.navigationAttempts, 2);
  assert.equal(t.navigationReturned, 0);
  assert.equal(t.navigationRejected, 2);
  c.KfcLegacyCompanions.uninstall();
});

test('optional Install seam consumes only a validated single local CTA', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  const actions = c.req(ids.actions);
  const cta = [{type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'confirm-view'}];
  assert.equal(actions.executeActions(cta).length, 1,
    'without injected bridge the original action is unchanged');
  vm.runInContext(`var matches = 0, dispatches = 0;
    globalThis.__kfcStoreLegacyInstallActionV1 = {
      match(action) { ++matches; return action.target === 'confirm-view' ?
        productId : null; },
      dispatch(id) { ++dispatches; return false; }
    };`, c);
  const prior = c.nativeActions;
  assert.equal(actions.executeActions(cta), false,
    'a refused local CTA never falls through to Sony actions');
  assert.equal(c.nativeActions, prior);
  assert.equal(c.matches, 1);
  assert.equal(c.dispatches, 1);
  const foreign = [{type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'sony-view'}];
  assert.equal(actions.executeActions(foreign).length, 1);
  assert.equal(c.dispatches, 1);
  assert.equal(actions.executeActions(cta.concat(cta)).length, 2,
    'multiple actions are never interpreted as one Install press');
  assert.equal(c.dispatches, 1);
  c.KfcLegacyCompanions.uninstall();
});

test('stale local Install confirmation cannot bypass the native bridge', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  const actions = c.req(ids.actions);
  vm.runInContext(`var installMatches = 0, installDispatches = 0;
    var statusRetries = 0;
    globalThis.__kfcStoreLegacyInstallActionV1 = {
      match() { ++installMatches; return null; },
      dispatch() { ++installDispatches; return false; },
      confirmationProduct(action) {
        return action.target === 'confirm-view' ? productId : null;
      },
      retryConfirmationStatus(id) {
        if (id === productId) ++statusRetries;
        return true;
      }
    };`, c);
  const stale = [{type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'confirm-view'}];
  assert.equal(actions.executeActions(stale), false,
    'a KFC CTA with stale admission does not open the confirmation page');
  assert.equal(c.nativeActionCalls.length, 0);
  assert.equal(c.installMatches, 1);
  assert.equal(c.installDispatches, 0);
  assert.equal(c.statusRetries, 1);
  const foreign = [{type: 'NAVIGATE', targetType: 'EMS_VIEW',
    target: 'sony-view'}];
  assert.equal(actions.executeActions(foreign), foreign,
    'foreign navigation keeps the original Store behavior');
  assert.equal(c.nativeActionCalls.length, 1);
  assert.equal(c.statusRetries, 1);
  assert.equal(actions.executeActions(stale.concat(stale)).length, 2,
    'a batch of actions is not mistaken for one local CTA');
  assert.equal(c.nativeActionCalls.length, 2);
  c.KfcLegacyCompanions.uninstall();
});

test('optional native account seam consumes only one local account action', () => {
  const ids = {entry: 605, count: 1764, bgs: 1108, catalog: 552,
    product: 553, actions: 554, image: 555, search: 556,
    cart: 557, routes: 558, navigation: 559};
  const f = fixture(ids), c = f.context;
  const actions = c.req(ids.actions);
  const account = [{type: 'NAVIGATE', targetType: 'EMS_CATEGORY',
    target: 'local-account-category'}];
  vm.runInContext(`var accountMatches = 0, accountDispatches = 0;
    globalThis.__kfcStoreLegacyAccountActionV1 = {
      match(action) { ++accountMatches;
        return action.target === 'local-account-category' ?
          {kind: 'sign_in'} : null; },
      dispatch() { ++accountDispatches; return false; }
    };`, c);
  const prior = c.nativeActions;
  assert.equal(actions.executeActions(account), false,
    'a refused local account press never reaches Sony navigation');
  assert.equal(c.nativeActions, prior);
  assert.equal(c.accountMatches, 1);
  assert.equal(c.accountDispatches, 1);
  assert.equal(actions.executeActions([{type: 'NAVIGATE',
    targetType: 'EMS_CATEGORY', target: 'sony-category'}]).length, 1);
  assert.equal(c.accountDispatches, 1);
  assert.equal(actions.executeActions(account.concat(account)).length, 2);
  assert.equal(c.accountDispatches, 1);
  c.KfcLegacyCompanions.uninstall();
});

test('late optional-role ambiguity keeps independently verified Store actions', () => {
  const ids = {entry: 17, count: 900, bgs: 30, catalog: 31, product: 32,
    actions: 33, image: 34, search: 35, cart: 36, routes: 37,
    navigation: 38};
  const f = fixture(ids), c = f.context;
  c.req(ids.catalog);
  const actions = c.req(ids.actions);
  const search = c.req(ids.search);
  const cart = c.req(ids.cart);
  c.req(ids.routes); c.req(ids.navigation);
  assert.equal(c.KfcLegacyCompanions.status().roles.catalog, true);
  assert.equal(c.KfcLegacyCompanions.status().roles.product, false);
  vm.runInContext(`modules[400] = function (m,e) {
    function Other() {} Other.prototype.getCategory = function () {};
    e.CatalogServerDataSource = Other;
  };`, c);
  c.req(400);
  assert.equal(c.KfcLegacyCompanions.status().state, 2);
  assert.equal(c.KfcLegacyCompanions.status().lateAmbiguousMask & 2, 2);
  assert.equal(c.KfcLegacyCompanions.status().roles.catalog, true);
  assert.equal(c.KfcLegacyCompanions.status().roles.actions, true);
  assert.equal(c.KfcLegacyCompanions.status().roles.search, true);
  assert.equal(c.KfcLegacyCompanions.status().roles.cart, true);
  actions.executeActions([{type: 'NAVIGATE', targetType: 'PRODUCT',
    target: c.productId}]);
  assert.equal(c.nativeActions[0].targetType, 'EMS_VIEW');
  assert.equal(search.default('SEARCH'), true);
  assert.equal(cart.default.cart(), true);
  assert.equal(c.KfcLegacyCompanions.status().roles.product, false);
  assert.equal(c.requires.length, 7);
  c.KfcLegacyCompanions.uninstall();
});

test('late image ambiguity preserves only its originally verified export', () => {
  const ids = {entry: 19, count: 900, bgs: 40, catalog: 41, product: 42,
    actions: 43, image: 44, search: 45, cart: 46, routes: 47,
    navigation: 48};
  const f = fixture(ids), c = f.context;
  c.req(ids.image);
  vm.runInContext(`modules[401] = function (m,e) {
    e.getNetworkImageURL = function () {};
    e.getBoxArtUrl = function () {};
  };`, c);
  c.req(401);
  const roleReport = c.KfcLegacyBgsRoleResolver.inspect(c.req);
  assert.equal(roleReport.state, 2);
  assert.equal(roleReport.roles.image, null);
  assert.equal(roleReport.ambiguousMask & 64, 64);
  assert.equal(c.KfcLegacyCompanions.status().state, 2);
  assert.equal(c.KfcLegacyCompanions.status().lateAmbiguousMask & 64, 64);
  assert.equal(c.KfcLegacyCompanions.status().roles.image, true);
  assert.equal(c.req(ids.image).getNetworkImageURL(c.artUrl),
    c.artUrl, 'the verified export stays decorated');
  assert.equal(c.req(401).getNetworkImageURL(c.artUrl), undefined,
    'the newly ambiguous export is never decorated');
  c.KfcLegacyCompanions.uninstall();
});

test('late route and navigation aliases cannot divert verified utility actions', () => {
  const ids = {entry: 19, count: 900, bgs: 40, catalog: 41, product: 42,
    actions: 43, image: 44, search: 45, cart: 46, routes: 47,
    navigation: 48};
  const f = fixture(ids), c = f.context;
  c.req(ids.actions);
  const search = c.req(ids.search);
  const cart = c.req(ids.cart);
  c.req(ids.routes);
  const navigation = c.req(ids.navigation).NavigationService;
  vm.runInContext(`modules[402] = function (m,e) {
    e.ROUTE = {STANDALONE_VIEW: 'StandaloneView'};
  }; modules[403] = function (m,e) {
    e.NavigationService = {navigatorRef: {current: {dispatch() {}}},
      navigate() { return true; }, setParams() {}};
  };`, c);
  c.req(402); c.req(403);
  const status = c.KfcLegacyCompanions.status();
  assert.equal(status.state, 2);
  assert.equal(status.lateAmbiguousMask & 384, 384);
  assert.equal(status.roles.navigation, true);
  assert.equal(status.roles.routes, true);
  assert.equal(search.default('SEARCH'), true);
  assert.equal(cart.default.cart(), true);
  assert.equal(navigation.last, undefined);
  assert.equal(c.nativeActions[0].target,
    '4b464355-544c-8000-8003-4b464355544c');
  c.KfcLegacyCompanions.uninstall();
});

test('unrelated natural factories do not repeatedly scan the full cache', () => {
  const ids = {entry: 10, count: 1800, bgs: 20, catalog: 21,
    product: 22, actions: 23, image: 24, search: 25,
    cart: 26, routes: 27, navigation: 28};
  const f = fixture(ids), c = f.context;
  const before = c.KfcLegacyCompanions.status().scans;
  vm.runInContext(`for (var id = 100; id < 1100; ++id) {
    modules[id] = function (m, e) { e.value = 1; };
    req(id);
  }`, c);
  const after = c.KfcLegacyCompanions.status();
  assert.equal(after.factories, 1000);
  assert.equal(after.scans, before);
  assert.equal(c.requires.length, 1000);
  f.expire();
});

test('large local artwork projection remains bounded and uses exact URLs', () => {
  const ids = {entry: 11, count: 1800, bgs: 29, catalog: 30,
    product: 31, actions: 32, image: 33, search: 34,
    cart: 35, routes: 36, navigation: 37};
  const f = fixture(ids), c = f.context;
  vm.runInContext(`__kfcStoreFetchAdapterV1.syntheticExperience = function () {
    var views = [];
    for (var i = 0; i < 5000; ++i)
      views.push({imageUrl: 'http://local-store/art/' + i + '.png'});
    return {views: views};
  };`, c);
  const images = c.req(ids.image);
  const status = c.KfcLegacyCompanions.status();
  assert.ok(status.artCount > 1000 && status.artCount <= 4000);
  assert.equal(images.getNetworkImageURL('http://local-store/art/3999.png'),
    'http://local-store/art/3999.png');
  assert.equal(images.getNetworkImageURL('http://other-host/art/4999.png'),
    'proxy:http://other-host/art/4999.png');
});

test('cold graph telemetry observes BGS, manager, and category without invoking modules', async () => {
  const ids = {entry: 123, count: 1500, bgs: 700, catalog: 701,
    product: 702, actions: 703, image: 704, search: 705,
    cart: 706, routes: 707, navigation: 708, manager: 709};
  const f = fixture(ids), c = f.context;
  assert.equal(c.requires.length, 0);
  const source = new (c.cache[ids.bgs].exports.default)();
  await source.getNavTree();
  await source.getView('view-1');
  vm.runInContext(`modules[709] = function (m, e) {
    function Manager() {}
    Manager.prototype.getNavTree = function () {
      return Promise.resolve([{id: 'tab-1'}, {id: 'tab-2'}]);
    };
    Manager.prototype.getScene = function () {
      return Promise.resolve({children: [{zoneId: 'zone-1'}]});
    };
    Manager.prototype._translateAndHydrateScene = function () {};
    e.default = Manager;
  };`, c);
  const manager = new (c.req(ids.manager).default)();
  await manager.getNavTree();
  await manager.getScene('view-1');
  const catalog = c.req(ids.catalog);
  await new catalog.CatalogServerDataSource()
    .getCategory(c.categoryId, 20, 20, 0);
  const graph = c.KfcLegacyCompanions.status().graph;
  assert.equal(graph.bgsNavCalls, 1);
  assert.equal(graph.bgsNavItems, 1);
  assert.equal(graph.bgsViewCalls, 1);
  assert.equal(graph.bgsViewChildren, 1);
  assert.equal(graph.managerFound, 1);
  assert.equal(graph.managerNavCalls, 1);
  assert.equal(graph.managerNavRoots, 2);
  assert.equal(graph.managerSceneCalls, 1);
  assert.equal(graph.managerSceneChildren, 1);
  assert.equal(graph.categoryCalls, 1);
  assert.equal(graph.categoryProducts, 1);
  assert.equal(c.requires.length, 2, 'only natural module loads are observed');
  c.KfcLegacyCompanions.uninstall();
  assert.equal(await source.getView('view-1').then(view => view.children.length), 1);
});
