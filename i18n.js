/* Chess Essentials — interface language (Polish / English).
 * The interface is written in Polish. In English mode the text in the extension's own pages is swapped
 * in place: whole text nodes and a few attributes are looked up in CFX_EN (i18n-en.js), first as exact
 * strings, then through patterns for text with numbers or names in it. A MutationObserver keeps
 * translating whatever the pages render later. On chess.com only t() is used, for our own few strings.
 * Setting: chrome.storage.sync.lang = 'auto' | 'pl' | 'en'. 'auto' follows the browser language.
 */
(() => {
  const OWN = location.protocol === 'chrome-extension:';
  const browserLang = () => (/^pl\b/i.test(navigator.language || '') ? 'pl' : 'en');
  const I = globalThis.CFXI18N = { lang: 'pl', pref: 'auto', missing: new Set(), ready: null };
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'svg', 'SVG']);
  const ATTRS = ['title', 'placeholder', 'aria-label', 'data-tip'];

  function lookup(k) {
    const D = globalThis.CFX_EN;
    if (!D) return undefined;
    if (Object.prototype.hasOwnProperty.call(D.dict, k)) return D.dict[k];
    for (const [re, rep] of D.patterns) {
      const m = re.exec(k);
      if (m) return typeof rep === 'function' ? rep(...m) : k.replace(re, rep);
    }
    return undefined;
  }
  /** translated copy of s (keeps leading/trailing spaces), or null when there is nothing to do */
  function tr(s) {
    if (I.lang !== 'en' || !s) return null;
    const k = norm(s);
    if (!k || !/[A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ]{2}/.test(k)) return null;
    const v = lookup(k);
    if (v === undefined) { I.missing.add(k); return null; }
    if (v === k) return null;
    return (s.match(/^\s*/)[0]) + v + (s.match(/\s*$/)[0]);
  }
  /** translate a string (for alert/confirm/titles set from code) */
  I.t = (s) => { const r = tr(String(s)); return r === null ? s : r; };
  /** translate a word inside a pattern (captured part) */
  I.w = (s) => { const v = lookup(norm(s)); return v === undefined ? s : v; };

  function translateNode(n) {
    if (n.nodeType === 3) {
      const p = n.parentNode;
      if (!p || SKIP.has(p.nodeName) || (p.closest && p.closest('[data-noi18n]'))) return;
      const r = tr(n.nodeValue);
      if (r !== null) n.nodeValue = r;
      return;
    }
    if (n.nodeType !== 1 || SKIP.has(n.nodeName) || n.closest('[data-noi18n]')) return;
    for (const a of ATTRS) if (n.hasAttribute(a)) { const r = tr(n.getAttribute(a)); if (r !== null) n.setAttribute(a, r); }
    if (n.tagName === 'INPUT' && (n.type === 'button' || n.type === 'submit')) { const r = tr(n.value); if (r !== null) n.value = r; }
    for (const c of n.childNodes) translateNode(c);
  }
  I.apply = (root = document.documentElement) => { if (I.lang === 'en') translateNode(root); };

  function start() {
    document.documentElement.lang = I.lang;
    if (!OWN) return;
    if (I.lang === 'en') {
      I.apply();
      const title = tr(document.title); if (title !== null) document.title = title;
      new MutationObserver((muts) => {
        for (const m of muts) {
          if (m.type === 'characterData') translateNode(m.target);
          else if (m.type === 'attributes') translateNode(m.target);
          else for (const n of m.addedNodes) translateNode(n);
        }
      }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    }
    document.documentElement.style.visibility = '';
  }

  // own pages: hide until the language is known, so Polish text does not flash before English
  if (OWN) document.documentElement.style.visibility = 'hidden';
  const hasStore = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
  I.ready = new Promise((res) => {
    let settled = false;
    const done = (pref) => {
      if (settled) return; settled = true;
      I.pref = pref || 'auto';
      I.lang = I.pref === 'auto' ? browserLang() : I.pref;
      res(I.lang);
    };
    if (!hasStore) return done('auto');
    try { chrome.storage.sync.get({ lang: 'auto' }, (v) => done(v && v.lang)); } catch (e) { done('auto'); }
    setTimeout(() => done('auto'), 1500); // never keep the page hidden
  });
  I.ready.then(() => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  });
  // switching language: own pages reload, chess.com picks it up for later strings
  if (hasStore) chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'sync' || !ch.lang) return;
    const pref = ch.lang.newValue || 'auto';
    const lang = pref === 'auto' ? browserLang() : pref;
    I.pref = pref;
    if (lang === I.lang) return;
    if (OWN) location.reload(); else I.lang = lang;
  });
})();
