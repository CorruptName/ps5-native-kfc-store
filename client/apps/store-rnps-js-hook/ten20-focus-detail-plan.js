/* Private 10.20 diagnostic for one Browse card and display-only detail.
 * The live hook exposes focus only after its guarded client.getView adapter
 * owns the active Store client. No Install or account route is added.
 */
(function (root, makeApi) {
  'use strict';
  var api = makeApi();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.KfcTen20FocusDetailPlan = api;
    root.__kfcTen20FocusDetailRequestedV1 = true;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }

  function uuid(kind, index) {
    var n = (kind * 256 + index + 1).toString(16);
    return 'cafe1020-0000-5000-8000-' +
      ('000000000000' + n).slice(-12);
  }

  function component(kind, index, type, x, y, width, height, attributes) {
    var id = uuid(kind, index);
    return {
      id: id + '-001-en-GB', name: 'KFC ' + type,
      zoneId: uuid(kind + 100, index), componentType: type,
      offsetX: x, offsetY: y, offsetZ: 2,
      width: width, height: height,
      attributes: attributes,
      telemetryData: {
        emsComponentId: id + '-001-en-GB',
        emsZoneId: uuid(kind + 100, index)
      },
      criteriaGroups: { text: '' }
    };
  }

  function art(product) {
    var images = product && product.media && product.media.images;
    if (!Array.isArray(images)) return '';
    var wanted = null;
    for (var i = 0; i < images.length; ++i) {
      if (images[i] && images[i].type === 'GAMEHUB_COVER_ART') {
        wanted = images[i];
        break;
      }
    }
    if (!wanted) wanted = images[0];
    var url = wanted && wanted.url;
    return typeof url === 'string' && url.length < 512 &&
      /^https?:\/\/[A-Za-z0-9.:-]+\/[^\s@?#]*$/.test(url) ? url : '';
  }

  function detailView(product, index) {
    var id = uuid(70, index);
    var cover = art(product);
    if (!cover) return null;
    var children = [
      component(71, index, 'IMAGE', 172, 116, 350, 350, {
        imageUrl: cover, altText: product.name, isFocusable: false,
        reportingName: 'KFC detail cover', sendAnalyticsImpression: false
      }),
      component(72, index, 'SIMPLE-TEXT', 560, 116, 1120, 78, {
        text: product.name, isFocusable: false, isButton: false,
        fontSize: 'SizeLarge', reportingName: 'KFC detail title',
        sendAnalyticsImpression: false
      }),
      component(73, index, 'SIMPLE-TEXT', 560, 226, 1120, 56, {
        text: 'Package details', isFocusable: false, isButton: false,
        fontSize: 'SizeNormal', reportingName: 'KFC detail label',
        sendAnalyticsImpression: false
      })
    ];
    return {
      id: id, type: 'STORE_STANDARD_VIEW', entityType: 'VIEW',
      blueprintId: uuid(74, index),
      attributes: { width: 1920, height: 820, offsetX: 0,
        offsetY: 0, offsetZ: 0, reportingName: 'KFC package details',
        fixedExperience: false, fixedVC: false },
      extendedAttributes: { pixelDensity: 2 },
      children: children, hasExperiment: false,
      telemetryData: { emsViewId: id }, criteriaGroups: { text: '' }
    };
  }

  function build(storeSafe, visualModel, options) {
    if (!object(storeSafe) || !Array.isArray(storeSafe.categoryPages) ||
        !object(visualModel) || !Array.isArray(visualModel.menuItems) ||
        visualModel.menuItems.length !== 2)
      throw new TypeError('bounded Store visual inputs required');
    var model = JSON.parse(JSON.stringify(visualModel));
    var byId = Object.create(null);
    var byName = Object.create(null);
    for (var p = 0; p < storeSafe.categoryPages.length; ++p) {
      var page = storeSafe.categoryPages[p];
      if (!page || !Array.isArray(page.products)) continue;
      for (var i = 0; i < page.products.length; ++i) {
        var product = page.products[i];
        if (!object(product) || typeof product.id !== 'string' ||
            !/^[A-Z0-9_-]{12,80}$/.test(product.id) ||
            typeof product.name !== 'string' ||
            product.name.length < 1 || product.name.length > 100 ||
            byId[product.id]) continue;
        byId[product.id] = true;
        if (!byName[product.name]) byName[product.name] = [];
        byName[product.name].push(product);
      }
    }

    var detailViews = [];
    var cardTargets = [];
    var usedProducts = Object.create(null);
    var browseFirstOnly = options && options.browseFirstOnly === true;
    for (var tab = 0; tab < model.menuItems.length; ++tab) {
      var landing = model.menuItems[tab] && model.menuItems[tab].landingView;
      if (!landing || !Array.isArray(landing.children) ||
          landing.children.length > 32)
        throw new TypeError('invalid landing view');
      for (var c = 0; c < landing.children.length; ++c) {
        if (browseFirstOnly && (tab !== 1 || cardTargets.length)) continue;
        var card = landing.children[c];
        var attrs = card && card.attributes;
        if (!card || card.componentType !== 'IMAGE' || !object(attrs) ||
            typeof attrs.altText !== 'string') continue;
        var matches = byName[attrs.altText];
        if (!matches || matches.length !== 1 ||
            matches[0].packageKind !== 'base') continue;
        var item = matches[0];
        if (!usedProducts[item.id]) {
          var detail = detailView(item, detailViews.length);
          if (!detail || detailViews.length >= 5) continue;
          detailViews.push({ productId: item.id, view: detail });
          usedProducts[item.id] = detail.id;
        }
        var link = 'EMS_VIEW:' + usedProducts[item.id];
        attrs.isFocusable = true;
        attrs.link = link;
        card.telemetryData.interactLink = link;
        cardTargets.push({ componentId: card.id, productId: item.id,
          viewId: usedProducts[item.id] });
      }
    }
    if (!cardTargets.length || cardTargets.length > 5)
      throw new TypeError('no bounded base-game cards');
    return { model: model, detailViews: detailViews,
      cardTargets: cardTargets };
  }

  return { build: build };
});
