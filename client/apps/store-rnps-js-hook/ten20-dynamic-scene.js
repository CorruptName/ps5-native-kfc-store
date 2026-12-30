/* Private 10.20 initial Store scene from the current validated backend catalog.
 * The resident helper stages the Store-safe JSON before this script runs.
 * All tiles are display-only. No account, package, route, or install action.
 */
(function (root) {
  'use strict';
  if (!root || typeof root.__kfcStoreVisualJsonV1 !== 'string')
    throw new Error('ten20-catalog-missing');
  var safe = JSON.parse(root.__kfcStoreVisualJsonV1);
  if (!safe || !Array.isArray(safe.categoryPages) ||
      !safe.categoryPages.length || !safe.categoryResponse ||
      !safe.view || safe.packageSelections ||
      !safe.nativeStoreLayout && !safe.nativeStoreLayoutV2)
    throw new Error('ten20-catalog-shape');
  var layout = safe.nativeStoreLayoutV2 || safe.nativeStoreLayout;
  if (!layout || !Array.isArray(layout.tabs))
    throw new Error('ten20-layout-shape');
  var tabs = layout.tabs.filter(function (item) {
    return item && item.visible !== false && item.enabled !== false &&
      typeof item.label === 'string' && item.label.length > 0 &&
      item.label.length <= 50;
  });
  if (tabs.length < 2) throw new Error('ten20-tabs-unavailable');
  // The first two visible tabs are the bounded initial smoke surface.
  tabs = tabs.slice(0, 2);
  var products = [];
  var seen = {};
  safe.categoryPages.forEach(function (page) {
    if (!page || !Array.isArray(page.products)) return;
    page.products.forEach(function (item) {
      if (!item || typeof item.id !== 'string' || seen[item.id] ||
          typeof item.name !== 'string') return;
      seen[item.id] = true;
      if (item.packageKind === 'base')
        products.push(item);
    });
  });
  if (!products.length) throw new Error('ten20-products-unavailable');
  products = products.slice(0, 5);

  function uuid(type, index) {
    var n = (type * 256 + index + 1).toString(16);
    return 'cafe1020-0000-5000-8000-' + ('000000000000' + n).slice(-12);
  }
  function artwork(item, hero) {
    var images = item && item.media && item.media.images;
    if (!Array.isArray(images)) return '';
    var wanted = hero ? 'HERO_BANNER' : 'GAMEHUB_COVER_ART';
    var image = images.filter(function (part) {
      return part && part.type === wanted;
    })[0] || images[0];
    var url = image && image.url;
    return typeof url === 'string' && url.length < 512 &&
      /^https?:\/\/[A-Za-z0-9.:-]+\/[^\s@?#]*$/.test(url) ? url : '';
  }
  function component(type, index, kind, x, y, width, height, attributes) {
    var id = uuid(type, index);
    return {
      id: id + '-001-en-GB', name: 'KFC ' + kind,
      zoneId: uuid(type + 100, index), componentType: kind,
      offsetX: x, offsetY: y, offsetZ: 2,
      width: width, height: height,
      attributes: attributes,
      telemetryData: { emsComponentId: id + '-001-en-GB',
        emsZoneId: uuid(type + 100, index) },
      criteriaGroups: { text: '' }
    };
  }
  function label(text, type, index, x, y, width, height, size) {
    return component(type, index, 'SIMPLE-TEXT', x, y, width, height, {
      text: String(text).slice(0, 100), isFocusable: false,
      isButton: false, fontSize: size,
      reportingName: 'KFC label', sendAnalyticsImpression: false
    });
  }
  function image(item, hero, type, index, x, y, width, height) {
    var url = artwork(item, hero);
    if (!url) return null;
    return component(type, index, 'IMAGE', x, y, width, height, {
      imageUrl: url, altText: String(item.name).slice(0, 100),
      isFocusable: false, reportingName: 'KFC art',
      sendAnalyticsImpression: false
    });
  }
  function landingView(tab, position) {
    var title = tab.label;
    var children = [label(title, 20 + position, 0,
      172, 46, 1576, 64, 'SizeLarge')];
    if (position === 0) {
      var hero = image(products[0], true, 30, 0,
        928, 122, 820, 616);
      if (hero) children.push(hero);
      children.push(label(products[0].name, 31, 0,
        172, 154, 738, 100, 'SizeLarge'));
    } else {
      for (var i = 0; i < Math.min(products.length, 4); ++i) {
        var x = 172 + i * 398;
        var card = image(products[i], false, 40, i,
          x, 184, 382, 190);
        if (card) children.push(card);
        children.push(label(products[i].name, 50, i,
          x, 382, 382, 42, 'SizeXSmall'));
      }
    }
    var viewId = uuid(3, position);
    return {
      id: viewId, type: 'STORE_STANDARD_VIEW', entityType: 'VIEW',
      blueprintId: uuid(4, position),
      attributes: { width: 1920, height: 820, offsetX: 0,
        offsetY: 0, offsetZ: 0, reportingName: 'KFC ' + title,
        fixedExperience: false, fixedVC: false },
      extendedAttributes: { pixelDensity: 2 },
      children: children, hasExperiment: false,
      telemetryData: { emsViewId: viewId },
      criteriaGroups: { text: '' }
    };
  }
  var menuItems = tabs.map(function (tab, position) {
    var view = landingView(tab, position);
    var slug = 'KFC1020_' + position;
    var node = { id: uuid(1, position), name: tab.label,
      type: 'REGULAR', slug: slug, slugs: [slug], items: [] };
    var link = { type: 'EMS_VIEW', id: view.id };
    var landingNode = { id: uuid(2, position), name: tab.label,
      type: 'REGULAR', slug: slug + '_HOME',
      slugs: [slug, slug + '_HOME'], link: link, items: [] };
    return { node: node, landingNode: landingNode,
      landingLink: link, landingView: view,
      isPreCachedFeatureScroll: true };
  });
  var scene = {
    menuItems: menuItems, isPreFetchedExperience: false
  };
  if (root.__kfcTen20FocusDetailRequestedV1 === true) {
    root.__kfcTen20PassiveVisualModelV1 = scene;
    var api = root.KfcTen20FocusDetailPlan;
    if (!api || typeof api.build !== 'function')
      throw new Error('ten20-focus-plan-missing');
    // This private 10.20 diagnostic exposes exactly one Browse base card.
    var plan = api.build(safe, scene, { browseFirstOnly: true });
    root.__kfcTen20FocusPlanV1 = plan;
    scene = plan.model;
  }
  root.__kfcTen20VisualModelV1 = scene;
  delete root.__kfcStoreVisualJsonV1;
})(typeof globalThis !== 'undefined' ? globalThis : this);
