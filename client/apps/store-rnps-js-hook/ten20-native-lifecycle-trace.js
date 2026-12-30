/* Bounded, numeric-only 10.20 callback boundaries. The native diagnostic
 * bridge persists the latest counters; this script never writes a file. */
(function (root) {
  'use strict';
  if (!root || root.KfcTen20NativeLifecycleTrace) return;
  // 0 version; 1/2 poll enter/done; 3/4 apply enter/done;
  // 5/6 stock rebuild enter/done; 7/8 detail getView enter/return;
  // 9 route changes; 10 route class; 11 last stage.
  var values = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  function emit() {
    var line = 'kfct20t|' + values.join('|');
    try {
      if (typeof root.__kfcTen20NativeDiagnosticLogV1 === 'function')
        root.__kfcTen20NativeDiagnosticLogV1(line);
      else if (root.console && typeof root.console.log === 'function')
        root.console.log(line);
    } catch (_) {}
  }
  function mark(stage) {
    if (!Number.isInteger(stage) || stage < 1 || stage > 8) return;
    if (values[stage] >= 99) return;
    ++values[stage];
    values[11] = stage;
    emit();
  }
  function route(code) {
    if (!Number.isInteger(code) || code < 0 || code > 2 ||
        values[10] === code) return;
    if (values[9] >= 99) return;
    ++values[9];
    values[10] = code;
    values[11] = 9;
    emit();
  }
  root.KfcTen20NativeLifecycleTrace = {mark: mark, route: route};
})(typeof globalThis !== 'undefined' ? globalThis : this);
