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
  if (window.WCC_CONFIG) showWhatsApp();
  else {
    var s = document.createElement('script');
    s.src = '/assets/config.js';
    s.onload = showWhatsApp;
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
