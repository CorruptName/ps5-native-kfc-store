/* Private, action-free 10.20 raw EMS seed. The synthetic profile is only a
 * diagnostic input to the Store's own Profile/Experience factories. */
(function (root) {
  'use strict';
  var ID = /^cafe1020-0000-5000-8000-[0-9a-f]{12}$/;
  var ART = /^https?:\/\/[A-Za-z0-9.:-]+\/[^\s@?#]*$/;
  var NEUTRAL = 'never_none_false_false_false';

  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function id(kind, index) {
    var number = (kind * 256 + index + 1).toString(16);
    return 'cafe1020-0000-5000-8000-' +
      ('000000000000' + number).slice(-12);
  }
  function safeArt(product) {
    var images = product && product.media && product.media.images;
    if (!Array.isArray(images) || !images.length) return null;
    var image = null;
    for (var i = 0; i < images.length; ++i)
      if (images[i] && images[i].type === 'GAMEHUB_COVER_ART') {
        image = images[i]; break;
      }
    if (!image) image = images[0];
    return image && typeof image.url === 'string' &&
      image.url.length <= 511 && ART.test(image.url) ? image.url : null;
  }
  function component(kind, index, type, attributes) {
    var componentId = id(kind, index);
    return {
      id: componentId + '-001-en-GB', name: 'KFC ' + type,
      componentType: type, zoneId: id(kind + 100, index),
      offsetX: 172, offsetY: type === 'IMAGE' ? 150 : 520, offsetZ: 2,
      width: type === 'IMAGE' ? 600 : 1200,
      height: type === 'IMAGE' ? 330 : 80,
      attributes: attributes,
      telemetryData: {
        emsComponentId: componentId + '-001-en-GB',
        emsZoneId: id(kind + 100, index)
      },
      criteriaGroups: { text: '' }
    };
  }
  function view(tab, index, product) {
    var viewId = id(3, index);
    return {
      id: viewId, type: 'STORE_STANDARD_VIEW', entityType: 'VIEW',
      blueprintId: id(4, index),
      attributes: {
        width: 1920, height: 820, offsetX: 0, offsetY: 0,
        offsetZ: 0, reportingName: 'KFC ' + tab,
        fixedExperience: false, fixedVC: false
      },
      extendedAttributes: { pixelDensity: 2 },
      children: [
        component(40, index, 'IMAGE', {
          imageUrl: safeArt(product), altText: product.name,
          isFocusable: false, reportingName: 'KFC art',
          sendAnalyticsImpression: false
        }),
        component(50, index, 'SIMPLE-TEXT', {
          text: tab, isFocusable: false, isButton: false,
          fontSize: 'SizeLarge', reportingName: 'KFC tab label',
          sendAnalyticsImpression: false
        })
      ],
      hasExperiment: false,
      telemetryData: { emsViewId: viewId },
      criteriaGroups: { text: '' }
    };
  }
  function makeSeed(storeSafe) {
    if (!object(storeSafe) || !object(storeSafe.categoryResponse) ||
        !Array.isArray(storeSafe.categoryPages) ||
        !object(storeSafe.nativeStoreLayoutV2 || storeSafe.nativeStoreLayout))
      throw new TypeError('bounded Store projection required');
    // categoryResponse is a product page. No account demographics are sent by
    // the Store-safe projection, so use a fixed, visibly labeled test profile.
    var layout = storeSafe.nativeStoreLayoutV2 || storeSafe.nativeStoreLayout;
    var tabs = [];
    var products = [];
    var seen = Object.create(null);
    if (!Array.isArray(layout.tabs))
      throw new TypeError('two tabs required');
    for (var i = 0; i < layout.tabs.length && tabs.length < 2; ++i) {
      var tab = layout.tabs[i];
      if (tab && tab.visible !== false && tab.enabled !== false &&
          typeof tab.label === 'string' && tab.label.length >= 1 &&
          tab.label.length <= 50) tabs.push(tab);
    }
    if (tabs.length !== 2) throw new TypeError('two tabs required');
    for (var p = 0; p < storeSafe.categoryPages.length &&
         products.length < 2; ++p) {
      var page = storeSafe.categoryPages[p];
      if (!page || !Array.isArray(page.products)) continue;
      for (var q = 0; q < page.products.length && products.length < 2; ++q) {
        var product = page.products[q];
        if (!object(product) || product.packageKind !== 'base' ||
            typeof product.id !== 'string' || seen[product.id] ||
            typeof product.name !== 'string' || !product.name.length ||
            product.name.length > 100 || !safeArt(product)) continue;
        seen[product.id] = true;
        products.push(product);
      }
    }
    if (products.length !== 2) throw new TypeError('two base games required');
    var views = [view(tabs[0].label, 0, products[0]),
      view(tabs[1].label, 1, products[1])];
    var navItems = [];
    for (var n = 0; n < 2; ++n) {
      var slug = 'KFC1020_' + n;
      navItems.push({
        id: id(1, n), name: tabs[n].label, slug: slug, type: 'REGULAR',
        items: [{
          id: id(2, n), name: tabs[n].label,
          slug: slug + '_HOME', type: 'REGULAR',
          // #1204 reads links[0].link before #379 NavTree.factory converts it.
          links: [{ link: 'EMS_VIEW:' + views[n].id,
            criteriaGroups: { text: '' } }], items: []
        }]
      });
    }
    var seed = {
      profile: {
        age: 18, locale: 'en-US', language: 'en-US', country: 'US',
        psPlus: NEUTRAL, psNow: NEUTRAL, recsSettings: 'enabled'
      },
      experience: {
        id: id(5, 0), dataSource: 'KFC_LOCAL',
        navTree: { id: id(1, 10), name: 'KFC Store', slug: 'KFC_STORE',
          type: 'REGULAR', items: navItems },
        views: views
      }
    };
    if (!validSeed(seed)) throw new TypeError('native seed contract invalid');
    return seed;
  }
  function actionFree(viewValue) {
    var pending = [viewValue], visited = 0;
    while (pending.length) {
      if (++visited > 160) return false;
      var value = pending.pop();
      if (!value || typeof value !== 'object') continue;
      var keys = Object.keys(value);
      for (var i = 0; i < keys.length; ++i) {
        var key = keys[i], part = value[key];
        if (key === 'action' || key === 'route' || key === 'link' ||
            key === 'interactLink' ||
            ((key === 'isFocusable' || key === 'isButton' ||
              key === 'sendAnalyticsImpression') && part === true))
          return false;
        pending.push(part);
      }
    }
    return true;
  }
  function validSeed(seed) {
    try { return validSeedChecked(seed); } catch (_) { return false; }
  }
  function validSeedChecked(seed) {
    if (!object(seed) || !object(seed.profile) ||
        seed.profile.age !== 18 || seed.profile.locale !== 'en-US' ||
        seed.profile.language !== 'en-US' || seed.profile.country !== 'US' ||
        seed.profile.psPlus !== NEUTRAL || seed.profile.psNow !== NEUTRAL ||
        seed.profile.recsSettings !== 'enabled') return false;
    var raw = seed.experience;
    if (!object(raw) || !ID.test(raw.id) ||
        raw.dataSource !== 'KFC_LOCAL' || !object(raw.navTree) ||
        !Array.isArray(raw.navTree.items) || raw.navTree.items.length !== 2 ||
        !Array.isArray(raw.views) || raw.views.length !== 2) return false;
    var viewIds = Object.create(null);
    for (var i = 0; i < raw.views.length; ++i) {
      var item = raw.views[i];
      if (!object(item) || !ID.test(item.id) || viewIds[item.id] ||
          item.type !== 'STORE_STANDARD_VIEW' ||
          item.entityType !== 'VIEW' || !object(item.attributes) ||
          !Array.isArray(item.children) || item.children.length > 8 ||
          !actionFree(item)) return false;
      for (var j = 0; j < item.children.length; ++j) {
        var child = item.children[j];
        if (!object(child) || typeof child.componentType !== 'string' ||
            !object(child.attributes)) return false;
        if (child.componentType === 'IMAGE' &&
            (typeof child.attributes.imageUrl !== 'string' ||
             !ART.test(child.attributes.imageUrl))) return false;
      }
      viewIds[item.id] = true;
    }
    var linked = Object.create(null), links = 0;
    for (var t = 0; t < 2; ++t) {
      var tab = raw.navTree.items[t];
      if (!object(tab) || typeof tab.name !== 'string' ||
          !Array.isArray(tab.items) || tab.items.length !== 1) return false;
      var landing = tab.items[0];
      if (!object(landing) || !Array.isArray(landing.links) ||
          landing.links.length !== 1 || !object(landing.links[0]) ||
          !object(landing.links[0].criteriaGroups) ||
          landing.links[0].criteriaGroups.text !== '' ||
          typeof landing.links[0].link !== 'string') return false;
      var link = landing.links[0].link;
      if (link.slice(0, 9) !== 'EMS_VIEW:' || !viewIds[link.slice(9)] ||
          linked[link]) return false;
      linked[link] = true;
      ++links;
    }
    return links === 2;
  }
  function armDelivery(req, client, seed, runtime) {
    function fail(stage) {
      if (runtime && typeof runtime.onFailure === 'function')
        try { runtime.onFailure(stage); } catch (_) {}
      return null;
    }
    try { return armDeliveryChecked(req, client, seed, runtime, fail); }
    catch (_) { return fail(8); }
  }
  function armDeliveryChecked(req, client, seed, runtime, fail) {
    // This older seed model has only the pinned 10.20 seam. Generic native
    // trials must use the full model with verified live capability bindings.
    if (root.__kfcNativeDynamicCandidateV1 === true) return fail(9);
    if (!runtime || !runtime.Promise ||
        typeof runtime.Promise.resolve !== 'function' ||
        typeof Reflect === 'undefined' ||
        typeof Reflect.apply !== 'function') return fail(1);
    if (typeof req !== 'function' || req.s !== 600 ||
        !Array.isArray(req.m) || req.m.length !== 1778 || !req.c ||
        !req.c[49] || !req.c[854] || !req.c[367]) return fail(2);
    var owner = req.c[49].exports;
    var Client = req.c[854].exports.default;
    var Delivery = req.c[367].exports.default;
    if (!object(owner) || typeof Client !== 'function' ||
        typeof Delivery !== 'function' || !object(client) ||
        !Client.prototype.isPrototypeOf(client) ||
        !Object.prototype.hasOwnProperty.call(owner, 'client') ||
        owner.client !== client || client.currentExperience !== null ||
        typeof client.clientID !== 'string' || !client.clientID.length ||
        client.clientID.length > 80) return fail(3);
    var delivery = client.delivery;
    if (!object(delivery) || !Delivery.prototype.isPrototypeOf(delivery) ||
        !Object.isExtensible(delivery) ||
        Object.prototype.hasOwnProperty.call(delivery, 'getProfile') ||
        Object.prototype.hasOwnProperty.call(delivery, 'getExperience'))
      return fail(4);
    if (!validSeed(seed)) return fail(5);
    var profileMethod = Object.getOwnPropertyDescriptor(
      Delivery.prototype, 'getProfile');
    var experienceMethod = Object.getOwnPropertyDescriptor(
      Delivery.prototype, 'getExperience');
    if (!profileMethod || typeof profileMethod.value !== 'function' ||
        !experienceMethod || typeof experienceMethod.value !== 'function' ||
        delivery.getProfile !== profileMethod.value ||
        delivery.getExperience !== experienceMethod.value) return fail(6);
    var local = clone(seed);
    var counts = { profile: 0, experience: 0, delegated: 0 };
    var active = true;
    function emit() {
      if (typeof runtime.onStatus === 'function')
        try { runtime.onStatus({ profile: counts.profile,
          experience: counts.experience, delegated: counts.delegated }); }
        catch (_) {}
    }
    function allowed() { return active && owner.client === client; }
    function profileWrapper(options, onError) {
      if (allowed() && this === delivery && arguments.length === 2 &&
          object(options) &&
          (onError === undefined || typeof onError === 'function')) {
        counts.profile++;
        emit();
        return runtime.Promise.resolve(clone(local.profile));
      }
      counts.delegated++;
      emit();
      return Reflect.apply(profileMethod.value, this, arguments);
    }
    function experienceWrapper(clientID, params, onError) {
      if (allowed() && this === delivery && arguments.length === 3 &&
          clientID === client.clientID && object(params) &&
          (onError === undefined || typeof onError === 'function')) {
        counts.experience++;
        emit();
        return runtime.Promise.resolve(clone(local.experience));
      }
      counts.delegated++;
      emit();
      return Reflect.apply(experienceMethod.value, this, arguments);
    }
    try {
      Object.defineProperty(delivery, 'getProfile', {
        value: profileWrapper, writable: true, configurable: true
      });
      Object.defineProperty(delivery, 'getExperience', {
        value: experienceWrapper, writable: true, configurable: true
      });
    } catch (_) {
      try {
        if (delivery.getProfile === profileWrapper)
          delete delivery.getProfile;
        if (delivery.getExperience === experienceWrapper)
          delete delivery.getExperience;
      } catch (_) {}
      return fail(7);
    }
    emit();
    return {
      snapshot: function () { return { profile: counts.profile,
        experience: counts.experience, delegated: counts.delegated }; },
      stop: function () {
        active = false;
        try {
          if (delivery.getProfile === profileWrapper)
            delete delivery.getProfile;
          if (delivery.getExperience === experienceWrapper)
            delete delivery.getExperience;
        } catch (_) {}
      }
    };
  }

  root.KfcTen20NativeSeed = {
    makeSeed: makeSeed, validSeed: validSeed, armDelivery: armDelivery
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
