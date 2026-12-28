/* Bind a cold BGS inline landing scene to the first view ID observed from the
 * running Store. The published v2 nav keeps its own row ID; this extra view
 * serves the Store's initial getView(id) before navigation is read. No network
 * request or native action is made here.
 */
(function (root) {
  'use strict';
  if (!root || root.KfcColdInlineFirstView) return;

  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var COMPONENT = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-001-en-GB$/i;
  function fresh(used, counter) {
    for (var i = 0; i < 65536; ++i) {
      var next = 'fced0001-0000-4000-8000-' +
        ('000000000000' + (counter.value++).toString(16)).slice(-12);
      if (!used[next] && !used[next + '-001-en-GB']) {
        used[next] = true;
        return next;
      }
    }
    return null;
  }
  function bind(cache, initialViewId) {
    if (!cache || !Array.isArray(cache.views) ||
        cache.views.length < 2 || cache.views.length >= 1500 ||
        !cache.navTree || !Array.isArray(cache.navTree.items) ||
        !UUID.test(initialViewId || '')) return false;
    var tab = cache.navTree.items[0];
    var section = tab && Array.isArray(tab.items) && tab.items[0];
    var link = section && Array.isArray(section.links) &&
      section.links[0] && section.links[0].link;
    var match = typeof link === 'string' &&
      /^EMS_VIEW:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(link);
    if (!match) return false;
    var used = Object.create(null), source = null, i, j;
    for (i = 0; i < cache.views.length; ++i) {
      var view = cache.views[i];
      if (!view || !UUID.test(view.id || '') || used[view.id] ||
          !Array.isArray(view.children)) return false;
      used[view.id] = true;
      if (view.id === match[1]) source = view;
      if (UUID.test(view.blueprintId || '')) used[view.blueprintId] = true;
      for (j = 0; j < view.children.length; ++j) {
        var node = view.children[j];
        if (node && typeof node.id === 'string') used[node.id] = true;
        if (node && UUID.test(node.zoneId || '')) used[node.zoneId] = true;
      }
    }
    if (used[initialViewId] || !source ||
        source.type !== 'STORE_STANDARD_VIEW' ||
        source.entityType !== 'VIEW' ||
        source.children.length < 1 || source.children.length > 128 ||
        !source.children.some(function (child) {
          return child && child.componentType === 'IMAGE';
        }) || source.children.some(function (child) {
          return !child || !COMPONENT.test(child.id || '') ||
            !UUID.test(child.zoneId || '') ||
            (child.componentType !== 'IMAGE' &&
             child.componentType !== 'SIMPLE-TEXT');
        })) return false;
    var alias;
    try { alias = JSON.parse(JSON.stringify(source)); }
    catch (_) { return false; }
    var counter = {value: 1};
    var blueprint = fresh(used, counter);
    if (!blueprint) return false;
    alias.id = initialViewId;
    alias.blueprintId = blueprint;
    if (!alias.telemetryData || typeof alias.telemetryData !== 'object')
      return false;
    alias.telemetryData.emsViewId = initialViewId;
    if (alias.telemetryData.emsBlueprintId)
      alias.telemetryData.emsBlueprintId = blueprint;
    for (i = 0; i < alias.children.length; ++i) {
      var child = alias.children[i];
      var component = fresh(used, counter), zone = fresh(used, counter);
      if (!component || !zone || !child.telemetryData ||
          typeof child.telemetryData !== 'object') return false;
      child.id = component + '-001-en-GB';
      child.zoneId = zone;
      child.telemetryData.emsComponentId = child.id;
      child.telemetryData.emsZoneId = zone;
    }
    cache.views.push(alias);
    return true;
  }
  root.KfcColdInlineFirstView = {bind: bind};
})(typeof globalThis !== 'undefined' ? globalThis : this);
