/* Opt-in, count-only observer for the captured system Store SDK.
 * The saved Elysion 13.0.0 #638/1904 bundle creates a storeExperience client
 * through #893. That client's getExperience awaits delivery.getExperience
 * before middleware and Experience.factory turn the raw value into models.
 *
 * This module has no automatic hook. A caller must verify the active bundle
 * profile and pass the actual #1503/#893 Store client to attach(). It observes only the
 * raw delivery Promise, returns that exact Promise, and never changes its
 * value, navigation, BGS storage, or install behavior. No payload strings or
 * request arguments are retained or reported.
 */
(function (root) {
  'use strict';
  var slot = '__kfcStoreSystemExperienceShapeProbeV1';
  if (!root || root[slot]) return;

  var client = null;
  var delivery = null;
  var original = null;
  var wrapped = null;
  var originalDescriptor = null;
  var inherited = false;
  // 0 idle, 1 observing, 2 stopped, 3 overwritten.
  var state = 0;
  // 0 matched, 1 profile, 2 client, 3 delivery, 4 method, 5 assignment.
  var shapeFailure = 0;
  var calls = 0;
  var resolved = 0;
  var rejected = 0;
  var errors = 0;
  // 0 unknown, 1 direct, 2 experience member, 3 data member.
  var path = 0;
  var hasId = 0;
  var hasNavTree = 0;
  var tabs = -1;
  var firstTabItems = -1;
  var firstTabLinks = -1;
  var views = -1;
  var firstViewChildren = -1;
  var firstChildStrand = 0;

  function bump(value) { return value < 65535 ? value + 1 : 65535; }
  function object(value) {
    return value !== null &&
      (typeof value === 'object' || typeof value === 'function');
  }
  function ownData(value, key) {
    if (!object(value)) return null;
    var descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor &&
      Object.prototype.hasOwnProperty.call(descriptor, 'value') ?
      descriptor : null;
  }
  function member(value, key) {
    var descriptor = ownData(value, key);
    return descriptor ? descriptor.value : undefined;
  }
  function count(value) {
    return Array.isArray(value) ? Math.min(value.length, 65535) : -1;
  }
  function sample(value) {
    try {
      path = 0;
      var selected = value;
      if (object(value) && object(member(value, 'navTree')) &&
          Array.isArray(member(value, 'views'))) {
        path = 1;
      } else if (object(member(value, 'experience')) &&
                 object(member(member(value, 'experience'), 'navTree')) &&
                 Array.isArray(member(member(value, 'experience'), 'views'))) {
        path = 2;
        selected = member(value, 'experience');
      } else if (object(member(value, 'data')) &&
                 object(member(member(value, 'data'), 'navTree')) &&
                 Array.isArray(member(member(value, 'data'), 'views'))) {
        path = 3;
        selected = member(value, 'data');
      }
      hasId = typeof member(selected, 'id') === 'string' ? 1 : 0;
      var navTree = member(selected, 'navTree');
      hasNavTree = object(navTree) ? 1 : 0;
      var tabArray = member(navTree, 'items');
      tabs = count(tabArray);
      var firstTab = member(tabArray, '0');
      firstTabItems = count(member(firstTab, 'items'));
      firstTabLinks = count(member(firstTab, 'links'));
      var viewArray = member(selected, 'views');
      views = count(viewArray);
      var firstView = member(viewArray, '0');
      var children = member(firstView, 'children');
      firstViewChildren = count(children);
      firstChildStrand = member(member(children, '0'),
        'componentType') === 'STRAND' ? 1 : 0;
    } catch (_) { errors = bump(errors); }
  }
  function report() {
    return 'kfcsysbgs1|' + state + '|' + shapeFailure + '|' + calls +
      '|' + resolved + '|' + rejected + '|' + errors + '|' + path +
      '|' + hasId + '|' + hasNavTree + '|' + tabs + '|' +
      firstTabItems + '|' + firstTabLinks + '|' + views + '|' +
      firstViewChildren + '|' + firstChildStrand;
  }
  function status() {
    return {state: state, shapeFailure: shapeFailure, calls: calls,
      resolved: resolved, rejected: rejected, errors: errors, path: path,
      hasId: hasId, hasNavTree: hasNavTree, tabs: tabs,
      firstTabItems: firstTabItems, firstTabLinks: firstTabLinks,
      views: views, firstViewChildren: firstViewChildren,
      firstChildStrand: firstChildStrand};
  }
  function attach(actualProfile, candidate) {
    if (state !== 0) return false;
    if (!actualProfile || actualProfile.entryId !== 638 ||
        actualProfile.moduleCount !== 1904 ||
        actualProfile.sdkModuleId !== 893) {
      shapeFailure = 1;
      return false;
    }
    try {
      // #1503 passes an empty BGS key when the bgs feature is disabled.
      var bgsKey = member(candidate, 'bgsKey');
      if (!object(candidate) ||
          (bgsKey !== 'storeExperience' && bgsKey !== '') ||
          typeof candidate.getExperience !== 'function') {
        shapeFailure = 2;
        return false;
      }
      var source = member(candidate, 'delivery');
      if (!object(source)) { shapeFailure = 3; return false; }
      var own = Object.getOwnPropertyDescriptor(source, 'getExperience');
      var method = own;
      if (!method) {
        var prototype = Object.getPrototypeOf(source);
        method = prototype &&
          Object.getOwnPropertyDescriptor(prototype, 'getExperience');
        if (!Object.isExtensible(source)) {
          shapeFailure = 4;
          return false;
        }
      }
      if (!method || !Object.prototype.hasOwnProperty.call(method,
          'value') || typeof method.value !== 'function' ||
          (own && !own.writable)) {
        shapeFailure = 4;
        return false;
      }
      var prior = method.value;
      var next = function () {
        calls = bump(calls);
        var result = prior.apply(this, arguments);
        try {
          if (result && typeof result.then === 'function') {
            // Discard this side branch. Returning the original object keeps
            // identity, fulfillment, and rejection behavior unchanged.
            result.then(function (value) {
              resolved = bump(resolved);
              sample(value);
            }, function () {
              rejected = bump(rejected);
            });
          }
        } catch (_) { errors = bump(errors); }
        return result;
      };
      try {
        if (own) source.getExperience = next;
        else Object.defineProperty(source, 'getExperience',
          {value: next, writable: true, configurable: true});
        if (source.getExperience !== next) throw new Error('assignment');
      } catch (_) {
        if (!own) {
          try { delete source.getExperience; } catch (_) {}
        } else {
          try { Object.defineProperty(source, 'getExperience', own); }
          catch (_) {}
        }
        shapeFailure = 5;
        return false;
      }
      client = candidate;
      delivery = source;
      original = prior;
      wrapped = next;
      originalDescriptor = own;
      inherited = !own;
      state = 1;
      shapeFailure = 0;
      return true;
    } catch (_) {
      errors = bump(errors);
      shapeFailure = 5;
      return false;
    }
  }
  function uninstall() {
    if (state !== 1) return false;
    try {
      if (delivery.getExperience !== wrapped) {
        state = 3;
        return false;
      }
      if (inherited) delete delivery.getExperience;
      else Object.defineProperty(delivery, 'getExperience',
        originalDescriptor);
      if (delivery.getExperience !== original) {
        state = 3;
        return false;
      }
      state = 2;
      client = delivery = original = wrapped = originalDescriptor = null;
      return true;
    } catch (_) {
      errors = bump(errors);
      state = 3;
      return false;
    }
  }
  root[slot] = {attach: attach, uninstall: uninstall,
    status: status, report: report};
})(typeof globalThis !== 'undefined' ? globalThis : this);
