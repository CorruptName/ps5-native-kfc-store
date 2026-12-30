/* Reuse the already embedded, redacted stock Store geometry for a cold BGS
 * profile. Only structure is copied: all source IDs, media, product links,
 * text, criteria and telemetry are replaced before it reaches the BGS cache.
 * The published KFC layout and observed first-view ID remain runtime inputs.
 */
(function (root) {
  'use strict';
  if (!root || root.KfcColdStockShapeTemplate) return;
  var uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var slug = /^[A-Za-z0-9][A-Za-z0-9_+.-]{0,39}$/;
  function own(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }
  function copyKeys(source, keys) {
    var result = {};
    for (var i = 0; i < keys.length; ++i) {
      var key = keys[i];
      if (own(source, key)) result[key] = source[key];
    }
    return result;
  }
  function instantiate(layout, initialViewId) {
    var stock = root.KfcTen20StockGeometry;
    if (!stock || !layout || layout.version !== 1 ||
        !Array.isArray(stock.views) || !Array.isArray(stock.navTree &&
          stock.navTree.items) || !Array.isArray(layout.tabs) ||
        !Array.isArray(layout.sections) || !stock.views.length ||
        stock.views.length > 100 || stock.views.length !== layout.sections.length ||
        stock.navTree.items.length !== layout.tabs.length ||
        (initialViewId !== undefined && !uuid.test(initialViewId || '')))
      return null;
    var identifiers = Object.create(null), nextId = 0;
    function synthetic(sourceId) {
      if (typeof sourceId !== 'string' || !sourceId ||
          sourceId.length > 120) throw new TypeError('invalid geometry ID');
      if (!own(identifiers, sourceId)) {
        ++nextId;
        if (nextId > 20000) throw new TypeError('geometry ID limit');
        identifiers[sourceId] =
          'a51c0000-0000-4000-8000-' +
          ('000000000000' + nextId.toString(16)).slice(-12);
      }
      return identifiers[sourceId];
    }
    function geometry(source) {
      return copyKeys(source || {}, ['width', 'height', 'offsetX', 'offsetY',
        'offsetZ', 'fixedExperience', 'fixedVC', 'behavior']);
    }
    function extended(source) {
      var result = {};
      if (!source) return result;
      if (own(source, 'pixelDensity'))
        result.pixelDensity = source.pixelDensity;
      if (Array.isArray(source.requiredZones))
        result.requiredZones = source.requiredZones.map(synthetic);
      if (source.groups && typeof source.groups === 'object') {
        result.groups = {};
        var keys = Object.keys(source.groups);
        for (var i = 0; i < keys.length; ++i) {
          if (!/^group[0-9]{1,2}$/.test(keys[i]) ||
              !Array.isArray(source.groups[keys[i]]))
            throw new TypeError('invalid geometry group');
          result.groups[keys[i]] = source.groups[keys[i]].map(synthetic);
        }
      }
      return result;
    }
    function safeView(source) {
      if (!source || !Array.isArray(source.children) ||
          source.children.length > 128 || typeof source.type !== 'string')
        throw new TypeError('invalid stock view');
      var id = synthetic(source.id);
      var blueprint = synthetic(source.blueprintId || source.id + '/blueprint');
      var attrs = geometry(source.attributes);
      attrs.reportingName = 'KFC Store';
      return {
        id: id, type: source.type,
        entityType: source.entityType === 'VIEW_COLLECTION' ?
          'VIEW_COLLECTION' : 'VIEW',
        blueprintId: blueprint,
        attributes: attrs,
        extendedAttributes: extended(source.extendedAttributes),
        children: source.children.map(safeChild),
        hasExperiment: false,
        telemetryData: {emsExperienceId: experienceId,
          emsViewId: id, emsBlueprintId: blueprint},
        criteriaGroups: {text: ''}
      };
    }
    function safeChild(source) {
      if (source && !source.componentType && Array.isArray(source.children))
        return safeView(source);
      var kind = source && source.componentType;
      if (kind !== 'IMAGE' && kind !== 'VIDEO' &&
          kind !== 'SIMPLE-TEXT' && kind !== 'STRAND' &&
          kind !== 'GRID')
        throw new TypeError('unsupported geometry component');
      var original = source.attributes || {};
      var attrs;
      if (kind === 'IMAGE' || kind === 'VIDEO') {
        attrs = copyKeys(original, ['isFocusable', 'defaultFocus',
          'useProductTile', 'isProductTile', 'previewLink']);
        if (attrs.previewLink &&
            !/^GROUP:group[0-9]{1,2}$/.test(attrs.previewLink))
          throw new TypeError('unexpected geometry preview link');
        attrs.altText = 'KFC Store';
        attrs.isProductTile = false;
        attrs.useProductTile = false;
      } else if (kind === 'SIMPLE-TEXT') {
        attrs = copyKeys(original, ['isFocusable', 'isButton', 'defaultFocus',
          'fontSize', 'color', 'isBold', 'isItalic', 'isStrikethrough',
          'isUnderline']);
        attrs.text = 'KFC Store';
      } else if (kind === 'STRAND') {
        attrs = copyKeys(original, ['strandType', 'aspectRatio', 'previewType',
          'strandTileType', 'titleFontColor', 'titleFontSize', 'maxResults']);
        attrs.title = 'KFC games';
      } else {
        attrs = copyKeys(original, ['previewType', 'isExpandable']);
        attrs.facetList = [];
        attrs.sortOrderList = [];
        attrs.shouldDisplayFacets = false;
        attrs.shouldDisplaySorts = false;
      }
      attrs.reportingName = 'KFC Store';
      attrs.sendAnalyticsImpression = false;
      var id = synthetic(source.id), zone = synthetic(source.zoneId);
      var result = {
        id: id, name: 'KFC Store', zoneId: zone,
        componentType: kind, attributes: attrs,
        telemetryData: {emsComponentId: id, emsZoneId: zone},
        criteriaGroups: {text: ''}
      };
      var bounds = geometry(source);
      for (var key in bounds) if (own(bounds, key)) result[key] = bounds[key];
      return result;
    }
    var experienceId, templateTabs = Object.create(null);
    var templateSections = Object.create(null);
    var configuredTabs = Object.create(null), configuredSections = Object.create(null);
    var visible = Object.create(null), firstKey = null, i, j, key;
    try {
      experienceId = synthetic(stock.id);
      for (i = 0; i < stock.navTree.items.length; ++i) {
        var stockTab = stock.navTree.items[i];
        if (!stockTab || !slug.test(stockTab.slug || '') ||
            own(templateTabs, stockTab.slug) || !Array.isArray(stockTab.items))
          return null;
        templateTabs[stockTab.slug] = stockTab;
        for (j = 0; j < stockTab.items.length; ++j) {
          var stockSection = stockTab.items[j];
          key = stockTab.slug + '/' + (stockSection && stockSection.slug);
          if (!stockSection || !slug.test(stockSection.slug || '') ||
              own(templateSections, key) ||
              !Array.isArray(stockSection.links) ||
              stockSection.links.length !== 1 ||
              !/^EMS_VIEW:[0-9a-f-]{36}$/i.test(
                stockSection.links[0].link || '')) return null;
          templateSections[key] = stockSection;
        }
      }
      if (Object.keys(templateSections).length !== stock.views.length)
        return null;
      for (i = 0; i < layout.tabs.length; ++i) {
        var tab = layout.tabs[i];
        if (!tab || !own(templateTabs, tab.id) ||
            own(configuredTabs, tab.id) ||
            typeof tab.label !== 'string') return null;
        configuredTabs[tab.id] = tab;
        visible[tab.id] = tab.visible === true;
      }
      if (Object.keys(configuredTabs).length !== stock.navTree.items.length)
        return null;
      for (i = 0; i < layout.sections.length; ++i) {
        var section = layout.sections[i];
        key = section && section.key;
        if (!own(templateSections, key) ||
            own(configuredSections, key) ||
            typeof section.title !== 'string') return null;
        configuredSections[key] = section;
        var slash = key.indexOf('/');
        if (!firstKey && visible[key.slice(0, slash)] &&
            section.visible === true) firstKey = key;
      }
      if (!firstKey ||
          Object.keys(configuredSections).length !== stock.views.length)
        return null;
      var originalViewIds = Object.create(null);
      for (i = 0; i < stock.views.length; ++i) {
        var sourceView = stock.views[i];
        if (!sourceView || !uuid.test(sourceView.id || '') ||
            own(originalViewIds, sourceView.id)) return null;
        originalViewIds[sourceView.id] = true;
      }
      var navItems = [], linked = Object.create(null);
      for (i = 0; i < stock.navTree.items.length; ++i) {
        stockTab = stock.navTree.items[i];
        var items = [];
        for (j = 0; j < stockTab.items.length; ++j) {
          stockSection = stockTab.items[j];
          key = stockTab.slug + '/' + stockSection.slug;
          var sourceId = stockSection.links[0].link.slice(9);
          if (!own(originalViewIds, sourceId) ||
              own(linked, sourceId)) return null;
          linked[sourceId] = true;
          items.push({id: synthetic(stockSection.id),
            name: configuredSections[key].title, type: 'REGULAR',
            slug: stockSection.slug,
            links: [{link: 'EMS_VIEW:' + synthetic(sourceId),
              criteriaGroups: {text: ''}}]});
        }
        navItems.push({id: synthetic(stockTab.id),
          name: configuredTabs[stockTab.slug].label,
          type: 'REGULAR', slug: stockTab.slug,
          alias: 'kfc-store-' + stockTab.slug.toLowerCase(),
          items: items});
      }
      if (Object.keys(linked).length !== stock.views.length)
        return null;
      var result = {
        id: experienceId,
        navTree: {id: synthetic(stock.navTree.id),
          name: 'KFC Store', type: 'ROOT', slug: 'kfc-store-root',
          items: navItems},
        views: stock.views.map(safeView),
        psPlus: {subscription: '', propensity: '', status: ''},
        psNow: {subscription: '', status: ''},
        hasExperiment: false,
        telemetryData: {emsExperienceId: experienceId}
      };
      var firstSourceId = templateSections[firstKey].links[0].link.slice(9);
      var firstId = synthetic(firstSourceId);
      var boundId = initialViewId || firstId;
      var viewIndex = -1;
      for (i = 0; i < result.views.length; ++i) {
        if (result.views[i].id === firstId) viewIndex = i;
        else if (result.views[i].id === boundId) return null;
      }
      if (viewIndex < 0) return null;
      var firstView = result.views.splice(viewIndex, 1)[0];
      firstView.id = boundId;
      firstView.telemetryData.emsViewId = boundId;
      for (i = 0; i < result.navTree.items.length; ++i) {
        var navTab = result.navTree.items[i];
        for (j = 0; j < navTab.items.length; ++j) {
          var navSection = navTab.items[j];
          if (navTab.slug + '/' + navSection.slug === firstKey)
            navSection.links[0].link = 'EMS_VIEW:' + boundId;
        }
      }
      result.views.unshift(firstView);
      return result;
    } catch (_) { return null; }
  }
  root.KfcColdStockShapeTemplate = {instantiate: instantiate};
})(typeof globalThis !== 'undefined' ? globalThis : this);
