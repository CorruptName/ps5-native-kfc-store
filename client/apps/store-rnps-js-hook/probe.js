/* Offline diagnostic candidate for the NPXS40047 Elysion JS global.
 * Evaluate only after the Store executor and EvalScript path are confirmed.
 * It never changes URLs, headers, bodies, statuses, or parsed responses.
 */
(function (root) {
  'use strict';
  var slot = '__kfcStoreFetchProbeV1';
  if (!root || root[slot] || typeof root.fetch !== 'function') return;

  var originalFetch = root.fetch;
  var events = [];
  var dropped = 0;
  var maxEvents = 32;
  var maxKeys = 12;

  function classify(input) {
    try {
      var raw = typeof input === 'string' ? input : input && input.url;
      if (typeof raw !== 'string' || raw.length > 2048) return null;
      var match = /^https:\/\/([^\/?#]+)(\/[^?#]*)?/i.exec(raw);
      if (!match) return null;
      var host = match[1].toLowerCase();
      if (host.length > 80 || !/^[a-z0-9.-]+$/.test(host) ||
          host.slice(-16) !== '.playstation.net') return null;
      var path = match[2] || '/';
      if (!/^\/api\/(ems|catalog)(?:\/|$)/.test(path)) return null;
      // Strip query and fragment, which may contain credentials or user IDs.
      return 'https://' + host + path.slice(0, 160);
    } catch (_) {
      return null;
    }
  }

  function safeStatus(response) {
    try {
      var status = response && response.status;
      return typeof status === 'number' && status >= 0 && status <= 999 &&
          isFinite(status) ? status : null;
    } catch (_) {
      return null;
    }
  }

  function schemaKeys(body) {
    try {
      if (!body || typeof body !== 'object') return [];
      if (Array.isArray(body)) return ['[array]'];
      var keys = Object.keys(body);
      var output = [];
      for (var i = 0; i < keys.length && output.length < maxKeys; ++i) {
        output.push(keys[i].slice(0, 48).replace(/[^\x20-\x7e]/g, '?'));
      }
      return output;
    } catch (_) {
      return [];
    }
  }

  function record(url, status) {
    var entry = {url: url, status: status, schemaKeys: null};
    if (events.length === maxEvents) {
      events.shift();
      ++dropped;
    }
    events.push(entry);
    return entry;
  }

  function observeJson(response, entry) {
    try {
      var originalJson = response && response.json;
      if (typeof originalJson !== 'function') return;
      response.json = function () {
        var parsed = originalJson.apply(this, arguments);
        try {
          if (parsed && typeof parsed.then === 'function') {
            parsed.then(function (body) {
              entry.schemaKeys = schemaKeys(body);
            }, function () {});
          } else {
            entry.schemaKeys = schemaKeys(parsed);
          }
        } catch (_) {}
        return parsed;
      };
    } catch (_) {}
  }

  function observedFetch() {
    var url = classify(arguments[0]);
    // Preserve the exact returned Promise/thenable and synchronous exceptions.
    var result = originalFetch.apply(this, arguments);
    if (url && result && typeof result.then === 'function') {
      try {
        result.then(function (response) {
          var entry = record(url, safeStatus(response));
          observeJson(response, entry);
        }, function () {
          record(url, null);
        });
      } catch (_) {}
    }
    return result;
  }

  var api = {
    version: 1,
    snapshot: function () {
      return {
        dropped: dropped,
        events: events.map(function (entry) {
          return {
            url: entry.url,
            status: entry.status,
            schemaKeys: entry.schemaKeys && entry.schemaKeys.slice()
          };
        })
      };
    },
    uninstall: function () {
      if (root.fetch === observedFetch) root.fetch = originalFetch;
      if (root[slot] === api) delete root[slot];
    }
  };

  try {
    root.fetch = observedFetch;
    if (root.fetch !== observedFetch) return;
    root[slot] = api;
    if (root[slot] !== api) root.fetch = originalFetch;
  } catch (_) {
    try { if (root.fetch === observedFetch) root.fetch = originalFetch; } catch (_) {}
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
