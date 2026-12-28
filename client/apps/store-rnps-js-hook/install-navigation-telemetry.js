/* Optional read-only companion for install-navigation-probe.js. It reports
 * bounded counts and the exact synthetic action/active route for a matched
 * install CTA. This is diagnostic Store JavaScript, never install authorization. */
(function (root) {
  'use strict';
  var slot = '__kfcStoreInstallNavigationTelemetryV1';
  if (root && root[slot]) {
    if (typeof root[slot].start === 'function') root[slot].start();
    return;
  }
  if (!root || typeof root.setTimeout !== 'function' ||
      typeof root.clearTimeout !== 'function') return;
  if (!root.__kfcStoreInstallNavigationProbeV1 ||
      typeof root.__kfcStoreInstallNavigationProbeV1.status !== 'function')
    return;
  var states = /^(?:idle|armed|captured|ready|entry_missed|unsupported_export|unsupported_table|stopped)$/;
  var suffix = /^KF0000-KFCB00000_00-([0-9A-F]{16})$/;
  var confirm = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]00-4b4643494e53$/;
  var detail = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]00-4b4643444554$/;
  var timer = null, stopped = false, last = '', lastDetail = '';
  var emissions = 0;
  var began = Date.now();

  function snapshot() {
    var value;
    try {
      var probe = root.__kfcStoreInstallNavigationProbeV1;
      if (!probe || typeof probe.status !== 'function') return null;
      value = probe.status();
    } catch (_) { return null; }
    if (!value || !states.test(value.state) ||
        !Number.isInteger(value.calls) || value.calls < 0 || value.calls > 65535 ||
        !Number.isInteger(value.matches) || value.matches < 0 ||
        value.matches > value.calls || !Number.isInteger(value.errors) ||
        value.errors < 0 || value.errors > 65535) return null;
    var matched = typeof value.lastProduct === 'string' ?
      suffix.exec(value.lastProduct) : null;
    if (value.matches > 0 && !matched) return null;
    if (value.matches === 0 && value.lastProduct) return null;
    return 'kfcid1|' + value.state + '|' + value.calls + '|' +
      value.matches + '|' + value.errors + '|' + (matched ? matched[1] : '-');
  }

  function detailSnapshot() {
    var value;
    try { value = root.__kfcStoreInstallNavigationProbeV1.status(); }
    catch (_) { return null; }
    if (!value || !Number.isInteger(value.matches) || value.matches < 1 ||
        value.matches > 65535 || value.lastActionType !== 'NAVIGATE' ||
        value.lastTargetType !== 'EMS_VIEW' ||
        typeof value.lastView !== 'string' || !confirm.test(value.lastView) ||
        !suffix.test(value.lastProduct || '') ||
        !/^(?:system|ota|none)$/.test(value.lastRouteSource) ||
        !/^(?:StandaloneView|Main|other|none)$/.test(value.lastRouteName) ||
        !(value.lastRouteLink === '-' ||
          (typeof value.lastRouteLink === 'string' &&
           detail.test(value.lastRouteLink)))) return null;
    var product = suffix.exec(value.lastProduct)[1].toLowerCase();
    var expected = product.slice(0, 8) + '-' + product.slice(8, 12) +
      '-8' + product.slice(12, 15) + '-8' + product.slice(15) +
      '00-4b4643494e53';
    if (value.lastView !== expected) return null;
    if (value.lastRouteSource === 'none' &&
        (value.lastRouteName !== 'none' || value.lastRouteLink !== '-'))
      return null;
    return 'kfcid2|' + value.matches + '|NAVIGATE|EMS_VIEW|' +
      value.lastView + '|' + value.lastRouteSource + '|' +
      value.lastRouteName + '|' + value.lastRouteLink;
  }

  function poll() {
    if (stopped) return;
    var report = snapshot();
    if (report && report !== last && emissions < 12 && root.console &&
        typeof root.console.log === 'function') {
      try { root.console.log(report); last = report; emissions += 1; }
      catch (_) {}
    }
    var detailReport = report ? detailSnapshot() : null;
    if (detailReport && detailReport !== lastDetail && emissions < 12 &&
        root.console && typeof root.console.log === 'function') {
      try {
        root.console.log(detailReport);
        lastDetail = detailReport;
        emissions += 1;
      } catch (_) {}
    }
    if (Date.now() - began >= 300000 || emissions >= 12) {
      stop();
      return;
    }
    timer = root.setTimeout(poll, 500);
  }

  function stop() {
    if (timer !== null) { root.clearTimeout(timer); timer = null; }
    stopped = true;
  }

  function start() {
    if (!stopped) return;
    stopped = false;
    began = Date.now();
    emissions = 0;
    last = '';
    lastDetail = '';
    poll();
  }

  root[slot] = {start: start, stop: stop, status: function () {
    return {stopped: stopped, emissions: emissions};
  }};
  poll();
})(typeof globalThis !== 'undefined' ? globalThis : this);
