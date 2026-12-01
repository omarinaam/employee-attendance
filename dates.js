/* Show every date field as day/month/year (e.g. 01/12/2026) whatever the browser language.
   The original <input type="date"> stays in the form (hidden) and still sends YYYY-MM-DD,
   so nothing changes on the server. A calendar button opens the browser's own date picker. */
(function () {
  'use strict';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function toDMY(iso) { var p = (iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; }
  function toISO(dmy) {
    var m = /^\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})\s*$/.exec(dmy || '');
    if (!m) return null;
    var d = +m[1], mo = +m[2], y = +m[3], dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return y + '-' + pad(mo) + '-' + pad(d);
  }
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/></svg>';

  function enhance(input) {
    if (input.getAttribute('data-dmy')) return;
    input.setAttribute('data-dmy', '1');
    var wrap = document.createElement('span'); wrap.className = 'dmy';
    var text = document.createElement('input');
    text.type = 'text'; text.className = 'dmy-text'; text.dir = 'ltr'; text.inputMode = 'numeric';
    text.placeholder = 'يوم/شهر/سنة'; text.autocomplete = 'off'; text.value = toDMY(input.value);
    if (input.id) { text.id = input.id + '-dmy'; var lab = document.querySelector('label[for="' + input.id + '"]'); if (lab) lab.htmlFor = text.id; }
    if (input.required) { text.required = true; input.required = false; }
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'dmy-btn'; btn.setAttribute('aria-label', 'اختيار التاريخ من التقويم'); btn.innerHTML = ICON;
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(text); wrap.appendChild(btn); wrap.appendChild(input);
    input.classList.add('dmy-native'); input.tabIndex = -1; input.setAttribute('aria-hidden', 'true');

    function fromText() {
      var iso = toISO(text.value);
      if (text.value && !iso) { text.setCustomValidity('اكتب التاريخ بالشكل يوم/شهر/سنة، مثل 01/12/2026'); return; }
      text.setCustomValidity('');
      if (iso !== input.value) { input.value = iso || ''; input.dispatchEvent(new Event('change', { bubbles: true })); }
      if (iso) text.value = toDMY(iso);
    }
    text.addEventListener('change', fromText);
    text.addEventListener('blur', fromText);
    input.addEventListener('change', function () { text.value = toDMY(input.value); text.setCustomValidity(''); });
    btn.addEventListener('click', function () {
      try { if (input.showPicker) { input.showPicker(); return; } } catch (e) { /* fall through */ }
      text.focus();
    });
  }

  window.enhanceDates = function (root) {
    var list = (root || document).querySelectorAll('input[type="date"]');
    for (var i = 0; i < list.length; i++) enhance(list[i]);
  };
  // keep the text field in sync when a script sets the hidden value (e.g. quick-range buttons)
  window.setDateValue = function (input, iso) { input.value = iso; input.dispatchEvent(new Event('change', { bubbles: true })); };
  if (document.readyState !== 'loading') window.enhanceDates(); else document.addEventListener('DOMContentLoaded', function () { window.enhanceDates(); });
})();
