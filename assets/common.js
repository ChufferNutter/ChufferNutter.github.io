(function () {
  'use strict';
  var now = new Date();
  var today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');

  // Hide dated notices once their date arrives.
  document.querySelectorAll('[data-until]').forEach(function (el) {
    if (today >= el.getAttribute('data-until')) el.remove();
  });

  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = now.getFullYear(); });

  // Business WhatsApp links (only shown once a number is set in config.js)
  function showWhatsApp() {
    var n = String(((window.WCC_CONFIG || {}).WHATSAPP_NUMBER) || '').replace(/\D/g, '');
    if (n.length < 10) return;
    document.querySelectorAll('a[data-whatsapp]').forEach(function (a) {
      a.href = 'https://wa.me/' + n + '?text=' + encodeURIComponent('Hi Wirral Crate Co., ');
      a.rel = 'noopener';
    });
    document.querySelectorAll('[data-whatsapp-inline], li[data-whatsapp-item]').forEach(function (el) { el.hidden = false; });
  }
  // Visitor counting with GoatCounter: no cookies, only on the live domain.
  function skipping() { try { return localStorage.getItem('skipgc') === 't'; } catch (e) { return false; } }
  function startCounter() {
    var code = String((window.WCC_CONFIG || {}).GOATCOUNTER_CODE || '');
    if (!/^[a-z0-9-]+$/.test(code) || !/^(www\.)?wirralcrateco\.co\.uk$/.test(location.hostname) || skipping()) return;
    var q = new URLSearchParams(location.search);
    var source = q.get('ref') || q.get('coupon');
    window.goatcounter = {
      path: function () { return location.pathname; },
      referrer: function (r) { return source ? 'link: ' + source.slice(0, 60) : r; }
    };
    var g = document.createElement('script');
    g.async = true;
    g.src = 'https://gc.zgo.at/count.js';
    g.setAttribute('data-goatcounter', 'https://' + code + '.goatcounter.com/count');
    document.head.appendChild(g);
  }
  var optOut = document.getElementById('count-toggle');
  if (optOut) {
    var label = function () {
      optOut.textContent = skipping() ? 'Count my visits again' : "Don't count my visits";
      document.getElementById('count-status').textContent = skipping() ? 'Your visits are not being counted on this browser.' : '';
    };
    optOut.addEventListener('click', function () {
      try { if (skipping()) localStorage.removeItem('skipgc'); else localStorage.setItem('skipgc', 't'); } catch (e) { /* storage is off */ }
      label();
    });
    label();
  }

  function configReady() { showWhatsApp(); startCounter(); }
  if (window.WCC_CONFIG) configReady();
  else {
    var s = document.createElement('script');
    s.src = '/assets/config.js';
    s.onload = configReady;
    document.head.appendChild(s);
  }

  // Keep agent referral (?ref=) and discount (?coupon=) codes on links to the booking page.
  var params = new URLSearchParams(location.search);
  var keep = ['ref', 'coupon'].filter(function (k) { return params.get(k); });
  if (keep.length) {
    document.querySelectorAll('a[href^="/book.html"], a[href="/"], a[href^="/#"], a[href^="/faq.html"], a[href^="/areas.html"]').forEach(function (a) {
      var url = new URL(a.getAttribute('href'), location.origin);
      keep.forEach(function (k) { if (!url.searchParams.get(k)) url.searchParams.set(k, params.get(k)); });
      a.setAttribute('href', url.pathname + url.search + url.hash);
    });
  }
})();
