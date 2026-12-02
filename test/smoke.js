// Minimal DOM/HA mocks to smoke-test the card rendering in Node (test only).
'use strict';
class FakeEl {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this.children = [];
    this.style = { setProperty() {} };
    this._classes = new Set();
    this.classList = {
      toggle: (c, f) => { const on = f === undefined ? !this._classes.has(c) : !!f; if (on) this._classes.add(c); else this._classes.delete(c); return on; },
      add: (c) => this._classes.add(c),
      remove: (c) => this._classes.delete(c),
      contains: (c) => this._classes.has(c),
    };
    this._attrs = {};
    this._listeners = {};
    this.innerHTML = '';
    this.textContent = '';
    this.value = '';
    this.hidden = false;
    this.clientWidth = 800;
    this.scrollHeight = 0;
  }
  setAttribute(k, v) { this._attrs[k] = String(v); }
  getAttribute(k) { return this._attrs[k]; }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); }
  removeEventListener() {}
  dispatchEvent(ev) {
    (this._listeners[ev.type] || []).forEach((f) => f.call(this, ev));
    return true;
  }
  focus() {}
  querySelector(sel) { return null; }
  contains(node) { return node === this; }
  get firstElementChild() { return this.children[0] || null; }
  set id(v) { this._id = v; }
  get id() { return this._id; }
  set innerHTML(v) {
    this._html = String(v);
    this._byId = new Map();
    (this._html.match(/id="([^"]+)"/g) || []).forEach((m) => {
      const id = m.slice(4, -1);
      const el = new FakeEl();
      el.id = id;
      this._byId.set(id, el);
    });
  }
  get innerHTML() { return this._html || ''; }
}
class FakeShadowRoot {
  constructor() { this._byId = new Map(); this._html = ''; }
  set innerHTML(v) {
    this._html = String(v);
    this._byId.clear();
    (this._html.match(/id="([^"]+)"/g) || []).forEach((m) => {
      const id = m.slice(4, -1);
      this._byId.set(id, new FakeEl());
    });
  }
  get innerHTML() { return this._html; }
  getElementById(id) { return this._byId.get(id) || null; }
  querySelectorAll() { return []; }
}
class FakeHTMLElement {
  constructor() {
    this._sr = new FakeShadowRoot();
    this.attachShadow = () => this._sr;
    this._listeners = {};
  }
  get shadowRoot() { return this._sr; }
  get isConnected() { return true; }
  connectedCallback() {}
  disconnectedCallback() {}
  addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); }
  removeEventListener() {}
  dispatchEvent(ev) {
    (this._listeners[ev.type] || []).forEach((f) => f.call(this, ev));
    return true;
  }
  setAttribute() {}
}
const defined = {};
global.customElements = {
  define(name, cls) { defined[name] = cls; },
  get(name) { return defined[name]; },
  whenDefined(name) { return new Promise((res) => setTimeout(res, 100)); },
};
global.HTMLElement = FakeHTMLElement;
global.CustomEvent = class CustomEvent { constructor(t, o) { this.type = t; Object.assign(this, o); } };
global.ResizeObserver = class { observe() {} disconnect() {} };
global.requestAnimationFrame = (f) => setTimeout(f, 0);
global.window = globalThis;
global.document = {
  createElement: (t) => (defined[t] ? new defined[t]() : new FakeEl(t)),
  querySelector: () => null,
  head: new FakeEl('head'),
};
// ha-card / ha-icon are referenced from the card template; define dummies
['ha-card', 'ha-icon'].forEach((t) => {
  if (!defined[t]) defined[t] = class extends FakeHTMLElement {};
});

// ---- the card under test ----
require('../dist/glass-light-card.js');

const Card = defined['glass-light-card'];
const results = [];
function check(name, ok) {
  results.push([name, !!ok]);
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name);
}

function makeCard(attrs, cfg) {
  const calls = [];
  const hass = {
    states: {
      'light.test': {
        entity_id: 'light.test',
        state: attrs && attrs.state !== undefined ? attrs.state : 'on',
        attributes: Object.assign({ friendly_name: 'Test light' }, attrs && attrs.attributes),
      },
    },
    callService(domain, service, data) { calls.push({ domain, service, data }); },
  };
  const card = new Card();
  card.setConfig(Object.assign({
    entity: 'light.test',
    show_temperature: false,
    show_colors: false,
    show_members: false,
  }, cfg));
  card.hass = hass;
  return { card, calls };
}

// ---- plain light ----
{
  const { card, calls } = makeCard({ state: 'on', attributes: { friendly_name: 'Test light', icon: 'mdi:lightbulb-on' } });
  const html = card.shadowRoot.innerHTML;
  check('renders header, toggle and body', html.includes('id="root"') && html.includes('id="hd"') && html.includes('id="tgl"') && html.includes('id="body"'));
  check('header shows friendly name', card.shadowRoot.getElementById('nm').textContent === 'Test light');
  check('toggle shows On', card.shadowRoot.getElementById('tglL').textContent === 'On');
  check('getCardSize is 3', card.getCardSize() === 3);
  const go = card.getGridOptions();
  check('getGridOptions is 6-col auto rows', go && go.columns === 6 && go.rows === 'auto' && go.min_columns === 4 && go.min_rows === 2);

  // toggle button fires light.toggle
  card.shadowRoot.getElementById('tgl').dispatchEvent({ type: 'click', stopPropagation() {} });
  check('toggle button calls light.toggle', calls.length === 1 && calls[0].domain === 'light' && calls[0].service === 'toggle' && calls[0].data.entity_id === 'light.test');

  // header expands the card
  const root = card.shadowRoot.getElementById('root');
  const body = card.shadowRoot.getElementById('body');
  card.shadowRoot.getElementById('hd').dispatchEvent({ type: 'click' });
  check('header click expands the card', root.classList.contains('open') && body.style.opacity === '1');
  card.shadowRoot.getElementById('hd').dispatchEvent({ type: 'click' });
  check('header click again collapses the card', !root.classList.contains('open') && body.style.opacity === '0');
}

// ---- color-temperature light ----
{
  const { card } = makeCard({
    state: 'on',
    attributes: {
      friendly_name: 'Temp light',
      supported_color_modes: ['color_temp'],
      min_color_temp_kelvin: 2000,
      max_color_temp_kelvin: 6500,
      color_temp_kelvin: 4000,
    },
  }, { show_temperature: true });
  const html = card.shadowRoot.innerHTML;
  check('color-temp light renders the temperature track', html.includes('id="ct"') && html.includes('White temperature'));
  const thumb = card.shadowRoot.getElementById('ctth');
  check('temperature thumb is positioned from the state', typeof thumb.style.left === 'string' && thumb.style.left.endsWith('%'));
}

// ---- plain (non-glass) card ----
{
  const { card } = makeCard({ state: 'off', attributes: { friendly_name: 'Off light' } }, { glass: false });
  check('glass:false renders the plain variant', card.shadowRoot.innerHTML.includes('glass plain'));
  check('off state shows Off', card.shadowRoot.getElementById('tglL').textContent === 'Off');
}

// ---- missing entity ----
{
  const card = new Card();
  card.setConfig({ entity: 'light.does_not_exist', show_temperature: false, show_colors: false, show_members: false });
  card.hass = { states: {}, callService() {} };
  check('missing entity renders the not-found message', card.shadowRoot.innerHTML.includes('Entity not found'));
}

// ---- config errors ----
{
  const throwsFor = (cfg) => {
    try { new Card().setConfig(cfg); } catch (e) { return e.message === 'entity is required'; }
    return false;
  };
  check('setConfig throws without a config', throwsFor(undefined));
  check('setConfig throws without an entity', throwsFor({}));
  check('setConfig throws on an empty entity', throwsFor({ entity: '' }));
}

// ---- card picker ----
{
  const entry = (window.customCards || []).find((c) => c.type === 'glass-light-card');
  check('registers in window.customCards', entry && entry.name === 'Glass Light Card' && entry.preview === true);
  check('getStubConfig picks a light', Card.getStubConfig({ states: { 'switch.a': {}, 'light.b': {} } }).entity === 'light.b');
}

// ---- visual editor ----
{
  const editor = Card.getConfigElement();
  const events = [];
  editor.addEventListener('config-changed', (e) => events.push(e));
  editor.setConfig({ type: 'custom:glass-light-card', entity: 'light.a', exclude: ['light.x'] });
  editor.hass = { states: { 'light.a': { attributes: { friendly_name: '<A>' } }, 'light.b': { attributes: {} }, 'switch.c': { attributes: {} } } };
  const $ = (k) => editor.shadowRoot.getElementById('f_' + k);
  const change = (k, prop, value) => { $(k)[prop] = value; $(k).dispatchEvent({ type: 'change' }); return events[events.length - 1].detail.config; };
  check('getConfigElement returns the editor', editor instanceof defined['glass-light-card-editor']);
  check('editor lists only lights, escaped', $('entity').innerHTML.includes('light.b') && !$('entity').innerHTML.includes('switch.c') && $('entity').innerHTML.includes('&lt;A&gt;'));
  check('editor shows defaults', $('show_colors').checked === true && $('default_expanded').checked === false);
  let cfg = change('entity', 'value', 'light.b');
  check('editor keeps type and YAML-only keys', cfg.entity === 'light.b' && cfg.type === 'custom:glass-light-card' && cfg.exclude[0] === 'light.x');
  check('config-changed bubbles out of the shadow DOM', events[0].bubbles === true && events[0].composed === true);
  check('editor stores a non-default option', change('show_colors', 'checked', false).show_colors === false);
  check('editor drops an option set back to default', !('show_colors' in change('show_colors', 'checked', true)));
  check('editor stores numbers as numbers', change('border_radius', 'value', '12').border_radius === 12);
  check('editor drops an emptied field', !('border_radius' in change('border_radius', 'value', '')));
}

const failed = results.filter(([, ok]) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
