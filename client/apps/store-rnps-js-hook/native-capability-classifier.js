/* Read-only classifier for an already captured NPXS40047 Webpack loader.
 *
 * This file does not hook, require, execute, or replace any module. Its
 * numeric report helps select a known adapter and diagnose an unknown Store
 * bundle. A class or method name alone never authorizes an install action.
 */
(function (root) {
  'use strict';
  if (!root || root.KfcNativeCapabilityClassifier) return;

  var UNKNOWN = 99999;
  var MAX_MODULES = 4096;
  var MAX_CACHE = 4096;
  var NUMBER_KEY = /^(0|[1-9][0-9]{0,3})$/;

  function own(value, name) {
    if (!value || (typeof value !== 'object' &&
        typeof value !== 'function')) return undefined;
    try {
      var descriptor = Object.getOwnPropertyDescriptor(value, name);
      return descriptor && Object.prototype.hasOwnProperty.call(
        descriptor, 'value') ? descriptor.value : undefined;
    } catch (_) { return undefined; }
  }
  function ownMethod(value, name) {
    return typeof own(value, name) === 'function';
  }
  function instanceOf(instance, constructor) {
    if (!instance || typeof instance !== 'object' ||
        typeof constructor !== 'function') return false;
    var prototype = own(constructor, 'prototype');
    return !!(prototype && typeof prototype === 'object' &&
      Object.prototype.isPrototypeOf.call(prototype, instance));
  }
  function ids(value) {
    return value.length === 1 ? value[0] : UNKNOWN;
  }
  function empty() {
    return {
      schema: 1, state: 0, entryId: UNKNOWN, moduleCount: UNKNOWN,
      cacheCount: UNKNOWN, ownerCount: 0, ownerModule: UNKNOWN,
      clientCount: 0, clientModule: UNKNOWN, deliveryCount: 0,
      deliveryModule: UNKNOWN, facadeCount: 0, facadeModule: UNKNOWN,
      legacyCount: 0, legacyModule: UNKNOWN, flags: 0, errors: 0,
      clientMatchCount: 0, clientMatchModule: UNKNOWN,
      deliveryMatchCount: 0, deliveryMatchModule: UNKNOWN
    };
  }
  function inspect(req) {
    var result = empty();
    try {
      if (typeof req !== 'function' || !Number.isInteger(req.s) ||
          req.s < 0 || req.s >= MAX_MODULES || !Array.isArray(req.m) ||
          req.m.length < 1 || req.m.length > MAX_MODULES ||
          typeof req.m[req.s] !== 'function' || !req.c ||
          typeof req.c !== 'object') return result;
      var entry = own(req.c, String(req.s));
      if (!entry || entry.i !== req.s ||
          typeof own(entry, 'exports') === 'undefined') return result;
      result.entryId = req.s;
      result.moduleCount = req.m.length;
      var keys = Object.keys(req.c);
      if (keys.length > MAX_CACHE) { result.state = 5; return result; }
      result.cacheCount = keys.length;
      var owners = [], clients = [], deliveries = [], facades = [], legacy = [];
      for (var i = 0; i < keys.length; ++i) {
        var key = keys[i];
        if (!NUMBER_KEY.test(key)) continue;
        var index = Number(key);
        if (index >= req.m.length) continue;
        var module = own(req.c, key);
        if (!module || module.i !== index) continue;
        var exports = own(module, 'exports');
        var candidate = own(exports, 'client');
        if (candidate && typeof candidate === 'object' &&
            typeof own(candidate, 'clientID') === 'string' &&
            own(candidate, 'delivery') &&
            Object.prototype.hasOwnProperty.call(candidate,
              'currentExperience')) owners.push({ id: index, value: candidate });
        var facade = ownMethod(exports, 'fetchExperience') &&
          ownMethod(exports, 'fetchView');
        if (facade) facades.push(index);
        var klass = own(exports, 'default');
        var prototype = own(klass, 'prototype');
        if (prototype && ownMethod(prototype, 'loadBgsExperience'))
          legacy.push(index);
        if (prototype && ownMethod(prototype, 'getExperience') &&
            ownMethod(prototype, 'getView')) clients.push({ id: index,
              klass: klass });
        if (prototype && ownMethod(prototype, 'getExperience') &&
            ownMethod(prototype, 'getProfile')) deliveries.push({ id: index,
              klass: klass });
      }
      result.ownerCount = owners.length;
      result.ownerModule = ids(owners.map(function (item) { return item.id; }));
      result.clientCount = clients.length;
      result.clientModule = ids(clients.map(function (item) { return item.id; }));
      result.deliveryCount = deliveries.length;
      result.deliveryModule = ids(deliveries.map(function (item) {
        return item.id;
      }));
      result.facadeCount = facades.length;
      result.facadeModule = ids(facades);
      result.legacyCount = legacy.length;
      result.legacyModule = ids(legacy);
      // Similar method names are common in cached Store modules. Resolve the
      // actual client and delivery through the one naturally populated owner,
      // without loading or calling any candidate module. Preserve ambiguity
      // when aliases or a prototype chain produce more than one match.
      var clientMatches = [], deliveryMatches = [];
      if (owners.length === 1) {
        var owner = owners[0].value;
        var ownerDelivery = own(owner, 'delivery');
        clientMatches = clients.filter(function (item) {
          return instanceOf(owner, item.klass);
        });
        deliveryMatches = deliveries.filter(function (item) {
          return instanceOf(ownerDelivery, item.klass);
        });
        result.clientMatchCount = clientMatches.length;
        result.deliveryMatchCount = deliveryMatches.length;
        if (clientMatches.length === 1) {
          result.clientMatchModule = clientMatches[0].id;
          result.clientModule = clientMatches[0].id;
        }
        if (deliveryMatches.length === 1) {
          result.deliveryMatchModule = deliveryMatches[0].id;
          result.deliveryModule = deliveryMatches[0].id;
        }
      }
      if (owners.length) result.flags |= 1;
      if (clients.length) result.flags |= 2;
      if (deliveries.length) result.flags |= 4;
      if (facades.length) result.flags |= 8;
      if (legacy.length) result.flags |= 16;
      if (owners.length === 1 && clientMatches.length === 1 &&
          deliveryMatches.length === 1 && facades.length === 1) {
        result.flags |= 32; // Native owner/client/delivery relationship.
        result.state = 2;  // Native family, action path still unverified.
      } else if (legacy.length === 1 && owners.length === 0) {
        result.state = 3;  // Legacy BGS family, action path unverified.
      } else if (owners.length > 1 || clients.length > 1 ||
          deliveries.length > 1 || facades.length > 1 ||
          legacy.length > 1) {
        result.state = 4;  // Ambiguous; do not choose an adapter.
      } else {
        result.state = 1;  // Valid loader, incomplete cached evidence.
      }
    } catch (_) { result.errors = 1; result.state = 5; }
    return result;
  }
  function line(report) {
    if (!report || report.schema !== 1) return null;
    var names = ['state', 'entryId', 'moduleCount', 'cacheCount',
      'ownerCount', 'ownerModule', 'clientCount', 'clientModule',
      'deliveryCount', 'deliveryModule', 'facadeCount', 'facadeModule',
      'legacyCount', 'legacyModule', 'flags', 'errors'];
    var values = [];
    for (var i = 0; i < names.length; ++i) {
      var value = report[names[i]];
      if (!Number.isInteger(value) || value < 0 ||
          (value > 65535 && value !== UNKNOWN)) return null;
      values.push(value);
    }
    return 'kfcncap1|' + values.join('|');
  }

  // Separate bounded relation record. Raw shape counts remain in kfcncap1;
  // this tells a single diagnostic run whether the live owner matched zero,
  // one, or multiple cached client and delivery classes. No object or text
  // value crosses the ConsoleLog bridge.
  function relationLine(report) {
    if (!report || report.schema !== 1) return null;
    var names = ['entryId', 'moduleCount', 'ownerCount',
      'clientCount', 'clientMatchCount', 'clientMatchModule',
      'deliveryCount', 'deliveryMatchCount', 'deliveryMatchModule',
      'facadeCount', 'state'];
    var values = [];
    for (var i = 0; i < names.length; ++i) {
      var value = report[names[i]];
      if (!Number.isInteger(value) || value < 0 ||
          (value > 65535 && value !== UNKNOWN)) return null;
      values.push(value);
    }
    var output = 'kfcnrel1|' + values.join('|');
    return output.length <= 128 ? output : null;
  }

  // Separate diagnostic for unknown native families. Static factory arity is
  // only a candidate hint: a class can expose the same method shape without
  // being the Store's Profile or Experience factory. The stronger evidence
  // requires naturally populated client objects to be instances of those
  // cached classes. Neither level permits a hook or an Install action.
  function inspectDiscovery(req) {
    var base = inspect(req);
    var result = {
      schema: 2, state: base.state, entryId: base.entryId,
      moduleCount: base.moduleCount, cacheCount: base.cacheCount,
      ownerModule: base.ownerModule, clientModule: base.clientModule,
      deliveryModule: base.deliveryModule, facadeModule: base.facadeModule,
      factoryCount: 0, profileCandidateCount: 0,
      experienceCandidateCount: 0, otherFactoryCount: 0,
      profileFactoryModule: UNKNOWN, experienceFactoryModule: UNKNOWN,
      factoryEvidence: 0, relationshipFlags: base.flags & 32 ? 3 : 0,
      errors: base.errors
    };
    if (base.state === 0 || base.state === 5) return result;
    try {
      var keys = Object.keys(req.c);
      if (keys.length > MAX_CACHE) { result.state = 5; ++result.errors; return result; }
      var profile = [], experience = [], factories = [];
      for (var i = 0; i < keys.length; ++i) {
        var key = keys[i];
        if (!NUMBER_KEY.test(key)) continue;
        var index = Number(key);
        if (index >= req.m.length) continue;
        var module = own(req.c, key);
        if (!module || module.i !== index) continue;
        var klass = own(own(module, 'exports'), 'default');
        if (typeof klass !== 'function') continue;
        var factory = own(klass, 'factory');
        if (typeof factory !== 'function') continue;
        var arity = own(factory, 'length');
        factories.push({id: index, klass: klass});
        if (arity === 1) profile.push(index);
        else if (arity === 2) experience.push(index);
        else ++result.otherFactoryCount;
      }
      result.factoryCount = factories.length;
      result.profileCandidateCount = profile.length;
      result.experienceCandidateCount = experience.length;
      if (base.state !== 2) return result;

      // This path only reads a client state that the Store populated itself.
      // It does not call either factory, await a promise, or load a module.
      var ownerModule = own(req.c, String(base.ownerModule));
      var owner = own(own(ownerModule, 'exports'), 'client');
      var current = own(owner, 'currentExperience');
      var currentProfile = own(current, 'profile');
      var profileInstances = [], experienceInstances = [];
      for (var j = 0; j < factories.length; ++j) {
        if (instanceOf(currentProfile, factories[j].klass))
          profileInstances.push(factories[j].id);
        if (instanceOf(current, factories[j].klass))
          experienceInstances.push(factories[j].id);
      }
      if (profileInstances.length === 1 && experienceInstances.length === 1 &&
          profileInstances[0] !== experienceInstances[0]) {
        result.profileFactoryModule = profileInstances[0];
        result.experienceFactoryModule = experienceInstances[0];
        result.factoryEvidence = 2;
        result.relationshipFlags |= 12;
      } else if (profile.length === 1 && experience.length === 1 &&
                 profile[0] !== experience[0]) {
        result.profileFactoryModule = profile[0];
        result.experienceFactoryModule = experience[0];
        result.factoryEvidence = 1;
      }
    } catch (_) { result.errors = 1; result.state = 5; }
    return result;
  }
  function discoveryLine(report) {
    if (!report || report.schema !== 2) return null;
    var names = ['state', 'entryId', 'moduleCount', 'cacheCount',
      'ownerModule', 'clientModule', 'deliveryModule', 'facadeModule',
      'factoryCount', 'profileCandidateCount', 'experienceCandidateCount',
      'otherFactoryCount', 'profileFactoryModule',
      'experienceFactoryModule', 'factoryEvidence', 'relationshipFlags',
      'errors'];
    var values = [];
    for (var i = 0; i < names.length; ++i) {
      var value = report[names[i]];
      if (!Number.isInteger(value) || value < 0 ||
          (value > 65535 && value !== UNKNOWN)) return null;
      values.push(value);
    }
    return 'kfcndis2|' + values.join('|');
  }
  root.KfcNativeCapabilityClassifier = {
    inspect: inspect, line: line, relationLine: relationLine,
    inspectDiscovery: inspectDiscovery, discoveryLine: discoveryLine
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
