/*!
 * Glass Light Card for Home Assistant
 * Liquid glass light card in the Casa Futura style. A compact header
 * (icon, name, state) takes one third of the card; a big toggle button
 * takes the other two thirds. Clicking the header expands the full
 * controls (white temperature, colors, group members) below.
 *
 * Config:
 *   type: custom:glass-light-card
 *   entity: light.living_room
 *   name: ''                     (optional, default: friendly name)
 *   icon: ''                     (optional, default: entity icon)
 *   show_temperature: true
 *   show_colors: true
 *   show_members: true
 *   exclude: []                  (member entity ids or a regex string)
 *   colors: null                 (optional swatch list; [r,g,b] or "#rrggbb")
 *   default_expanded: false
 *   glass: true
 *   border_radius: 28
 *   text_color: null
 *   min_height: 0
 *   font: space_grotesk | theme | custom
 *   font_family: ''
 *
 * Released under the MIT License.
 */
(function () {
  'use strict';
  if (customElements.get('glass-light-card')) return;

  /* helpers */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { var n = parseFloat(v); return isNaN(n) ? null : n; }
  function st(hass, id) { return hass && hass.states && id ? hass.states[id] : undefined; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rgb(v, fb) {
    if (Array.isArray(v) && v.length >= 3) return v.slice(0, 3).map(function (x) { return clamp(Math.round(+x || 0), 0, 255); }).join(',');
    if (typeof v === 'string') {
      var s = v.trim(), m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
      if (m) {
        var h = m[1].length === 3 ? m[1].replace(/(.)/g, '$1$1') : m[1];
        return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }).join(',');
      }
      m = /^(?:rgba?\()?\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})/i.exec(s);
      if (m) return [m[1], m[2], m[3]].map(function (x) { return clamp(+x, 0, 255); }).join(',');
    }
    return fb;
  }
  function rgbArr(s) { return String(s).split(',').map(Number); }
  function stateText(hass, s) {
    if (!s) return '';
    if (hass && hass.formatEntityState) { try { return hass.formatEntityState(s); } catch (e) { /* ignore */ } }
    return s.state + (s.attributes.unit_of_measurement ? ' ' + s.attributes.unit_of_measurement : '');
  }
  function hsToRgb(h, s) {
    s /= 100; var c = s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = 1 - c, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  // approximate color of a white light at this temperature in kelvin
  function kToRgb(k) {
    var t = k / 100, r, g, b;
    if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
    else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255; }
    return [r, g, b].map(function (v) { return clamp(Math.round(v), 0, 255); });
  }
  function haptic(node, kind) {
    node.dispatchEvent(new CustomEvent('haptic', { detail: kind || 'light', bubbles: true, composed: true }));
  }
  // a track you drag on: live feedback while dragging, onChange when the finger lifts
  function slider(node, track, onInput, onChange) {
    var dragging = false;
    track.style.touchAction = 'none';
    function val(e) {
      var r = track.getBoundingClientRect();
      return clamp((e.clientX - r.left) / r.width, 0, 1);
    }
    track.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      dragging = true;
      try { track.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      onInput(val(e)); e.preventDefault();
    });
    track.addEventListener('pointermove', function (e) { if (dragging) onInput(val(e)); });
    track.addEventListener('pointerup', function (e) {
      if (!dragging) return;
      dragging = false;
      try { track.releasePointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      haptic(node); onChange(val(e));
    });
    track.addEventListener('pointercancel', function () { dragging = false; });
    return { busy: function () { return dragging; } };
  }

  var ACC = { amber: '255,198,92', red: '255,107,125', green: '92,242,166', cyan: '95,243,255' };
  var SWATCH = [[0, 90], [22, 95], [42, 90], [60, 85], [120, 70], [175, 80], [205, 85], [240, 75], [275, 70], [315, 70]];
  var FONT_URL = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&display=swap';
  function loadFont() {
    if (document.querySelector('link[data-glc-font]') || document.querySelector('link[href*="family=Space+Grotesk"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONT_URL; l.setAttribute('data-glc-font', '');
    document.head.appendChild(l);
  }
  function fontOf(c) {
    if (c.font === 'theme') return 'var(--ha-font-family-body, Roboto, sans-serif)';
    if (c.font === 'custom' && c.font_family) return c.font_family + ', system-ui, sans-serif';
    loadFont();
    return "'Space Grotesk', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  }

  /* stylesheet */

  var CSS =
    ':host{display:block;height:100%}*{box-sizing:border-box}' +
    'button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;outline:none;-webkit-tap-highlight-color:transparent}' +
    'ha-icon{display:inline-flex;align-items:center;justify-content:center;--mdc-icon-size:var(--ic,24px);width:var(--ic,24px);height:var(--ic,24px);flex:none}' +
    '.glass{position:relative;isolation:isolate;height:100%;box-sizing:border-box;border-radius:var(--cf-radius,28px);color:rgb(var(--cf-text,238,244,255));font-family:var(--cf-font);' +
    '  background:linear-gradient(155deg,rgba(255,255,255,.13) 0%,rgba(255,255,255,.05) 34%,rgba(255,255,255,.02) 60%,rgba(255,255,255,.085) 100%);' +
    '  -webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);border:1px solid rgba(255,255,255,.15);' +
    '  box-shadow:inset 0 1px 0 rgba(255,255,255,.32),inset 0 -1px 0 rgba(255,255,255,.05),0 24px 64px rgba(0,0,0,.45);' +
    '  -webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}' +
    '.glass::before{content:"";position:absolute;top:0;left:0;right:0;bottom:0;border-radius:inherit;pointer-events:none;z-index:-1;' +
    '  background:radial-gradient(130% 75% at 0% -15%,rgba(255,255,255,.18),transparent 42%)}' +
    '.glass.plain{background:var(--ha-card-background,var(--card-background-color));-webkit-backdrop-filter:none;backdrop-filter:none;' +
    '  border:1px solid var(--divider-color,rgba(255,255,255,.12));box-shadow:var(--ha-card-box-shadow,none);color:var(--primary-text-color)}' +
    '.glass.plain::before{display:none}' +
    '.pc{display:flex;flex-direction:column;height:100%;min-height:0;padding:0}' +
    '.open .pc{height:auto}' +
    '.hd{flex:0 0 32%;display:flex;align-items:center;gap:12px;padding:11px 16px 7px;cursor:pointer}' +
    '.orb{--ic:22px;width:38px;height:38px;border-radius:14px;flex:none;display:flex;align-items:center;justify-content:center;color:rgba(var(--cf-text),.7);' +
    '  background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.13);transition:all .35s}' +
    '.orb.on{color:rgb(var(--a));background:radial-gradient(circle at 50% 30%,rgba(var(--a),.42),rgba(var(--a),.1) 72%);border-color:rgba(var(--a),.55);box-shadow:0 0 30px rgba(var(--a),.35)}' +
    '.hd .tx{flex:1;min-width:0}.hd .t{font-size:19px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.hd .s{font-size:12px;opacity:.6;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.chev{--ic:17px;width:34px;height:34px;border-radius:12px;flex:none;display:flex;align-items:center;justify-content:center;' +
    '  color:rgba(var(--cf-text),.65);background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);transition:all .3s}' +
    '.chev:hover{color:rgb(var(--cf-text))}' +
    '.chev ha-icon{transition:transform .35s}' +
    '.open .chev ha-icon{transform:rotate(180deg)}' +
    '.main{flex:1 1 auto;display:flex;padding:0 16px 14px}' +
    '.tgl{--ic:28px;flex:1;display:flex;align-items:center;justify-content:center;gap:12px;border-radius:20px;font-size:20px;font-weight:500;letter-spacing:.02em;' +
    '  background:linear-gradient(160deg,rgba(255,255,255,.12),rgba(255,255,255,.035));border:1px solid rgba(255,255,255,.14);' +
    '  box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 12px 28px rgba(0,0,0,.35);transition:all .3s;cursor:pointer}' +
    '.tgl:active{transform:scale(.97)}' +
    '.tgl.on{background:linear-gradient(160deg,rgba(var(--a),.5),rgba(var(--a),.18));border-color:rgba(var(--a),.75);' +
    '  box-shadow:0 0 34px rgba(var(--a),.4),inset 0 1px 0 rgba(255,255,255,.25);color:#fff}' +
    '.body{max-height:0;overflow:hidden;opacity:0;margin:0 16px;padding:0;transition:max-height .5s cubic-bezier(.3,.9,.3,1),opacity .35s,margin-top .45s}' +
    '.open .body{margin-top:2px}' +
    '.body .inner{padding:12px 0 18px}' +
    '.trk{position:relative;height:46px;border-radius:18px;border:1px solid rgba(255,255,255,.16);box-shadow:inset 0 2px 8px rgba(0,0,0,.35);cursor:ew-resize;overflow:hidden}' +
    '.trk .thumb{position:absolute;top:50%;left:50%;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;' +
    '  background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.5),0 0 0 3px rgba(255,255,255,.25)}' +
    '.lbl{font-size:12px;letter-spacing:.2em;text-transform:uppercase;opacity:.5;margin:16px 2px 10px}' +
    '.lbl:first-child{margin-top:0}' +
    '.sw{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}' +
    '.sw button{height:46px;border-radius:15px;border:2px solid rgba(255,255,255,.18);' +
    '  box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 8px 18px rgba(0,0,0,.3);transition:transform .1s}' +
    '.sw button:active{transform:scale(.92)}' +
    '.row{display:flex;align-items:center;gap:12px;padding:10px 16px;border-radius:20px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.08);margin-bottom:8px}' +
    '.row .k{flex:1;opacity:.75;font-size:15px;display:flex;align-items:center;gap:10px;--ic:20px;min-width:0}' +
    '.row .k span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.row .v{font-size:14px;font-weight:500;text-align:right;opacity:.6;flex:none}' +
    '.tg{--a:255,198,92;position:relative;width:60px;height:34px;border-radius:999px;flex:none;background:rgba(255,255,255,.10);' +
    '  border:1px solid rgba(255,255,255,.16);box-shadow:inset 0 2px 8px rgba(0,0,0,.4);transition:all .3s}' +
    '.tg::after{content:"";position:absolute;top:3px;left:3px;width:26px;height:26px;border-radius:50%;background:linear-gradient(180deg,#fff,#cdd7e6);' +
    '  box-shadow:0 4px 12px rgba(0,0,0,.45);transition:transform .35s cubic-bezier(.3,1.5,.5,1)}' +
    '.tg.on{background:linear-gradient(90deg,rgba(var(--a),.85),rgba(var(--a),.5));border-color:rgba(var(--a),.85);box-shadow:0 0 24px rgba(var(--a),.45)}' +
    '.tg.on::after{transform:translateX(25px)}' +
    '.miss{opacity:.6;padding:14px 20px 22px}';

  var DEF = {
    entity: null, name: '', icon: '',
    show_temperature: true, show_colors: true, show_members: true,
    exclude: [], colors: null, default_expanded: false,
    glass: true, border_radius: 28, text_color: null, min_height: 0,
    font: 'space_grotesk', font_family: ''
  };

  /* visual editor: native controls only, since ha-* elements are not a stable API */

  var FIELDS = [
    { key: 'entity', label: 'Entity', type: 'select' },
    { key: 'name', label: 'Name', type: 'text' },
    { key: 'icon', label: 'Icon (e.g. mdi:lightbulb)', type: 'text' },
    { key: 'show_temperature', label: 'Show white temperature', type: 'checkbox' },
    { key: 'show_colors', label: 'Show colors', type: 'checkbox' },
    { key: 'show_members', label: 'Show group members', type: 'checkbox' },
    { key: 'default_expanded', label: 'Expanded by default', type: 'checkbox' },
    { key: 'glass', label: 'Glass style', type: 'checkbox' },
    { key: 'border_radius', label: 'Border radius (px)', type: 'number' },
    { key: 'min_height', label: 'Minimum height (px)', type: 'number' },
    { key: 'text_color', label: 'Text color (#rrggbb)', type: 'text' },
    { key: 'font', label: 'Font', type: 'select' },
    { key: 'font_family', label: 'Custom font family', type: 'text' }
  ];
  var FONTS = ['space_grotesk', 'theme', 'custom'];
  var EDITOR_CSS =
    ':host{display:block}label{display:flex;flex-direction:column;gap:4px;margin:0 0 12px;font-size:14px;color:var(--primary-text-color)}' +
    'label.check{flex-direction:row;align-items:center;gap:8px}' +
    'input:not([type=checkbox]),select{box-sizing:border-box;width:100%;padding:8px;font:inherit;color:var(--primary-text-color);' +
    '  background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:6px}';

  function options(values, selected) {
    return values.map(function (v) {
      return '<option value="' + esc(v.value) + '"' + (v.value === selected ? ' selected' : '') + '>' + esc(v.label) + '</option>';
    }).join('');
  }

  class GlassLightCardEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: 'open' }); }
    setConfig(c) {
      this._config = Object.assign({}, c);
      if (!this._built) this._build();
      this._sync();
    }
    set hass(h) {
      this._hass = h;
      if (this._built) this._syncEntities();
    }
    _$(id) { return this.shadowRoot.getElementById(id); }
    _build() {
      var self = this;
      this.shadowRoot.innerHTML = '<style>' + EDITOR_CSS + '</style>' + FIELDS.map(function (f) {
        var id = 'f_' + f.key;
        if (f.type === 'checkbox') return '<label class="check"><input type="checkbox" id="' + id + '"><span>' + f.label + '</span></label>';
        return '<label><span>' + f.label + '</span>' +
          (f.type === 'select' ? '<select id="' + id + '"></select>' : '<input type="' + f.type + '" id="' + id + '">') + '</label>';
      }).join('');
      FIELDS.forEach(function (f) {
        var el = self._$('f_' + f.key);
        el.addEventListener('change', function () { self._changed(f, el); });
      });
      this._built = true;
    }
    _syncEntities() {
      var states = (this._hass && this._hass.states) || {};
      var current = (this._config && this._config.entity) || '';
      var list = Object.keys(states).filter(function (e) { return e.indexOf('light.') === 0; }).sort();
      if (list.indexOf(current) < 0) list.unshift(current);
      var items = list.map(function (e) {
        var name = ((states[e] || {}).attributes || {}).friendly_name;
        return { value: e, label: !e ? 'Select a light' : name ? name + ' (' + e + ')' : e };
      });
      // hass changes constantly; only redraw when the list itself changed
      var html = options(items, current);
      if (html === this._entityHtml) return;
      this._entityHtml = html;
      this._$('f_entity').innerHTML = html;
      this._$('f_entity').value = current;
    }
    _sync() {
      var self = this, c = this._config;
      this._syncEntities();
      this._$('f_font').innerHTML = options(FONTS.map(function (v) { return { value: v, label: v }; }), c.font || DEF.font);
      FIELDS.forEach(function (f) {
        var el = self._$('f_' + f.key);
        var v = c[f.key] === undefined || c[f.key] === null ? DEF[f.key] : c[f.key];
        if (f.type === 'checkbox') el.checked = v !== false;
        else el.value = v === null ? '' : String(v);
      });
    }
    _changed(f, el) {
      var config = Object.assign({}, this._config);
      var v = f.type === 'checkbox' ? !!el.checked : f.type === 'number' ? num(el.value) : String(el.value).trim();
      if (v === '' || v === null || v === DEF[f.key]) delete config[f.key];
      else config[f.key] = v;
      this._config = config;
      this.dispatchEvent(new CustomEvent('config-changed', { bubbles: true, composed: true, detail: { config: config } }));
    }
  }
  if (!customElements.get('glass-light-card-editor')) customElements.define('glass-light-card-editor', GlassLightCardEditor);

  /* card */

  class GlassLightCard extends HTMLElement {
    static getConfigElement() { return document.createElement('glass-light-card-editor'); }
    static getStubConfig(hass) {
      var ids = Object.keys((hass && hass.states) || {});
      return { entity: ids.filter(function (e) { return e.indexOf('light.') === 0; })[0] || '' };
    }
    constructor() { super(); this.attachShadow({ mode: 'open' }); }
    setConfig(c) {
      if (!c || !c.entity) throw new Error('entity is required');
      this._config = Object.assign({}, DEF, c);
      this._expanded = !!c.default_expanded;
      this._built = false; this._key = null;
      if (this._hass) this._build();
    }
    getCardSize() { return 3; }
    getGridOptions() { return { columns: 6, rows: 'auto', min_columns: 4, min_rows: 2 }; }
    set hass(h) {
      var old = this._hass, c = this._config; this._hass = h;
      if (!c) return;
      var s = st(h, c.entity), a = (s && s.attributes) || {};
      var key = s ? JSON.stringify([a.supported_color_modes, a.min_color_temp_kelvin, a.max_color_temp_kelvin, this._members(s)]) : '';
      if (!this._built || key !== this._key) { this._key = key; this._build(); return; }
      var ids = [c.entity].concat(this._members(s));
      for (var i = 0; i < ids.length; i++) if (!old || old.states[ids[i]] !== h.states[ids[i]]) { this._update(); return; }
    }
    _members(s) {
      var c = this._config, ex = c.exclude, re = null;
      if (c.show_members === false || !s || !Array.isArray(s.attributes.entity_id)) return [];
      if (typeof ex === 'string' && ex) { try { re = new RegExp(ex); } catch (e) { re = null; } }
      var list = Array.isArray(ex) ? ex : [];
      return s.attributes.entity_id.filter(function (e) { return e !== c.entity && list.indexOf(e) < 0 && !(re && re.test(e)); });
    }
    _call(service, data, entity) {
      var p = service.split('.');
      this._hass.callService(p[0], p[1], Object.assign({ entity_id: entity || this._config.entity }, data));
    }
    _$(id) { return this.shadowRoot.getElementById(id); }
    _applyLook(el, c) {
      el.style.setProperty('--cf-font', fontOf(c));
      el.style.setProperty('--cf-radius', clamp(num(c.border_radius) == null ? 28 : num(c.border_radius), 0, 64) + 'px');
      el.style.setProperty('--cf-text', rgb(c.text_color, '238,244,255'));
      el.style.setProperty('--a', ACC.amber);
    }
    _setExpand(v) {
      this._expanded = !!v;
      var root = this._$('root'), b = this._$('body');
      if (!b) { this._expanded = false; return; }
      if (root) root.classList.toggle('open', this._expanded);
      b.style.maxHeight = this._expanded ? b.scrollHeight + 'px' : '0px';
      b.style.opacity = this._expanded ? '1' : '0';
    }
    _build() {
      var c = this._config, h = this._hass, self = this;
      var s = st(h, c.entity), a = (s && s.attributes) || {};
      var modes = a.supported_color_modes || ['onoff'];
      var temp = c.show_temperature !== false && modes.indexOf('color_temp') >= 0;
      var col = c.show_colors !== false && modes.some(function (m) { return ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'].indexOf(m) >= 0; });
      var members = this._members(s);
      var minK = a.min_color_temp_kelvin || 2000, maxK = a.max_color_temp_kelvin || 6500;
      var ctGrad = 'linear-gradient(90deg,' + [minK, (minK + maxK) / 2, maxK].map(function (k) { return 'rgb(' + kToRgb(k).join(',') + ')'; }).join(',') + ')';
      var sw = Array.isArray(c.colors) && c.colors.length ? c.colors.map(function (x) { return { rgb: rgb(x, null) }; }).filter(function (x) { return x.rgb; })
        : (modes.indexOf('color_temp') >= 0 ? [{ k: 2700 }, { k: 4000 }] : []).concat(SWATCH.map(function (x) { return { hs: x }; }));

      var bodyInner = '';
      if (temp) bodyInner += '<div class="lbl">White temperature</div><div class="trk" id="ct" style="background:' + ctGrad + '"><div class="thumb" id="ctth"></div></div>';
      if (col) bodyInner += '<div class="lbl">Colors</div><div class="sw" id="sw">' + sw.map(function (x, i) {
        var colr = x.k ? kToRgb(x.k).join(',') : x.hs ? hsToRgb(x.hs[0], x.hs[1]).join(',') : x.rgb;
        return '<button data-i="' + i + '" style="background:rgb(' + colr + ')"></button>';
      }).join('') + '</div>';
      if (members.length) bodyInner += '<div class="lbl">Lights in the group</div><div id="mem">' + members.map(function (e) {
        return '<div class="row" data-e="' + esc(e) + '"><div class="k"><ha-icon icon="mdi:lightbulb-outline"></ha-icon><span>' + esc(((st(h, e) || {}).attributes || {}).friendly_name || e) + '</span></div><div class="v" style="font-size:14px;opacity:.6"></div><button class="tg" aria-label="toggle"></button></div>';
      }).join('') + '</div>';

      this.shadowRoot.innerHTML = '<style>' + CSS + '</style>' +
        '<ha-card class="glass' + (c.glass === false ? ' plain' : '') + '" id="root"' + (num(c.min_height) ? ' style="min-height:' + num(c.min_height) + 'px"' : '') + '>' +
        '<div class="pc">' +
          '<div class="hd" id="hd">' +
            '<div class="orb" id="orb"><ha-icon id="hic" icon="' + esc(c.icon || 'mdi:lightbulb') + '"></ha-icon></div>' +
            '<div class="tx"><div class="t" id="nm"></div><div class="s" id="st"></div></div>' +
            '<button class="chev" id="chev" aria-label="expand"><ha-icon icon="mdi:chevron-down"></ha-icon></button>' +
          '</div>' +
          '<div class="main"><button class="tgl" id="tgl"><ha-icon icon="mdi:power"></ha-icon><span id="tglL"></span></button></div>' +
          (!s ? '<div class="miss">Entity not found: ' + esc(c.entity) + '</div>' :
            '<div class="body" id="body"><div class="inner">' + bodyInner + '</div></div>') +
        '</div>' +
        '</ha-card>';

      var root = this._$('root');
      this._applyLook(root, c);
      this._built = true;
      this._setExpand(this._expanded);

      if (!s) { this._$('nm').textContent = c.name || c.entity; this._$('st').textContent = ''; return; }

      this._$('hd').addEventListener('click', function () { self._setExpand(!self._expanded); });
      this._$('chev').addEventListener('click', function (e) { e.stopPropagation(); self._setExpand(!self._expanded); });
      this._$('tgl').addEventListener('click', function (e) { e.stopPropagation(); haptic(self); self._call('light.toggle', {}); });

      if (temp) {
        this._ctDrag = slider(this, this._$('ct'), function (p) { self._$('ctth').style.left = (p * 100) + '%'; }, function (p) {
          self._call('light.turn_on', { color_temp_kelvin: Math.round(minK + p * (maxK - minK)) });
        });
      }
      Array.prototype.forEach.call(this.shadowRoot.querySelectorAll('#sw button'), function (b) {
        b.addEventListener('click', function () {
          var x = sw[+b.getAttribute('data-i')]; haptic(self);
          if (x.k) self._call('light.turn_on', { color_temp_kelvin: x.k });
          else if (x.hs) self._call('light.turn_on', { hs_color: x.hs });
          else self._call('light.turn_on', { rgb_color: rgbArr(x.rgb) });
        });
      });
      Array.prototype.forEach.call(this.shadowRoot.querySelectorAll('#mem .row'), function (r) {
        r.querySelector('.tg').addEventListener('click', function (e) {
          e.stopPropagation(); haptic(self); self._call('light.toggle', {}, r.getAttribute('data-e'));
        });
      });
      this._update();
    }
    _update() {
      var c = this._config, h = this._hass, s = st(h, c.entity), self = this;
      if (!s) return;
      var on = s.state === 'on', a = s.attributes;
      var root = this._$('root');
      var acc = on && a.rgb_color && a.color_mode !== 'color_temp' ? rgb(a.rgb_color, ACC.amber) : ACC.amber;
      root.style.setProperty('--a', acc);
      this._$('nm').textContent = c.name || a.friendly_name || c.entity;
      this._$('st').textContent = stateText(h, s);
      this._$('orb').classList.toggle('on', on);
      this._$('hic').setAttribute('icon', c.icon || a.icon || (on ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline'));
      var tgl = this._$('tgl');
      tgl.classList.toggle('on', on);
      this._$('tglL').textContent = on ? 'On' : 'Off';
      var ctth = this._$('ctth');
      if (ctth) {
        var minK = a.min_color_temp_kelvin || 2000, maxK = a.max_color_temp_kelvin || 6500;
        var k = a.color_temp_kelvin || (minK + maxK) / 2;
        ctth.style.left = clamp((k - minK) / (maxK - minK) * 100, 0, 100) + '%';
      }
      Array.prototype.forEach.call(this.shadowRoot.querySelectorAll('#mem .row'), function (r) {
        var m = st(h, r.getAttribute('data-e'));
        r.querySelector('.tg').classList.toggle('on', !!m && m.state === 'on');
        r.querySelector('.v').textContent = m ? stateText(h, m) : '—';
      });
      // keep the open body sized to its content
      var body = this._$('body');
      if (this._expanded && body) body.style.maxHeight = body.scrollHeight + 'px';
    }
  }
  customElements.define('glass-light-card', GlassLightCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'glass-light-card',
    name: 'Glass Light Card',
    description: 'Compact liquid glass light card with a big toggle button.',
    preview: true,
    documentationURL: 'https://github.com/renewelches/glass-light-card'
  });
})();
