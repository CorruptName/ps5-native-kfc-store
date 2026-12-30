/* Read-only family selection from one naturally captured Store loader.
 * A family result is an adapter candidate, never Install authorization. This
 * file does not observe Function.prototype.call, require modules, or change
 * cached exports. The caller must pass the current Store executor's req.
 */
(function (root) {
  'use strict';
  if (!root || root.KfcStoreRuntimeFamilySelector) return;

  var UNKNOWN = 99999;
  // 0 invalid, 1 incomplete, 2 native delivery, 3 legacy BGS,
  // 4 conflicting/ambiguous, 5 classifier error.
  function result(state, reason, native, legacy) {
    return Object.freeze({schema: 1, state: state, reason: reason,
      entryId: native ? native.entryId : UNKNOWN,
      moduleCount: native ? native.moduleCount : UNKNOWN,
      nativeState: native ? native.state : 0,
      legacyState: legacy ? legacy.state : 0,
      nativeFlags: native ? native.flags : 0,
      legacyFlags: legacy ? legacy.flags : 0,
      ownerCount: native ? native.ownerCount : 0,
      bgsCount: legacy ? legacy.bgsCount : 0,
      sourceState: legacy ? legacy.sourceState : 0});
  }
  function inspect(req, observed) {
    var nativeApi = root.KfcNativeCapabilityClassifier;
    var legacyApi = root.KfcLegacyBgsCapabilityClassifier;
    if (!nativeApi || typeof nativeApi.inspect !== 'function' ||
        !legacyApi || typeof legacyApi.inspect !== 'function')
      return result(0, 1, null, null);
    var native, legacy;
    try {
      native = nativeApi.inspect(req);
      legacy = legacyApi.inspect(req, observed);
    } catch (_) { return result(5, 2, null, null); }
    if (!native || !legacy || native.schema !== 1 ||
        legacy.schema !== 1) return result(5, 2, native, legacy);
    if (native.state === 0 || legacy.state === 0)
      return result(0, 3, native, legacy);
    if (native.entryId !== legacy.entryId ||
        native.moduleCount !== legacy.moduleCount ||
        native.moduleCount < 1 || native.moduleCount > 4096)
      return result(4, 4, native, legacy);
    if (native.state === 5 || legacy.state === 4 ||
        native.errors || legacy.errors)
      return result(5, 5, native, legacy);
    var nativeRelation = native.state === 2 &&
        native.ownerCount === 1 && native.clientMatchCount === 1 &&
        native.deliveryMatchCount === 1 && native.facadeCount === 1 &&
        (native.flags & 32) === 32;
    var bgsRelation = legacy.state === 2 &&
        legacy.bgsCount === 1 && native.legacyCount === 1 &&
        legacy.bgsModule === native.legacyModule &&
        native.ownerCount === 0;
    if (native.state === 4 ||
        (legacy.state === 3 && legacy.bgsCount > 0))
      return result(4, 6, native, legacy);
    if ((nativeRelation && legacy.bgsCount > 0) ||
        (native.ownerCount > 0 && legacy.bgsCount > 0))
      return result(4, 7, native, legacy);
    if (nativeRelation && native.legacyCount === 0)
      return result(2, 0, native, legacy);
    if (legacy.state === 3)
      return result(4, 6, native, legacy);
    if (bgsRelation && observed !== undefined) {
      if (legacy.sourceState >= 2)
        return result(3, 0, native, legacy);
      return result(4, 8, native, legacy);
    }
    return result(1, bgsRelation ? 9 : 10, native, legacy);
  }
  function line(report) {
    if (!report || report.schema !== 1) return null;
    var keys = ['state', 'reason', 'entryId', 'moduleCount',
      'nativeState', 'legacyState', 'nativeFlags', 'legacyFlags',
      'ownerCount', 'bgsCount', 'sourceState'];
    var values = [];
    for (var i = 0; i < keys.length; ++i) {
      var value = report[keys[i]];
      if (!Number.isInteger(value) || value < 0 ||
          (value > 65535 && value !== UNKNOWN)) return null;
      values.push(value);
    }
    var output = 'kfcfam1|' + values.join('|');
    return output.length <= 100 ? output : null;
  }
  Object.defineProperty(root, 'KfcStoreRuntimeFamilySelector', {
    value: Object.freeze({inspect: inspect, line: line}),
    configurable: false, writable: false
  });
})(typeof globalThis === 'object' ? globalThis : this);
