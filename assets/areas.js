(function () {
  'use strict';
  var form = document.getElementById('area-check');
  if (!form || typeof WCC === 'undefined') return;
  var from = document.getElementById('pc-from'), to = document.getElementById('pc-to'), out = document.getElementById('pc-result');

  function show(kind, text, link, linkText) {
    out.className = kind;
    out.textContent = text + (link ? ' ' : '');
    if (link) {
      var a = document.createElement('a');
      a.href = link; a.textContent = linkText;
      out.appendChild(a);
    }
  }
  function highlight(list) {
    document.querySelectorAll('.area-map .md').forEach(function (p) { p.classList.toggle('on', list.indexOf(p.getAttribute('data-d')) >= 0); });
    // Draw the outlines on top of their neighbours.
    document.querySelectorAll('.area-map .md.on').forEach(function (p) { p.parentNode.appendChild(p); });
  }
  // Accepts a full postcode, or just the first half such as CH43.
  function read(el) {
    var raw = el.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return WCC.normalisePostcode(raw) || (/^[A-Z]{1,2}\d[A-Z\d]?$/.test(raw) ? WCC.normalisePostcode(raw + '1AA') : null);
  }
  [from, to].forEach(function (el) { el.addEventListener('input', function () { show('', ''); highlight([]); }); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    highlight([]);
    var a = read(from), b = read(to);
    var wrong = !a ? from : !b ? to : null;
    if (wrong) {
      show('bad', 'Please enter the postcode you\u2019re moving ' + (wrong === from ? 'from, such as CH43.' : 'to, such as L9.'));
      wrong.focus();
      return;
    }
    var da = WCC.district(a), db = WCC.district(b);
    highlight([da, db]);
    var no = [[da, a], [db, b]].filter(function (x) { return WCC.zone(x[1]) === 'outside'; }).map(function (x) { return x[0]; });
    if (no.length) {
      if (no[0] === no[1]) no.pop();
      show('bad', 'Sorry, we don\u2019t cover ' + no.join(' or ') + ' yet.', 'mailto:' + WCC.CONTACT_EMAIL, 'Email us and we\u2019ll see if we can help');
      return;
    }
    var fee = WCC.liverpoolFee(a, b), each = WCC.formatGBP(WCC.LIVERPOOL_FEE);
    var text = 'Yes, we cover ' + (da === db ? 'moves within ' + da : da + ' to ' + db) + '. ';
    if (!fee) text += 'Delivery and collection are included in the price.';
    else if (fee > WCC.LIVERPOOL_FEE) text += 'It\u2019s ' + WCC.formatGBP(fee) + ' extra: ' + each + ' to drop off and ' + each + ' to pick up in Liverpool.';
    else text += 'It\u2019s ' + WCC.formatGBP(fee) + ' extra for the Liverpool trip.';
    show('good', text, '/book.html' + location.search, 'Check dates and book');
  });
})();
