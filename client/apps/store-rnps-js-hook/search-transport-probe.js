/* Read-only transport shape probe for the separate PS Search executor.
 * The native caller must first gate on that executor's exact GetName value.
 * This file records no search terms, URL query values, headers, body values,
 * response values, account IDs, tokens, or package selections.
 */
(function (root) {
  'use strict';
  var slot = '__kfcSearchTransportProbeV1';
  if (!root || root[slot] || typeof root.fetch !== 'function' ||
      typeof root.setTimeout !== 'function' ||
      typeof root.clearTimeout !== 'function') return;

  var originalFetch = root.fetch;
  var observedFetch;
  var timer = null;
  var events = [];
  var dropped = 0;
  var emitted = 0;
  var maxEvents = 24;
  var maxPayload = 1024 * 1024;
  var maxAgeMs = 90000;
  var safeSegment = /^(?:api|v[0-9]|search|searches|suggest|suggestions|results|graphql|products|games|catalog|store|global|en|gb|en-gb|en-us|content|contents|media|query|vulcan|predictive|popular|trending)$/i;
  var safeField = /^(?:data|variables|query|searchTerm|term|q|input|text|keyword|keywords|operationName|extensions|results|searchResults|suggestions|products|items|edges|nodes|id|productId|conceptId|name|title|count|limit|offset|page|total|totalCount|pagination|facets|filters|sort|category|locale|country|language|context|type|value|metadata|params|request|response|errors|message|code)$/;

  function fieldName(value) {
    return typeof value === 'string' && safeField.test(value);
  }
  function keys(value) {
    if (!value || typeof value !== 'object') return [];
    if (Array.isArray(value)) value = value[0];
    if (!value || typeof value !== 'object') return [];
    return Object.keys(value).filter(fieldName).slice(0, 20);
  }
  function shape(value) {
    var output = keys(value);
    if (value && typeof value === 'object') {
      for (var i = 0; i < output.length && i < 8; ++i) {
        var key = output[i];
        var child = keys(value[key]);
        if (child.length) output.push(key + ':{' + child.join(',') + '}');
      }
    }
    return output.slice(0, 28);
  }
  function classify(raw) {
    if (typeof raw !== 'string' || raw.length > 4096) return null;
    var match = /^https:\/\/([^/?#]+)(\/[^?#]*)?(?:\?([^#]*))?/i.exec(raw);
    if (!match) return null;
    var host = match[1].toLowerCase();
    if (host.length > 100 || !/^[a-z0-9.-]+$/.test(host) ||
        !/(?:^|\.)(?:playstation\.(?:com|net)|sonyentertainmentnetwork\.com)$/.test(host))
      return null;
    var parts = (match[2] || '/').split('/');
    var path = parts.slice(0, 8).map(function (part) {
      return safeSegment.test(part) ? part.toLowerCase() : part ? ':segment' : '';
    }).join('/').slice(0, 120);
    var queryKeys = [];
    if (match[3]) {
      match[3].split('&').slice(0, 24).forEach(function (pair) {
        var key = pair.split('=')[0];
        try { key = decodeURIComponent(key.replace(/\+/g, ' ')); } catch (_) { key = ''; }
        if (fieldName(key) && queryKeys.indexOf(key) === -1) queryKeys.push(key);
      });
    }
    return {host: host, path: path, queryKeys: queryKeys.slice(0, 16)};
  }
  function requestShape(body) {
    if (typeof body !== 'string' || body.length > 16384) return [];
    try { return shape(JSON.parse(body)); } catch (_) { return []; }
  }
  function add(event) {
    if (events.length === maxEvents) { events.shift(); dropped += 1; }
    events.push(event);
  }
  function emit() {
    // The snapshot contains allowlisted route segments and field names only.
    // Never serialize request or response values, including the typed query.
    if (emitted >= 4 || !root.console ||
        typeof root.console.log !== 'function') return;
    var snapshot = api.snapshot();
    var report = JSON.stringify(snapshot);
    if (report.length > 6000) {
      snapshot.events = snapshot.events.slice(-8);
      report = JSON.stringify(snapshot);
    }
    if (report.length > 6000) return;
    emitted += 1;
    try { root.console.log('kfcss1|' + report); } catch (_) {}
  }
  function inspectResponse(response, event) {
    try {
      event.status = Number.isInteger(response.status) ? response.status : null;
      var headers = response.headers;
      var contentType = headers && typeof headers.get === 'function' ?
        headers.get('content-type') : null;
      var contentLength = headers && typeof headers.get === 'function' ?
        Number(headers.get('content-length')) : NaN;
      if (!/^application\/(?:json|[^;]+\+json)(?:;|$)/i.test(contentType || '') ||
          (Number.isFinite(contentLength) && contentLength > maxPayload) ||
          typeof response.clone !== 'function') return;
      var copy = response.clone();
      if (!copy || typeof copy.text !== 'function') return;
      copy.text().then(function (body) {
        if (typeof body !== 'string' || body.length > maxPayload) return;
        try { event.responseShape = shape(JSON.parse(body)); } catch (_) {}
        emit();
      }, function () {});
    } catch (_) {}
  }
  observedFetch = function () {
    var input = arguments[0];
    var options = arguments[1];
    var raw = typeof input === 'string' ? input : input && input.url;
    var route = classify(raw);
    var result = originalFetch.apply(this, arguments);
    if (route && result && typeof result.then === 'function') {
      var method = options && options.method || input && input.method || 'GET';
      var event = {host: route.host, path: route.path,
        queryKeys: route.queryKeys,
        method: /^(GET|POST|PUT)$/i.test(method) ? String(method).toUpperCase() : 'OTHER',
        requestShape: requestShape(options && options.body),
        status: null, responseShape: []};
      add(event);
      try {
        result.then(function (response) { inspectResponse(response, event); },
          function () {});
      } catch (_) {}
    }
    return result;
  };
  function uninstall() {
    if (timer !== null) { root.clearTimeout(timer); timer = null; }
    if (root.fetch === observedFetch) root.fetch = originalFetch;
    emit();
  }
  var api = {version: 1, snapshot: function () {
    return {dropped: dropped, events: events.map(function (event) {
      return {host: event.host, path: event.path,
        queryKeys: event.queryKeys.slice(), method: event.method,
        requestShape: event.requestShape.slice(), status: event.status,
        responseShape: event.responseShape.slice()};
    })};
  }, uninstall: uninstall};
  try {
    root.fetch = observedFetch;
    if (root.fetch !== observedFetch) return;
    root[slot] = api;
    timer = root.setTimeout(uninstall, maxAgeMs);
  } catch (_) {
    try { if (root.fetch === observedFetch) root.fetch = originalFetch; } catch (_) {}
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
