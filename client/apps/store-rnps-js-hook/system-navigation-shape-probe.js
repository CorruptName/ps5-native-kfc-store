/* Store-thread shape probe for the system bundle's private navigation ref.
 * The captured #638/#639 entry exports an App function. Calling it creates
 * an unmounted React element tree whose Navigator element receives the
 * #1501 navigatorRef. This performs the App's performance.measure call, but
 * does not mount a component, dispatch navigation, or change a user action.
 * The only output is a fixed numeric shape report. */
(function (root) {
  'use strict';
  var slot = '__kfcStoreSystemNavigationShapeProbeV1';
  if (!root || root[slot]) return;

  var attempted = 0;
  var stage = 0;
  var depth = 0;
  var ref = 0;
  var dispatch = 0;
  var errors = 0;

  function data(object, key) {
    if ((typeof object !== 'object' || object === null) &&
        typeof object !== 'function') return null;
    var descriptor = Object.getOwnPropertyDescriptor(object, key);
    return descriptor && Object.prototype.hasOwnProperty.call(descriptor,
      'value') ? descriptor : null;
  }
  function report() {
    return 'kfcsysnavshape1|' + attempted + '|' + stage + '|' +
      depth + '|' + ref + '|' + dispatch + '|' + errors;
  }
  function status() {
    return {attempted: attempted, stage: stage, depth: depth,
      ref: ref, dispatch: dispatch, errors: errors};
  }
  function inspect() {
    try {
      // #638 assigns its export to global.application. The private module
      // table and require closure are not exported.
      var appDescriptor = data(root, 'application');
      if (!appDescriptor || !appDescriptor.value) { stage = 1; return false; }
      var entryDescriptor = data(appDescriptor.value, 'default');
      if (!entryDescriptor || typeof entryDescriptor.value !== 'function') {
        stage = 2; return false;
      }
      // #639's App component is hook-free. Its only direct side effect is
      // performance.measure('timeToConstructor').
      var element = Reflect.apply(entryDescriptor.value, undefined, []);
      for (var i = 0; i < 4; ++i) {
        var props = data(element, 'props');
        var child = props && data(props.value, 'children');
        if (!child) { stage = 3; return false; }
        element = child.value;
        depth = i + 1;
      }
      var refDescriptor = data(element, 'ref');
      if (!refDescriptor || !refDescriptor.value ||
          typeof refDescriptor.value !== 'object') {
        stage = 4; return false;
      }
      ref = 1;
      var current = data(refDescriptor.value, 'current');
      if (!current) { stage = 5; return false; }
      ref = current.value ? 2 : 1;
      if (!current.value) { stage = 6; return false; }
      var ownDispatch = data(current.value, 'dispatch');
      if (ownDispatch && typeof ownDispatch.value === 'function') {
        dispatch = 1;
        stage = 8;
        return true;
      }
      var prototype = Object.getPrototypeOf(current.value);
      var inherited = data(prototype, 'dispatch');
      if (inherited && typeof inherited.value === 'function') {
        dispatch = 2;
        stage = 9;
        return true;
      }
      stage = 7;
      return false;
    } catch (_) {
      errors = 1;
      stage = 10;
      return false;
    } finally {
      var sink = root.console && root.console.warn;
      if (typeof sink === 'function') {
        try { sink.call(root.console, report()); } catch (_) {}
      }
    }
  }
  function probe() {
    if (attempted) return stage === 8 || stage === 9;
    attempted = 1;
    return inspect();
  }
  function retryAfterBundle() {
    // Only a missing pre-bundle export may be retried. Never call App twice.
    if (attempted !== 1 || stage !== 1) return false;
    attempted = 2;
    stage = depth = ref = dispatch = errors = 0;
    return inspect();
  }
  root[slot] = {probe: probe, retryAfterBundle: retryAfterBundle,
    status: status, report: report};
})(typeof globalThis !== 'undefined' ? globalThis : this);
