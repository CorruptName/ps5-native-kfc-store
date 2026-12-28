/* A complete Store-safe catalog projected into 10.20's native EMS model.
 * The raw result is consumed by the Store's own Profile/Experience factories.
 * Navigation and install actions are added by separate, checked layers.
 */
(function (root) {
  'use strict';
  if (!root || root.KfcTen20NativeFullModel) return;
  var PRODUCT = /^KF0000-KFCB00000_00-[A-F0-9]{16}$/;
  var ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var ART = /^https?:\/\/[^\/?#@\s]+\/[^#@\s]*$/i;
  var SLUG = /^[a-z][a-z0-9-]{0,39}$/;
  var KINDS = ['base', 'update', 'dlc'];
  var TYPES = ['hero', 'banner', 'shelf', 'grid'];
  var POOLS = ['auto', 'all', 'base', 'ps5', 'ps4', 'update', 'dlc', 'extras'];
  var WIDTHS = { full: 6, half: 3, third: 2 };
  var HEIGHTS = { compact: 640, standard: 820, tall: 1080 };
  // Older backends publish the stock-slot layout (v1). The 10.20 native
  // client still needs a complete local experience when that is the active
  // layout. These automatic pools mirror the stock-slot preview recipes;
  // explicit curation in the published layout always takes precedence.
  var V1_AUTO = {
    'LATEST/LATESTTOP10': { pool: 'base' },
    'LATEST/LATESTBYP': { pool: 'ps5' },
    'LATEST/LATESTUPSELLRECS': { pool: 'base', offset: 7 },
    'LATEST/LATESTNAVNEW': { pool: 'base' },
    'LATEST/PRE-ORDERS': { pool: 'ps5', offset: 11 },
    'LATEST/LATESTNAVEXPAND': { pool: 'dlc' },
    'LATEST/LATESTNAVTRENDING': { pool: 'ps4' },
    'CLLCTNS/CLLCTNSNAVSOON': { pool: 'ps5', offset: 9 },
    'CLLCTNS/GAME_DEMO': { pool: 'extras' },
    'DEALS/DEALSNAVPLUS': { pool: 'update' },
    'DEALS/ALL_DEALS': { pool: 'all' },
    'SUBSCRIPTIONS/UBISOFT+': { pool: 'ps5', offset: 3 },
    'SUBSCRIPTIONS/GTA+': { pool: 'ps4' },
    'SUBSCRIPTIONS/SUBSGAMECAT': { pool: 'ps5' },
    'SUBSCRIPTIONS/SUBSMONTHLY': { pool: 'dlc' },
    'BROWSE/BROWSE': { pool: 'all' }
  };
  var NEUTRAL = 'never_none_false_false_false';
  var ACCOUNT_VIEWS = {
    'cafe1024-0000-5000-8000-000000000001': true,
    'cafe1024-0000-5000-8000-000000000002': true,
    'cafe1024-0000-5000-8000-000000000003': true
  };
  var ACCOUNT_BUTTONS = {
    4: 2, 5: 3, 6: 1,
    12: 2, 13: 2, 14: 2, 15: 1,
    22: 3, 23: 3, 24: 3, 25: 3, 26: 1
  };

  function accountButton(viewId, child, attrs) {
    if (!ACCOUNT_VIEWS[viewId] || !child || !attrs ||
        child.componentType !== 'SIMPLE-TEXT' ||
        attrs.isFocusable !== true || attrs.isButton !== true ||
        typeof attrs.link !== 'string') return false;
    var key = child.id, base = 'cafe1024-1000-5000-8000-';
    if (typeof key !== 'string' || key.slice(0, base.length) !== base ||
        key.slice(-10) !== '-001-en-GB') return false;
    var number = parseInt(key.slice(base.length, base.length + 12), 16);
    if (!Object.prototype.hasOwnProperty.call(ACCOUNT_BUTTONS, number) ||
        (number < 10 && viewId !==
          'cafe1024-0000-5000-8000-000000000001') ||
        (number >= 10 && number < 20 && viewId !==
          'cafe1024-0000-5000-8000-000000000002') ||
        (number >= 20 && viewId !==
          'cafe1024-0000-5000-8000-000000000003') ||
        key !== base + ('000000000000' + number.toString(16)).slice(-12) +
          '-001-en-GB') return false;
    var target = 'cafe1024-0000-5000-8000-00000000000' +
      ACCOUNT_BUTTONS[number];
    return attrs.link === 'EMS_VIEW:' + target &&
      child.telemetryData &&
      child.telemetryData.interactLink === attrs.link;
  }

  function object(value) {
    return value !== null && typeof value === 'object' &&
      !Array.isArray(value);
  }
  function integer(value, low, high) {
    return typeof value === 'number' && isFinite(value) &&
      value === Math.floor(value) && value >= low && value <= high;
  }
  function bounded(value, max, empty) {
    return typeof value === 'string' && value.length <= max &&
      (empty || value.length > 0) && value === value.trim() &&
      !/[\u0000-\u001f\u007f-\u009f]/.test(value);
  }
  function own(value, key) {
    return Object.prototype.hasOwnProperty.call(value, key);
  }
  function uuid(kind, number) {
    if (!integer(kind, 0, 4095) || !integer(number, 0, 1048575))
      throw new RangeError('native model identifier range');
    var suffix = (kind * 1048576 + number).toString(16);
    return 'cafe1023-0000-5000-8000-' +
      ('000000000000' + suffix).slice(-12);
  }
  function productsFrom(storeSafe) {
    if (!object(storeSafe) || !object(storeSafe.categoryResponse) ||
        !Array.isArray(storeSafe.categoryPages) ||
        storeSafe.categoryPages.length < 1 ||
        storeSafe.categoryPages.length > 50)
      throw new TypeError('complete Store-safe pages required');
    var first = storeSafe.categoryResponse;
    var total = first.totalNumProducts;
    if (!integer(total, 1, 1000) || typeof first.categoryId !== 'string')
      throw new TypeError('invalid Store-safe total');
    var products = new Array(total), seen = Object.create(null), count = 0;
    for (var p = 0; p < storeSafe.categoryPages.length; ++p) {
      var page = storeSafe.categoryPages[p];
      if (!object(page) || page.categoryId !== first.categoryId ||
          page.totalNumProducts !== total ||
          !integer(page.offset, 0, total - 1) ||
          !Array.isArray(page.products) ||
          page.products.length > 200 ||
          page.offset + page.products.length > total)
        throw new TypeError('invalid Store-safe page');
      for (var i = 0; i < page.products.length; ++i) {
        var product = page.products[i], at = page.offset + i;
        if (!object(product) || !PRODUCT.test(product.id) ||
            own(seen, product.id) || products[at] ||
            !bounded(product.name, 200, false) ||
            KINDS.indexOf(product.packageKind) < 0 ||
            !object(product.media) ||
            !Array.isArray(product.media.images) ||
            !product.media.images.length || product.media.images.length > 8)
          throw new TypeError('invalid Store-safe product');
        for (var a = 0; a < product.media.images.length; ++a) {
          var image = product.media.images[a];
          if (!object(image) || !bounded(image.url, 2000, false) ||
              !ART.test(image.url))
            throw new TypeError('invalid Store-safe artwork');
        }
        seen[product.id] = true;
        products[at] = product;
        ++count;
      }
    }
    if (count !== total) throw new TypeError('incomplete Store-safe pages');
    return products;
  }
  function validateLayout(layout, products) {
    if (!object(layout) || layout.version !== 2 ||
        !Array.isArray(layout.tabs) || layout.tabs.length < 1 ||
        layout.tabs.length > 12 ||
        JSON.stringify(layout).length > 65536)
      throw new TypeError('published Store v2 layout required');
    var known = Object.create(null), tabs = Object.create(null), visible = 0;
    for (var p = 0; p < products.length; ++p) known[products[p].id] = true;
    for (var t = 0; t < layout.tabs.length; ++t) {
      var tab = layout.tabs[t];
      if (!object(tab) || !SLUG.test(tab.id) || own(tabs, tab.id) ||
          !bounded(tab.label, 40, false) ||
          typeof tab.visible !== 'boolean' ||
          !Array.isArray(tab.sections) || tab.sections.length < 1 ||
          tab.sections.length > 20)
        throw new TypeError('invalid Store tab');
      tabs[tab.id] = true;
      var sections = Object.create(null), tabVisible = 0;
      for (var s = 0; s < tab.sections.length; ++s) {
        var section = tab.sections[s];
        if (!object(section) || !SLUG.test(section.id) ||
            own(sections, section.id) || TYPES.indexOf(section.type) < 0 ||
            !bounded(section.title, 80, false) ||
            !bounded(section.headline, 80, true) ||
            !bounded(section.summary, 280, true) ||
            typeof section.visible !== 'boolean' ||
            !object(section.layout) ||
            !own(WIDTHS, section.layout.width) ||
            !own(HEIGHTS, section.layout.height) ||
            !integer(section.layout.columns, 2, 6) ||
            POOLS.indexOf(section.pool) < 0 ||
            !Array.isArray(section.pinnedProductIds) ||
            section.pinnedProductIds.length > 12 ||
            !Array.isArray(section.excludedProductIds) ||
            section.excludedProductIds.length > 50 ||
            typeof section.includeNew !== 'boolean' ||
            !(section.limit === null || integer(section.limit, 1, 100)) ||
            typeof section.featuredProductId !== 'string' ||
            (section.featuredProductId && !own(known,
              section.featuredProductId)))
          throw new TypeError('invalid Store section');
        sections[section.id] = true;
        var pinned = Object.create(null), excluded = Object.create(null);
        for (var n = 0; n < section.pinnedProductIds.length; ++n) {
          var pin = section.pinnedProductIds[n];
          if (!own(known, pin) || own(pinned, pin))
            throw new TypeError('invalid pinned package');
          pinned[pin] = true;
        }
        for (n = 0; n < section.excludedProductIds.length; ++n) {
          var omit = section.excludedProductIds[n];
          if (!own(known, omit) || own(excluded, omit) || own(pinned, omit) ||
              omit === section.featuredProductId)
            throw new TypeError('invalid excluded package');
          excluded[omit] = true;
        }
        if (tab.visible && section.visible) ++tabVisible;
      }
      if (tab.visible) {
        if (!tabVisible) throw new TypeError('visible tab lacks sections');
        ++visible;
      }
    }
    if (!visible) throw new TypeError('no visible Store tabs');
    return layout;
  }
  function stockSlotLayout(layout, products) {
    if (!object(layout) || layout.version !== 1 ||
        !Array.isArray(layout.tabs) || layout.tabs.length < 1 ||
        layout.tabs.length > 12 ||
        !Array.isArray(layout.sections) || layout.sections.length < 1 ||
        layout.sections.length > 50 ||
        JSON.stringify(layout).length > 65536)
      throw new TypeError('published stock-slot layout required');
    var known = Object.create(null), tabs = Object.create(null),
      keys = Object.create(null), visible = 0;
    for (var p = 0; p < products.length; ++p) known[products[p].id] = true;
    var result = { version: 2, tabs: [] };
    for (var t = 0; t < layout.tabs.length; ++t) {
      var tab = layout.tabs[t];
      if (!object(tab) || typeof tab.id !== 'string' ||
          !/^[A-Z][A-Z0-9]{1,29}$/.test(tab.id) || own(tabs, tab.id) ||
          !bounded(tab.label, 40, false) ||
          typeof tab.visible !== 'boolean')
        throw new TypeError('invalid stock-slot tab');
      tabs[tab.id] = true;
      if (tab.visible) ++visible;
      result.tabs.push({ id: tab.id.toLowerCase(), label: tab.label,
        visible: tab.visible, sections: [] });
    }
    if (!visible) throw new TypeError('no visible stock-slot tab');
    for (var s = 0; s < layout.sections.length; ++s) {
      var source = layout.sections[s];
      var match = source && typeof source.key === 'string' &&
        /^([A-Z][A-Z0-9]{1,29})\/([A-Z0-9+_-]{1,30})$/.exec(source.key);
      if (!object(source) || !match || !own(tabs, match[1]) ||
          own(keys, source.key) || !bounded(source.title, 80, false) ||
          !bounded(source.headline, 80, true) ||
          !bounded(source.summary, 280, true) ||
          typeof source.visible !== 'boolean' ||
          ['auto', 'campaign', 'hero', 'cover'].indexOf(
            source.artworkMode) < 0 ||
          POOLS.indexOf(source.pool) < 0 ||
          typeof source.includeNew !== 'boolean' ||
          !Array.isArray(source.pinnedProductIds) ||
          source.pinnedProductIds.length > 12 ||
          !Array.isArray(source.excludedProductIds) ||
          source.excludedProductIds.length > 50 ||
          !(source.limit === null || integer(source.limit, 1, 100)) ||
          typeof source.featuredProductId !== 'string' ||
          (source.featuredProductId &&
            !own(known, source.featuredProductId)))
        throw new TypeError('invalid stock-slot section');
      keys[source.key] = true;
      var pinned = Object.create(null), excluded = Object.create(null);
      for (var n = 0; n < source.pinnedProductIds.length; ++n) {
        var pin = source.pinnedProductIds[n];
        if (!own(known, pin) || own(pinned, pin))
          throw new TypeError('invalid stock-slot pinned product');
        pinned[pin] = true;
      }
      for (n = 0; n < source.excludedProductIds.length; ++n) {
        var omit = source.excludedProductIds[n];
        if (!own(known, omit) || own(excluded, omit) || own(pinned, omit) ||
            omit === source.featuredProductId)
          throw new TypeError('invalid stock-slot excluded product');
        excluded[omit] = true;
      }
      var target = null;
      for (t = 0; t < layout.tabs.length; ++t)
        if (layout.tabs[t].id === match[1]) target = result.tabs[t];
      if (!target || target.sections.length >= 20)
        throw new TypeError('too many stock-slot sections');
      var type = source.key === 'LATEST/LATESTBILLBOARDAD' ? 'hero' :
        source.key === 'BROWSE/BROWSE' ||
        source.key === 'DEALS/ALL_DEALS' ? 'grid' : 'shelf';
      var recipe = V1_AUTO[source.key] || { pool: 'base' };
      var pool = source.pool === 'auto' ? recipe.pool : source.pool;
      target.sections.push({ id: 'slot-' + (s + 1), type: type,
        title: source.title, headline: source.headline,
        summary: source.summary, visible: source.visible,
        layout: { width: 'full', height: type === 'grid' ? 'tall' :
          'standard', columns: 5 },
        pool: pool, artworkMode: source.artworkMode,
        pinnedProductIds: source.pinnedProductIds,
        excludedProductIds: source.excludedProductIds,
        includeNew: source.includeNew,
        limit: source.limit === null ? null : Math.min(source.limit,
          type === 'grid' ? 100 : type === 'hero' ? 1 : 12),
        autoOffset: source.pool === 'auto' ? recipe.offset || 0 : 0,
        featuredProductId: source.featuredProductId });
    }
    return validateLayout(result, products);
  }
  function publishedLayout(storeSafe, products) {
    if (object(storeSafe.nativeStoreLayoutV2))
      return validateLayout(storeSafe.nativeStoreLayoutV2, products);
    return stockSlotLayout(storeSafe.nativeStoreLayout, products);
  }
  function matchesPool(product, pool) {
    if (pool === 'all') return true;
    if (pool === 'base') return product.packageKind === 'base';
    if (pool === 'update' || pool === 'dlc')
      return product.packageKind === pool;
    if (pool === 'extras') return product.packageKind !== 'base';
    return product.packageKind === 'base' &&
      Array.isArray(product.targetPlatforms) &&
      product.targetPlatforms.indexOf(pool.toUpperCase()) >= 0;
  }
  function select(section, products) {
    var byId = Object.create(null), excluded = Object.create(null);
    for (var p = 0; p < products.length; ++p)
      byId[products[p].id] = products[p];
    for (p = 0; p < section.excludedProductIds.length; ++p)
      excluded[section.excludedProductIds[p]] = true;
    var selected = [], included = Object.create(null);
    for (p = 0; p < section.pinnedProductIds.length; ++p) {
      var pin = byId[section.pinnedProductIds[p]];
      selected.push(pin);
      included[pin.id] = true;
    }
    var pool = section.pool === 'auto' ?
      (section.type === 'grid' ? 'all' : 'base') : section.pool;
    if (section.includeNew) {
      var automatic = [];
      for (p = 0; p < products.length; ++p) {
        var item = products[p];
        if (!own(excluded, item.id) && !own(included, item.id) &&
            matchesPool(item, pool)) automatic.push(item);
      }
      if (automatic.length && section.autoOffset) {
        var offset = section.autoOffset % automatic.length;
        automatic = automatic.slice(offset).concat(automatic.slice(0, offset));
      }
      selected = selected.concat(automatic);
    }
    if (section.limit !== null) selected = selected.slice(0, section.limit);
    else if (section.type === 'shelf') selected = selected.slice(0, 12);
    var featured = byId[section.featuredProductId] || selected[0];
    if (section.type === 'hero' || section.type === 'banner')
      selected = featured ? [featured] : [];
    return { products: selected, featured: featured };
  }
  function artwork(product, mode, hero) {
    var images = product.media.images;
    var types = mode === 'cover' ? ['GAMEHUB_COVER_ART', 'PROMO_BROWSE',
      'HERO_BANNER'] : mode === 'hero' ? ['HERO_BANNER', 'PROMO_PANEL',
      'GAMEHUB_COVER_ART'] : mode === 'campaign' ? ['PROMO_PANEL',
      'HERO_BANNER', 'GAMEHUB_COVER_ART'] : hero ? ['PROMO_PANEL',
      'HERO_BANNER', 'GAMEHUB_COVER_ART'] : ['PROMO_BROWSE',
      'GAMEHUB_COVER_ART', 'PROMO_THUMBNAIL', 'HERO_BANNER'];
    for (var t = 0; t < types.length; ++t)
      for (var i = 0; i < images.length; ++i)
        if (images[i].type === types[t]) return images[i].url;
    if (object(product.campaignArtwork) &&
        object(product.campaignArtwork.bySize)) {
      var key = hero ? '1576x600' : '370x209';
      var url = product.campaignArtwork.bySize[key];
      if (bounded(url, 2000, false) && ART.test(url)) return url;
    }
    return images[0].url;
  }
  function component(state, type, role, x, y, width, height, attributes) {
    var id = uuid(20, ++state.component), zone = uuid(21, state.component);
    var key = id + '-001-en-GB';
    return { id: key, name: 'KFC ' + role, zoneId: zone,
      componentType: type, offsetX: x, offsetY: y,
      offsetZ: type === 'IMAGE' ? 1 : 2, width: width, height: height,
      attributes: attributes,
      telemetryData: { emsComponentId: key, emsZoneId: zone },
      criteriaGroups: { text: '' } };
  }
  function label(state, role, value, x, y, width, height, size) {
    return component(state, 'SIMPLE-TEXT', role, x, y, width, height,
      { text: String(value).slice(0, 200), isFocusable: false,
        isButton: false, fontSize: size,
        reportingName: 'KFC ' + role,
        sendAnalyticsImpression: false });
  }
  function image(state, role, product, mode, hero,
      x, y, width, height, bindings, viewId) {
    var child = component(state, 'IMAGE', role, x, y, width, height,
      { imageUrl: artwork(product, mode, hero),
        altText: product.name.slice(0, 200), isFocusable: false,
        reportingName: 'KFC ' + role,
        sendAnalyticsImpression: false });
    bindings.push({ viewId: viewId, componentId: child.id,
      productId: product.id });
    return child;
  }
  function renderSection(state, entry, viewId, x, width, bindings) {
    var section = entry.section, products = entry.products;
    var height = HEIGHTS[section.layout.height], children = [];
    var title = section.title + (entry.page > 0 ?
      ' (' + (entry.page + 1) + ')' : '');
    children.push(label(state, 'section title', title, x, 46,
      width, 64, 'SizeLarge'));
    if (section.type === 'hero' || section.type === 'banner') {
      var featured = entry.featured;
      var artX = x + Math.floor(width * 0.48), artWidth = width - (artX - x);
      children.push(image(state, 'campaign art', featured,
        section.artworkMode, true, artX, 122, artWidth,
        height - 204, bindings, viewId));
      children.push(label(state, 'campaign headline',
        section.headline || featured.name, x, 154,
        artX - x - 18, 100, width < 700 ? 'SizeNormal' : 'SizeLarge'));
      children.push(label(state, 'campaign summary',
        section.summary || featured.description || featured.name,
        x, 278, artX - x - 18, 144, 'SizeXSmall'));
    } else {
      if (section.summary)
        children.push(label(state, 'section summary', section.summary,
          x, 119, width, 40, 'SizeXSmall'));
      var columns = section.layout.columns, gap = 16;
      var cardWidth = Math.floor((width - gap * (columns - 1)) / columns);
      var artHeight = Math.min(190, Math.floor(cardWidth * 0.7));
      var pitch = artHeight + 70;
      for (var i = 0; i < products.length; ++i) {
        var cardX = x + (i % columns) * (cardWidth + gap);
        var cardY = 184 + Math.floor(i / columns) * pitch;
        children.push(image(state, 'card ' + i, products[i],
          section.artworkMode, false, cardX, cardY,
          cardWidth, artHeight, bindings, viewId));
        children.push(label(state, 'card caption ' + i,
          products[i].name, cardX, cardY + artHeight + 8,
          cardWidth, 42, 'SizeXSmall'));
      }
    }
    return children;
  }
  function entriesFor(tab, products) {
    var entries = [];
    for (var s = 0; s < tab.sections.length; ++s) {
      var section = tab.sections[s];
      if (!section.visible) continue;
      var selected = select(section, products);
      if (!selected.products.length) continue;
      var columns = section.layout.columns;
      var rows = section.type === 'grid' ?
        ({ compact: 1, standard: 2, tall: 3 })[section.layout.height] : 1;
      var capacity = section.type === 'hero' || section.type === 'banner' ?
        1 : columns * rows;
      for (var index = 0; index < selected.products.length;
          index += capacity) {
        entries.push({ section: section,
          products: selected.products.slice(index, index + capacity),
          featured: selected.featured, page: Math.floor(index / capacity) });
      }
    }
    return entries;
  }
  function packedRows(entries) {
    var rows = [], row = [], used = 0;
    for (var i = 0; i < entries.length; ++i) {
      var width = WIDTHS[entries[i].section.layout.width];
      if (used + width > 6) {
        rows.push(row); row = []; used = 0;
      }
      row.push({ entry: entries[i], start: used, span: width });
      used += width;
      if (used === 6) { rows.push(row); row = []; used = 0; }
    }
    if (row.length) rows.push(row);
    return rows;
  }
  function profileFrom(localAccount) {
    if (!localAccount) return {
      value: { age: 18, locale: 'en-US', language: 'en-US',
        country: 'US', psPlus: NEUTRAL, psNow: NEUTRAL,
        recsSettings: 'enabled' },
      source: 'fixed diagnostic profile; not account identity' };
    if (!object(localAccount) ||
        !integer(localAccount.age, 1, 120) ||
        !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(
          localAccount.locale) ||
        !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(
          localAccount.language) ||
        !/^[A-Z]{2}$/.test(localAccount.country))
      throw new TypeError('validated local account profile required');
    return { value: { age: localAccount.age,
      locale: localAccount.locale, language: localAccount.language,
      country: localAccount.country, psPlus: NEUTRAL,
      psNow: NEUTRAL, recsSettings: 'enabled' },
      source: 'local request age and locale; not account identity' };
  }
  function build(storeSafe, localAccount) {
    var products = productsFrom(storeSafe);
    var layout = publishedLayout(storeSafe, products);
    var profile = profileFrom(localAccount);
    var state = { component: 0, view: 0, nav: 0 };
    var views = [], tabs = [], bindings = [], coverage = Object.create(null);
    for (var t = 0; t < layout.tabs.length; ++t) {
      var tab = layout.tabs[t];
      if (!tab.visible) continue;
      var entries = entriesFor(tab, products), rows = packedRows(entries);
      if (!rows.length) throw new TypeError('visible tab has no matching products');
      var sections = [];
      for (var r = 0; r < rows.length; ++r) {
        var row = rows[r], viewId = uuid(3, ++state.view), children = [];
        var height = 0, names = [];
        for (var q = 0; q < row.length; ++q) {
          var part = row[q], span = part.span;
          var x = 172 + Math.floor(part.start * 1576 / 6);
          var width = Math.floor(span * 1576 / 6) - (span === 6 ? 0 : 16);
          height = Math.max(height,
            HEIGHTS[part.entry.section.layout.height]);
          names.push(part.entry.section.title);
          var appended = renderSection(state, part.entry,
            viewId, x, width, bindings);
          for (var c = 0; c < appended.length; ++c)
            children.push(appended[c]);
          for (c = 0; c < part.entry.products.length; ++c)
            coverage[part.entry.products[c].id] = true;
        }
        if (children.length > 128)
          throw new TypeError('native view has too many components');
        for (q = 0; q < children.length; ++q) {
          var item = children[q];
          if (item.offsetX < 0 || item.offsetY < 0 ||
              item.offsetX + item.width > 1920 ||
              item.offsetY + item.height > height)
            throw new TypeError('native view geometry invalid');
        }
        views.push({ id: viewId, type: 'STORE_STANDARD_VIEW',
          entityType: 'VIEW', blueprintId: uuid(4, state.view),
          attributes: { width: 1920, height: height,
            offsetX: 0, offsetY: 0, offsetZ: 0,
            reportingName: 'KFC ' + names.join(' / ').slice(0, 100),
            fixedExperience: false, fixedVC: false },
          extendedAttributes: { pixelDensity: 2 }, children: children,
          hasExperiment: false, telemetryData: { emsViewId: viewId },
          criteriaGroups: { text: '' } });
        var sectionId = uuid(2, ++state.nav);
        sections.push({ id: sectionId,
          name: names.join(' / ').slice(0, 100), type: 'REGULAR',
          slug: 'KFC1020_ROW_' + state.nav, items: [],
          links: [{ link: 'EMS_VIEW:' + viewId,
            criteriaGroups: { text: '' } }] });
      }
      tabs.push({ id: uuid(1, t + 1), name: tab.label,
        type: 'REGULAR', slug: 'KFC1020_' + tab.id.toUpperCase(),
        items: sections });
    }
    if (views.length > 500 || bindings.length > 2500)
      throw new TypeError('native catalog exceeds bounded view count');
    var experience = { id: uuid(5, 1), dataSource: 'KFC_LOCAL',
      navTree: { id: uuid(6, 1), name: 'KFC Store',
        slug: 'KFC_STORE', type: 'REGULAR', items: tabs },
      views: views };
    return { profile: profile.value,
      experience: experience, cardBindings: bindings,
      coverage: { products: products.length,
        visibleProducts: Object.keys(coverage).length,
        views: views.length, tabs: tabs.length,
        profileSource: profile.source,
        packageKinds: products.reduce(function (result, product) {
          result[product.packageKind]++;
          return result;
        }, { base: 0, update: 0, dlc: 0 }) } };
  }
  function validSeed(seed) {
    try { return checkedSeed(seed); } catch (_) { return false; }
  }
  function checkedSeed(seed) {
    if (!object(seed) || !object(seed.profile) ||
        !integer(seed.profile.age, 1, 120) ||
        !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(
          seed.profile.locale) ||
        !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(
          seed.profile.language) ||
        !/^[A-Z]{2}$/.test(seed.profile.country) ||
        seed.profile.psPlus !== NEUTRAL || seed.profile.psNow !== NEUTRAL ||
        seed.profile.recsSettings !== 'enabled') return false;
    var raw = seed.experience;
    if (!object(raw) || !ID.test(raw.id) ||
        raw.dataSource !== 'KFC_LOCAL' || !object(raw.navTree) ||
        !Array.isArray(raw.navTree.items) ||
        raw.navTree.items.length < 1 ||
        raw.navTree.items.length > 12 || !Array.isArray(raw.views) ||
        raw.views.length < 1 || raw.views.length > 1500 ||
        JSON.stringify(seed).length > 4194304) return false;
    var viewIds = Object.create(null), componentIds = Object.create(null);
    var links = [], sceneViews = 0;
    for (var v = 0; v < raw.views.length; ++v) {
      var view = raw.views[v];
      if (!object(view) || !ID.test(view.id) || own(viewIds, view.id) ||
          view.type !== 'STORE_STANDARD_VIEW' ||
          view.entityType !== 'VIEW' ||
          !object(view.attributes) ||
          !integer(view.attributes.width, 1, 1920) ||
          !integer(view.attributes.height, 1, 2160) ||
          !Array.isArray(view.children) || view.children.length > 128)
        return false;
      viewIds[view.id] = true;
      if (view.id.indexOf('cafe1023-') === 0) ++sceneViews;
      for (var c = 0; c < view.children.length; ++c) {
        var child = view.children[c], attrs = child && child.attributes;
        if (!object(child) || !object(attrs) ||
            typeof child.id !== 'string' || own(componentIds, child.id) ||
            !integer(child.offsetX, 0, 1920) ||
            !integer(child.offsetY, 0, 2160) ||
            !integer(child.width, 1, 1920) ||
            !integer(child.height, 1, 2160) ||
            child.offsetX + child.width > 1920 ||
            child.offsetY + child.height > view.attributes.height ||
            ['IMAGE', 'SIMPLE-TEXT'].indexOf(child.componentType) < 0 ||
            own(attrs, 'action') || own(child, 'action') ||
            own(attrs, 'route') || own(child, 'route') ||
            attrs.sendAnalyticsImpression === true)
          return false;
        componentIds[child.id] = true;
        if (child.componentType === 'IMAGE' &&
            (!bounded(attrs.imageUrl, 2000, false) ||
             !ART.test(attrs.imageUrl))) return false;
        if (child.componentType === 'SIMPLE-TEXT' &&
            !bounded(attrs.text, 200, false)) return false;
        if (attrs.isFocusable === true &&
            ((child.componentType !== 'IMAGE' &&
              !accountButton(view.id, child, attrs)) ||
             typeof attrs.link !== 'string')) return false;
        if (attrs.isButton === true &&
            !accountButton(view.id, child, attrs)) return false;
        if (attrs.link !== undefined) {
          if (typeof attrs.link !== 'string' ||
              attrs.link.slice(0, 9) !== 'EMS_VIEW:' ||
              !ID.test(attrs.link.slice(9)) ||
              !object(child.telemetryData) ||
              child.telemetryData.interactLink !== attrs.link)
            return false;
          links.push(attrs.link.slice(9));
        }
      }
    }
    if (!sceneViews) return false;
    for (var t = 0; t < raw.navTree.items.length; ++t) {
      var tab = raw.navTree.items[t];
      if (!object(tab) || !bounded(tab.name, 40, false) ||
          !Array.isArray(tab.items) || !tab.items.length ||
          tab.items.length > 500) return false;
      for (var n = 0; n < tab.items.length; ++n) {
        var section = tab.items[n];
        if (!object(section) || !Array.isArray(section.links) ||
            section.links.length !== 1 ||
            !object(section.links[0]) ||
            !object(section.links[0].criteriaGroups) ||
            section.links[0].criteriaGroups.text !== '' ||
            typeof section.links[0].link !== 'string' ||
            section.links[0].link.slice(0, 9) !== 'EMS_VIEW:' ||
            !ID.test(section.links[0].link.slice(9))) return false;
        links.push(section.links[0].link.slice(9));
      }
    }
    for (var l = 0; l < links.length; ++l)
      if (!own(viewIds, links[l])) return false;
    return true;
  }
  function armDelivery(req, client, seed, runtime, bindings) {
    function fail(stage) {
      if (runtime && typeof runtime.onFailure === 'function')
        try { runtime.onFailure(stage); } catch (_) {}
      return null;
    }
    try { return checkedDelivery(req, client, seed, runtime, bindings, fail); }
    catch (_) { return fail(8); }
  }
  function checkedDelivery(req, client, seed, runtime, bindings, fail) {
    if (!runtime || !runtime.Promise ||
        typeof runtime.Promise.resolve !== 'function' ||
        typeof Reflect === 'undefined' ||
        typeof Reflect.apply !== 'function') return fail(1);
    var ownerModule = 49, clientModule = 854, deliveryModule = 367;
    if (bindings === undefined) {
      // Generic trials never fall through to the checked 10.20 map, even if
      // the live loader happens to have the same entry and module count.
      if (root.__kfcNativeDynamicCandidateV1 === true) return fail(9);
      // Preserve the previously observed 10.20 bootstrap if no capability
      // report was supplied. No other loader can use this fixed mapping.
      if (typeof req !== 'function' || req.s !== 600 ||
          !Array.isArray(req.m) || req.m.length !== 1778 || !req.c ||
          !req.c[ownerModule] || !req.c[clientModule] ||
          !req.c[deliveryModule]) return fail(2);
    } else {
      // Recompute from naturally cached exports. A caller-supplied report
      // cannot authorize a different module table or an ambiguous candidate.
      var classifier = root.KfcNativeCapabilityClassifier;
      if (!object(bindings) || !classifier ||
          typeof classifier.inspect !== 'function') return fail(9);
      var actual = classifier.inspect(req);
      if (actual.state !== 2 || actual.ownerCount !== 1 ||
          actual.facadeCount !== 1 || !(actual.flags & 32) ||
          actual.entryId !== bindings.entryId ||
          actual.moduleCount !== bindings.moduleCount ||
          actual.ownerModule !== bindings.ownerModule ||
          actual.clientModule !== bindings.clientModule ||
          actual.deliveryModule !== bindings.deliveryModule ||
          actual.facadeModule !== bindings.facadeModule)
        return fail(9);
      ownerModule = actual.ownerModule;
      clientModule = actual.clientModule;
      deliveryModule = actual.deliveryModule;
    }
    var ownerEntry = req.c[ownerModule];
    var clientEntry = req.c[clientModule];
    var deliveryEntry = req.c[deliveryModule];
    if (!ownerEntry || ownerEntry.i !== ownerModule ||
        !clientEntry || clientEntry.i !== clientModule ||
        !deliveryEntry || deliveryEntry.i !== deliveryModule)
      return fail(2);
    var owner = ownerEntry.exports;
    var Client = clientEntry.exports.default;
    var Delivery = deliveryEntry.exports.default;
    if (!object(owner) || typeof Client !== 'function' ||
        typeof Delivery !== 'function' || !object(client) ||
        !Client.prototype.isPrototypeOf(client) ||
        !own(owner, 'client') || owner.client !== client ||
        client.currentExperience !== null ||
        typeof client.clientID !== 'string' || !client.clientID.length ||
        client.clientID.length > 80) return fail(3);
    var delivery = client.delivery;
    if (!object(delivery) || !Delivery.prototype.isPrototypeOf(delivery) ||
        !Object.isExtensible(delivery) ||
        own(delivery, 'getProfile') ||
        own(delivery, 'getExperience')) return fail(4);
    // The same exact 10.20 delivery seam also accepts a checked native
    // stock-geometry seed. The bridge supplies its validator after building
    // that seed; the private mini-model keeps its original default.
    var seedValidator = typeof runtime.validSeed === 'function' ?
      runtime.validSeed : validSeed;
    if (!seedValidator(seed)) return fail(5);
    var profileMethod = Object.getOwnPropertyDescriptor(
      Delivery.prototype, 'getProfile');
    var experienceMethod = Object.getOwnPropertyDescriptor(
      Delivery.prototype, 'getExperience');
    if (!profileMethod || typeof profileMethod.value !== 'function' ||
        !experienceMethod || typeof experienceMethod.value !== 'function' ||
        delivery.getProfile !== profileMethod.value ||
        delivery.getExperience !== experienceMethod.value) return fail(6);
    var local = JSON.parse(JSON.stringify(seed));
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
        return runtime.Promise.resolve(JSON.parse(JSON.stringify(local.profile)));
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
        return runtime.Promise.resolve(JSON.parse(JSON.stringify(local.experience)));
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
  root.KfcTen20NativeFullModel = { build: build,
    validSeed: validSeed, armDelivery: armDelivery };
})(typeof globalThis !== 'undefined' ? globalThis : this);
