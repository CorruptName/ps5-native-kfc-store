/* Opt-in Store executor bridge for the read-only native visual feed.
 * The nonce is handed to this Store executor only by the native RunScript
 * hook. A failed cache replacement rejects the response so the client can
 * retry after the original BGS source has mounted. This never navigates. */
(function (root) {
  'use strict';
  var slot = '__kfcStoreLiveVisualWiringV1';
  if (!root || root[slot]) return;
  var noncePattern = /^[0-9a-f]{32}$/;
  var armed = false;

  function arm(nonce) {
    if (!noncePattern.test(nonce)) return false;
    var client = root.__kfcStoreLiveVisualClientV1;
    var bgs = root.__kfcStoreBgsAdapterV1;
    if (!client || typeof client.arm !== 'function' ||
        !bgs || typeof bgs.replaceLiveProjection !== 'function') return false;
    armed = client.arm({nonce: nonce, onProjection: function (projection) {
      if (!bgs.replaceLiveProjection(projection))
        throw new Error('live-visual-cache-unavailable');
    }});
    return armed;
  }
  function stop() {
    var client = root.__kfcStoreLiveVisualClientV1;
    if (client && typeof client.stop === 'function') client.stop();
    armed = false;
  }
  function status() {
    return {armed: armed};
  }
  root[slot] = {arm: arm, stop: stop, status: status};
})(typeof globalThis !== 'undefined' ? globalThis : this);
