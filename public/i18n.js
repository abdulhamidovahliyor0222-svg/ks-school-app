// Shared i18n core for the mini app (window.KSI) and the Worker (import, globalThis.KSI).
// Messages use a small ICU subset: {name} and {n, plural, =0 {...} one {...} few {...} many {...} other {...}} with #.
// Missing keys fall back to English, and never to the raw key.
(function (root) {
  'use strict';
  var LANGS = ['en', 'uz', 'ru'];
  var INTL = { en: 'en-US', uz: 'uz-Latn-UZ', ru: 'ru-RU' };
  function norm(code) {
    var c = String(code || '').toLowerCase().replace('_', '-');
    if (c === 'uz' || c.indexOf('uz-') === 0) return 'uz';
    if (c === 'ru' || c.indexOf('ru-') === 0) return 'ru';
    return 'en';
  }
  function flatten(obj, pre, out) {
    out = out || {};
    for (var k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      var key = pre ? pre + '.' + k : k; var v = obj[k];
      if (v && typeof v === 'object') flatten(v, key, out); else out[key] = String(v);
    }
    return out;
  }
  // Splits "one {a} other {b {x}}" into {one:'a', other:'b {x}'} respecting nested braces.
  function branches(s) {
    var out = {}, i = 0, n = s.length;
    while (i < n) {
      while (i < n && /\s/.test(s[i])) i++;
      var st = i; while (i < n && s[i] !== '{' && !/\s/.test(s[i])) i++;
      var sel = s.slice(st, i); while (i < n && /\s/.test(s[i])) i++;
      if (s[i] !== '{') break;
      var depth = 0, b = i;
      for (; i < n; i++) { if (s[i] === '{') depth++; else if (s[i] === '}') { depth--; if (depth === 0) break; } }
      out[sel] = s.slice(b + 1, i); i++;
    }
    return out;
  }
  function fmtNum(lang, n) { try { return new Intl.NumberFormat(INTL[lang] || 'en-US').format(n); } catch (e) { return String(n); } }
  function pluralCat(lang, n) { try { return new Intl.PluralRules(INTL[lang] || 'en-US').select(n); } catch (e) { return n === 1 ? 'one' : 'other'; } }
  function format(msg, params, lang) {
    params = params || {};
    var out = '', i = 0, n = msg.length;
    while (i < n) {
      var c = msg[i];
      if (c !== '{') { out += c; i++; continue; }
      var depth = 0, j = i;
      for (; j < n; j++) { if (msg[j] === '{') depth++; else if (msg[j] === '}') { depth--; if (depth === 0) break; } }
      var inner = msg.slice(i + 1, j); i = j + 1;
      var m = /^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/.exec(inner);
      if (m) {
        var val = Number(params[m[1]]); if (!isFinite(val)) val = 0;
        var br = branches(m[2]);
        var pick = br['=' + val] != null ? br['=' + val] : (br[pluralCat(lang, val)] != null ? br[pluralCat(lang, val)] : br.other);
        out += format(String(pick == null ? '' : pick), params, lang).replace(/#/g, fmtNum(lang, val));
        continue;
      }
      var name = inner.trim();
      out += params[name] == null ? '' : String(params[name]);
    }
    return out;
  }
  function create(dicts, lang) {
    var flat = {};
    for (var i = 0; i < LANGS.length; i++) flat[LANGS[i]] = flatten((dicts && dicts[LANGS[i]]) || {});
    var cur = norm(lang);
    var api = {
      langs: LANGS.slice(),
      get lang() { return cur; },
      get locale() { return INTL[cur]; },
      setLang: function (l) { cur = norm(l); return cur; },
      has: function (key, l) { return Object.prototype.hasOwnProperty.call(flat[norm(l || cur)], key); },
      t: function (key, params, l) {
        var L = norm(l || cur);
        var msg = flat[L][key];
        if (msg == null) msg = flat.en[key];
        if (msg == null) return ''; // never leak a raw key into the UI
        return format(msg, params, L);
      },
      num: function (n, opts, l) { try { return new Intl.NumberFormat(INTL[norm(l || cur)], opts || {}).format(n); } catch (e) { return String(n); } },
      date: function (d, opts, l) { try { return new Intl.DateTimeFormat(INTL[norm(l || cur)], opts || { month: 'short', day: 'numeric' }).format(d instanceof Date ? d : new Date(d)); } catch (e) { return String(d); } },
      plural: function (n, l) { return pluralCat(norm(l || cur), n); },
    };
    return api;
  }
  var KSI = { create: create, norm: norm, format: format, flatten: flatten, LANGS: LANGS, INTL: INTL };
  root.KSI = KSI;
  if (typeof module !== 'undefined' && module.exports) module.exports = KSI;
})(typeof globalThis !== 'undefined' ? globalThis : this);
