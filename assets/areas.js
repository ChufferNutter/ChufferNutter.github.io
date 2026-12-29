(function () {
  'use strict';
  var form = document.getElementById('area-check');
  if (!form || typeof WCC === 'undefined') return;
  var input = document.getElementById('pc-check'), out = document.getElementById('pc-result');

  function show(kind, text, link, linkText) {
    out.className = kind;
    out.textContent = text + (link ? ' ' : '');
    if (link) {
      var a = document.createElement('a');
      a.href = link; a.textContent = linkText;
      out.appendChild(a);
    }
  }
  function highlight(d) {
    document.querySelectorAll('.area-map .md').forEach(function (p) { p.classList.toggle('on', p.getAttribute('data-d') === d); });
    var hit = document.querySelector('.area-map .md.on');
    if (hit) hit.parentNode.appendChild(hit); // draw its outline on top
  }
  input.addEventListener('input', function () { show('', ''); highlight(''); });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var raw = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    // Accept a full postcode, or just the first half such as CH44.
    var full = WCC.normalisePostcode(raw) || (/^[A-Z]{1,2}\d[A-Z\d]?$/.test(raw) ? WCC.normalisePostcode(raw + '1AA') : null);
    if (!full) { show('bad', 'Please enter a postcode, such as CH44 1AA.'); highlight(''); input.focus(); return; }
    var d = WCC.district(full), z = WCC.zone(full), keep = location.search;
    highlight(d);
    if (z === 'wirral') show('good', 'Yes, we cover ' + d + '. Delivery and collection are included in the price.', '/book.html' + keep, 'Check dates and book');
    else if (z === 'liverpool') show('good', 'Yes, we cover ' + d + '. It\u2019s ' + WCC.formatGBP(WCC.liverpoolFee(full, 'CH41 1AA')) + ' extra each time we drop off or pick up there.', '/book.html' + keep, 'Check dates and book');
    else show('bad', 'Sorry, we don\u2019t cover ' + d + ' yet.', 'mailto:' + WCC.CONTACT_EMAIL, 'Email us and we\u2019ll see if we can help');
  });
})();
