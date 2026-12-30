/* Read-only diagnostic for the synthetic Store detail CTA. The OTA loader
 * shape may be used without an active-HBC byte digest because this probe
 * cannot arm installation, carry a capability, or request a package. */
(function (root) {
  'use strict';
  var slot = '__kfcStoreInstallCtaProbeV1';
  if (!root || root[slot]) return;
  var detailId = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]00-4b4643444554$/;
  var componentId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-001-en-GB$/;
  var labels = ['Install setup', 'View sign-in code', 'Install', 'Queued',
    'Downloading', 'Installed', 'Check installation', 'Install failed',
    'Install unavailable'];
  var state = 'idle';
  var table = null;
  var priorFactory = null;
  var factoryShim = null;
  var content = null;
  var priorType = null;
  var typeShim = null;
  var renders = 0;
  var presses = 0;
  var rejected = 0;
  var errors = 0;
  var rendered = Object.create(null);
  var currentView = '';
  var renderGeneration = 0;

  function bump(value) { return value < 65535 ? value + 1 : value; }
  function own(object, key) {
    return Reflect.apply(Object.prototype.hasOwnProperty, object, [key]);
  }
  function confirmation(id) { return id.slice(0, 24) + '4b4643494e53'; }
  function eligible(view) {
    if (!view || typeof view.id !== 'string' || !detailId.test(view.id) ||
        !Array.isArray(view.children) || view.children.length > 80) return false;
    var link = 'EMS_VIEW:' + confirmation(view.id);
    var count = 0;
    for (var i = 0; i < view.children.length; ++i) {
      var node = view.children[i];
      if (!node || node.name !== 'KFC install-cta') continue;
      if (typeof node.id !== 'string' || !componentId.test(node.id) ||
          node.componentType !== 'SIMPLE-TEXT' || !node.attributes ||
          node.attributes.link !== link ||
          node.attributes.isButton !== true ||
          node.attributes.isFocusable !== true ||
          labels.indexOf(node.attributes.text) === -1) return false;
      ++count;
    }
    return count === 1;
  }
  function emit(kind, id) {
    if (!root.console || typeof root.console.warn !== 'function') return;
    try { root.console.warn('kfcsp1|' + kind + '|' + id); }
    catch (_) { errors = bump(errors); }
  }
  function copy(object) {
    var result = {};
    var keys = Object.keys(object);
    for (var i = 0; i < keys.length; ++i) result[keys[i]] = object[keys[i]];
    return result;
  }
  function decorate(exports) {
    var candidate = exports && exports.default;
    var descriptor = candidate && Object.getOwnPropertyDescriptor(candidate, 'type');
    if (!descriptor || !descriptor.writable ||
        typeof descriptor.value !== 'function') {
      state = 'unsupported_export';
      return;
    }
    var original = descriptor.value;
    var next = function (props) {
      renderGeneration = (renderGeneration + 1) >>> 0;
      var generation = renderGeneration;
      currentView = '';
      if (state === 'ready') {
        if (props && typeof props === 'object' &&
            typeof props.onAction === 'function' && eligible(props.model)) {
          var id = props.model.id;
          currentView = id;
          if (!own(rendered, id)) {
            rendered[id] = true;
            renders = bump(renders);
            emit('r', id);
          }
          var effective = copy(props);
          var originalAction = props.onAction;
          effective.onAction = function (selectedActions) {
            if (state === 'ready' && generation === renderGeneration &&
                currentView === id && Array.isArray(selectedActions) &&
                selectedActions.length === 1 && selectedActions[0] &&
                selectedActions[0].type === 'NAVIGATE' &&
                selectedActions[0].targetType === 'EMS_VIEW' &&
                selectedActions[0].target === confirmation(id)) {
              presses = bump(presses);
              emit('p', id);
            } else rejected = bump(rejected);
            return Reflect.apply(originalAction, this, arguments);
          };
          var args = Reflect.apply(Array.prototype.slice, arguments, []);
          args[0] = effective;
          return Reflect.apply(original, this, args);
        }
      }
      return Reflect.apply(original, this, arguments);
    };
    try {
      candidate.type = next;
      if (candidate.type !== next) throw new Error('readonly');
      content = candidate;
      priorType = original;
      typeShim = next;
      state = 'ready';
    } catch (_) {
      try { if (candidate.type === next) candidate.type = original; } catch (_) {}
      state = 'unsupported_export';
    }
  }
  function armVisualOnly() {
    if (state !== 'idle' || !root.Reflect ||
        typeof root.Reflect.apply !== 'function') return false;
    state = 'armed';
    return true;
  }
  function captureVisualLoader(req) {
    if (state !== 'armed' || typeof req !== 'function' || req.s !== 606 ||
        !Array.isArray(req.m) || req.m.length !== 1774 ||
        typeof req.m[606] !== 'function' ||
        typeof req.m[189] !== 'function' || !req.c ||
        !req.c[606] || req.c[606].i !== 606) return false;
    if (own(req.c, 189)) {
      var cachedScene = req.c[189];
      if (!cachedScene || cachedScene.i !== 189) return false;
      state = 'captured';
      decorate(cachedScene.exports);
      return state === 'ready';
    }
    table = req.m;
    priorFactory = table[189];
    factoryShim = function (module, exports, innerRequire) {
      if (table[189] === factoryShim) table[189] = priorFactory;
      var result = Reflect.apply(priorFactory, this,
        [module, exports, innerRequire]);
      if (state === 'captured')
        decorate(module && module.exports);
      return result;
    };
    try {
      table[189] = factoryShim;
      state = table[189] === factoryShim ? 'captured' : 'unsupported_table';
      return state === 'captured';
    } catch (_) { state = 'unsupported_table'; return false; }
  }
  function finishBundle() { if (state === 'armed') state = 'entry_missed'; }
  function uninstall() {
    if (table && factoryShim && table[189] === factoryShim)
      try { table[189] = priorFactory; } catch (_) { errors = bump(errors); }
    if (content && typeShim && content.type === typeShim)
      try { content.type = priorType; } catch (_) { errors = bump(errors); }
    state = 'stopped';
    currentView = '';
  }
  function status() {
    return {state: state, renders: renders, presses: presses,
      rejected: rejected, errors: errors};
  }
  root[slot] = {armVisualOnly: armVisualOnly,
    captureVisualLoader: captureVisualLoader,
    finishBundle: finishBundle, uninstall: uninstall, status: status};
})(typeof globalThis !== 'undefined' ? globalThis : this);
