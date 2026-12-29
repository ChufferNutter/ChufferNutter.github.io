(function () {
  'use strict';
  var API = ((window.WCC_CONFIG || {}).APPS_SCRIPT_URL || '').trim();
  var LIVE = /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(API);
  var EMAIL = 'hello@wirralcrateco.co.uk';
  var $ = function (id) { return document.getElementById(id); };
  var form = $('book-form');
  var params = new URLSearchParams(location.search);

  var state = { pack: null, quote: null, quoteSeq: 0, online: true, sending: false, today: null };
  var settings = { minNotice: 2, maxAdvance: 180, liverpoolOnly: true };

  function localToday() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------- build the pack and weeks choices ---------- */
  var packBox = $('packs');
  WCC.PACK_ORDER.forEach(function (id) {
    var p = WCC.PACKS[id];
    var wrap = document.createElement('div');
    wrap.className = 'pack-option';
    wrap.innerHTML = '<input type="radio" name="pack" id="pack-' + id + '" value="' + id + '">' +
      '<label for="pack-' + id + '"><strong>' + p.name + '</strong><span>' + p.crates + ' crates</span>' +
      '<span>From ' + WCC.formatGBP(p.prices[0]) + '</span></label>';
    packBox.appendChild(wrap);
  });
  // Time slots
  function renderSlots(boxId, name) {
    var box = $(boxId);
    WCC.SLOT_ORDER.forEach(function (id) {
      var sl = WCC.SLOTS[id];
      var w = document.createElement('div');
      w.className = 'slot-option';
      w.innerHTML = '<input type="radio" name="' + name + '" id="' + name + '-' + id + '" value="' + id + '">' +
        '<label for="' + name + '-' + id + '"><strong>' + sl.name + '</strong><span>' + sl.label + '</span></label>';
      box.appendChild(w);
    });
  }
  renderSlots('drop-slots', 'dropSlot');
  renderSlots('pick-slots', 'pickSlot');

  function applySlots(name, slots) {
    WCC.SLOT_ORDER.forEach(function (id) {
      var input = $(name + '-' + id);
      var st = slots && slots[id];
      var ok = !st || st.ok;
      input.disabled = !ok;
      var lab = input.nextElementSibling.querySelector('span');
      lab.textContent = ok ? WCC.SLOTS[id].label : (st.reason === 'full' ? 'Fully booked' : 'Not available');
      if (!ok && input.checked) input.checked = false;
    });
  }
  function chosen(name) { var el = form.querySelector('input[name="' + name + '"]:checked'); return el ? el.value : ''; }

  var weeksSel = $('weeks');
  for (var w = WCC.MIN_WEEKS; w <= WCC.MAX_WEEKS; w++) {
    var o = document.createElement('option');
    o.value = w; o.textContent = w + (w === 1 ? ' week' : ' weeks');
    weeksSel.appendChild(o);
  }

  // Pre-fill from the link (?pack=small&weeks=3&coupon=LH10&ref=agent)
  var startPack = params.get('pack');
  if (startPack && WCC.PACKS[startPack]) $('pack-' + startPack).checked = true;
  var startWeeks = Number(params.get('weeks'));
  weeksSel.value = startWeeks >= WCC.MIN_WEEKS && startWeeks <= WCC.MAX_WEEKS ? startWeeks : WCC.DEFAULT_WEEKS;
  if (params.get('coupon')) $('coupon').value = params.get('coupon').toUpperCase().slice(0, 30);
  if (params.get('ref')) $('ref').value = params.get('ref').slice(0, 60);

  var startInput = $('start');
  function setDateLimits(min, max) {
    startInput.min = min; startInput.max = max;
  }
  // The picker allows today and tomorrow so people trying them see the 'email us' message.
  state.today = localToday();
  setDateLimits(state.today, WCC.addDays(state.today, settings.maxAdvance));
  if (WCC.parseDate(params.get('start') || '')) startInput.value = params.get('start');

  /* ---------- offline / not yet connected ---------- */
  function showOffline(msg) {
    var el = $('offline-msg');
    el.hidden = false;
    el.innerHTML = msg;
  }
  if (!LIVE) {
    showOffline('Online booking opens soon. You can see prices below. To book now, email <a href="mailto:' + EMAIL + '">' + EMAIL + '</a> with your pack, delivery date and address.');
  } else {
    fetch(API + '?action=config').then(function (r) { return r.json(); }).then(function (c) {
      if (!c.ok) return;
      if (c.today) state.today = c.today;
      setDateLimits(state.today, c.maxDate);
      settings.liverpoolOnly = c.liverpoolOnly !== false;
      if (!c.online) {
        state.online = false;
        showOffline('Online booking is paused right now. Please email <a href="mailto:' + EMAIL + '">' + EMAIL + '</a> and we\'ll sort your crates out.');
      }
      refresh();
    }).catch(function () { /* the quote check will report problems */ });
  }

  /* ---------- summary and live price ---------- */
  function current() {
    var checked = form.querySelector('input[name="pack"]:checked');
    return {
      pack: checked ? checked.value : null,
      weeks: Number(weeksSel.value),
      start: startInput.value,
      coupon: $('coupon').value.trim().toUpperCase().replace(/\s/g, ''),
      dropSlot: chosen('dropSlot'),
      pickSlot: chosen('pickSlot')
    };
  }

  function setStatus(kind, html) {
    var el = $('s-status');
    el.className = 'status' + (kind ? ' ' + kind : '');
    el.innerHTML = html || '';
  }

  /* ---------- Liverpool fee and areas we don't cover ---------- */
  function collPc() { return $('coll-diff').checked ? $('collPostcode').value : $('postcode').value; }

  function currentFee() {
    var drop = WCC.zone($('postcode').value) === 'liverpool' ? 1 : 0;
    var pick = WCC.zone(collPc()) === 'liverpool' ? 1 : 0;
    return (drop + pick) * WCC.LIVERPOOL_FEE;
  }

  function showTotal() {
    var c = current();
    var hire = c.pack ? WCC.price(c.pack, c.weeks) : null;
    var fee = currentFee();
    $('s-fee-label').hidden = $('s-fee').hidden = !fee;
    $('s-fee').textContent = fee ? '+' + WCC.formatGBP(fee) : '';
    if (hire === null) { $('s-total').textContent = '-'; $('final-total').textContent = ''; return; }
    var q = state.quote, pay = hire + fee;
    if (q && q.ok && q.coupon && q.coupon.percent) {
      var off = WCC.discounted(hire, q.coupon.percent);
      $('s-total').innerHTML = '<span class="was">' + WCC.formatGBP(hire + fee) + '</span>' + WCC.formatGBP(off + fee);
      pay = off + fee;
    } else $('s-total').textContent = WCC.formatGBP(pay);
    $('final-total').textContent = 'Total to pay on delivery: ' + WCC.formatGBP(pay) + (fee ? ' (includes ' + WCC.formatGBP(fee) + ' Liverpool fee)' : '');
  }

  function postcodeNote(id, what) {
    var input = $(id), note = $(id + '-note');
    var z = WCC.zone(input.value);
    note.textContent = z === 'liverpool' ? 'Liverpool ' + what + ': ' + WCC.formatGBP(WCC.LIVERPOOL_FEE) + ' extra, included in your total.' : '';
  }

  function postcodesChanged() {
    postcodeNote('postcode', $('coll-diff').checked ? 'drop-off' : 'drop-off and pick-up');
    if (!$('coll-diff').checked && WCC.zone($('postcode').value) === 'liverpool') {
      $('postcode-note').textContent = 'Liverpool drop-off and pick-up: ' + WCC.formatGBP(2 * WCC.LIVERPOOL_FEE) + ' extra, included in your total. If we\'re picking up from the Wirral, add that address below and it\'s ' + WCC.formatGBP(WCC.LIVERPOOL_FEE) + '.';
    }
    postcodeNote('collPostcode', 'pick-up');
    showTotal();
  }

  // When someone tries an area we don't cover, count it (first half of the postcode only, e.g. "L31").
  var counted = {};
  function checkArea(id, trip) {
    if (WCC.zone($(id).value) !== 'outside') return;
    var msg = WCC.validateCustomer({ postcode: $(id).value }).errors.postcode;
    setFieldError(id, msg);
    var d = WCC.district($(id).value), key = trip + d;
    if (!LIVE || counted[key]) return;
    counted[key] = true;
    fetch(API, { method: 'POST', body: JSON.stringify({ action: 'outsideArea', district: d, trip: trip }) }).catch(function () {});
  }
  ['postcode', 'collPostcode'].forEach(function (id) {
    $(id).addEventListener('input', function () { setFieldError(id, ''); postcodesChanged(); });
    $(id).addEventListener('change', function () { postcodesChanged(); checkArea(id, id === 'postcode' ? 'drop-off' : 'pick-up'); });
  });

  /* Hires starting inside the 14-day cancellation period need the customer's express request. */
  function needsEarlyStart(start) {
    return !!WCC.parseDate(start) && start <= WCC.addDays(state.today, 14);
  }
  function showEarlyStart() {
    var need = needsEarlyStart(startInput.value);
    $('f-startEarly').hidden = !need;
    $('startEarly').required = need;
    if (!need) { $('startEarly').checked = false; setFieldError('startEarly', ''); }
  }

  var quoteTimer = null;
  function refresh() {
    var c = current();
    var p = c.pack && WCC.PACKS[c.pack];
    var price = p ? WCC.price(c.pack, c.weeks) : null;
    var validStart = !!WCC.parseDate(c.start);
    var end = validStart ? WCC.collectionDate(c.start, c.weeks) : null;

    $('s-pack').textContent = p ? p.name + ' (' + p.crates + ' crates)' : 'Choose a pack';
    $('s-weeks').textContent = c.weeks + (c.weeks === 1 ? ' week' : ' weeks');
    $('s-start').textContent = validStart ? WCC.formatDate(c.start) + (c.dropSlot ? ', ' + WCC.SLOTS[c.dropSlot].name.toLowerCase() : '') : 'Choose a date';
    $('s-end').textContent = end ? WCC.formatDate(end) + (c.pickSlot ? ', ' + WCC.SLOTS[c.pickSlot].name.toLowerCase() : '') : '-';
    $('drop-date-hint').textContent = validStart ? '(' + WCC.formatDate(c.start) + ')' : '';
    $('pick-date-hint').textContent = end ? '(' + WCC.formatDate(end) + ')' : '';
    $('inline-price').textContent = p
      ? WCC.formatGBP(price) + ' for ' + c.weeks + (c.weeks === 1 ? ' week' : ' weeks') + (end ? '. We pick up on ' + WCC.formatDate(end) + '.' : '. Pick a delivery date to see your pick-up date.')
      : '';

    state.quote = null;
    showTotal();
    showEarlyStart();
    clearTimeout(quoteTimer);
    setFieldError('start', '');
    if (c.start !== state.lastStart || c.weeks !== state.lastWeeks) {
      applySlots('dropSlot', null); applySlots('pickSlot', null);
      state.lastStart = c.start; state.lastWeeks = c.weeks;
    }
    if (validStart) {
      var early = noticeProblem(c.start);
      if (early) { setFieldError('start', early); setStatus('bad', linkify(early)); return; }
    }
    if (!p || !validStart) { setStatus('', ''); return; }
    if (!LIVE || !state.online) { setStatus('', ''); return; }
    setStatus('wait', 'Checking availability…');
    quoteTimer = setTimeout(function () { getQuote(c); }, 350);
  }

  function noticeProblem(start) {
    var today = state.today;
    var earliest = WCC.formatDate(WCC.addDays(today, settings.minNotice));
    if (start < today) return 'That date has passed. The earliest delivery date is ' + earliest + '.';
    if (start === today) return "We can't do same-day drop-offs. The earliest delivery date is " + earliest + '.';
    if (start === WCC.addDays(today, 1)) return "We can't take bookings for tomorrow online. Please email " + EMAIL + " and we'll see if we can fit you in.";
    return '';
  }

  function linkify(text) {
    return escapeHtml(text).replace(EMAIL, '<a href="mailto:' + EMAIL + '">' + EMAIL + '</a>');
  }

  function getQuote(c) {
    var seq = ++state.quoteSeq;
    var url = API + '?action=quote&pack=' + encodeURIComponent(c.pack) + '&weeks=' + c.weeks +
      '&start=' + encodeURIComponent(c.start) + '&coupon=' + encodeURIComponent(c.coupon) +
      '&dropSlot=' + encodeURIComponent(c.dropSlot) + '&pickSlot=' + encodeURIComponent(c.pickSlot);
    fetch(url).then(function (r) { return r.json(); }).then(function (q) {
      if (seq !== state.quoteSeq) return; // a newer check has started
      state.quote = q;
      applySlots('dropSlot', q.dropSlots);
      applySlots('pickSlot', q.pickSlots);
      setFieldError('dropSlot', q.field === 'dropSlot' ? q.message : '');
      setFieldError('pickSlot', q.field === 'pickSlot' ? q.message : '');
      setFieldError('coupon', q.coupon && q.coupon.invalid ? 'That code isn\'t valid. You can still book without it.' : '');
      if (q.ok) {
        var html = (c.dropSlot && c.pickSlot) ? '✓ Available. Those dates and times are free.' : '✓ Those dates are free. Now choose your drop-off and pick-up times.';
        if (q.coupon && q.coupon.percent) {
          showTotal();
          html += '<br>' + q.coupon.percent + '% off with ' + escapeHtml(q.coupon.code) + (currentFee() ? ' (not the Liverpool fee).' : '.');
          $('inline-price').textContent = WCC.formatGBP(q.total) + ' for ' + c.weeks + (c.weeks === 1 ? ' week' : ' weeks') + ' with ' + q.coupon.code + '. We pick up on ' + WCC.formatDate(q.end) + '.';
        }
        setStatus('ok', html);
        setFieldError('start', '');
      } else {
        setStatus('bad', linkify(q.message || 'Those dates aren\'t available.'));
      }
    }).catch(function () {
      if (seq !== state.quoteSeq) return;
      setStatus('bad', 'We couldn\'t check availability just now. You can still try to book, or email ' + EMAIL + '.');
    });
  }

  form.addEventListener('change', function (e) {
    if (['pack', 'weeks', 'start', 'dropSlot', 'pickSlot'].indexOf(e.target.name) >= 0) refresh();
    if (e.target.id === 'coupon') refresh();
    if (e.target.name === 'collDifferent') { $('coll-fields').hidden = !$('coll-diff').checked; postcodesChanged(); }
    if (['collDifferent', 'moving', 'newHome', 'noPost'].indexOf(e.target.name) >= 0) showMove();
  });
  $('coupon').addEventListener('input', function () { clearTimeout(quoteTimer); quoteTimer = setTimeout(refresh, 600); });

  /* ---------- moving home (for the welcome card) ---------- */
  function showMove() {
    var diff = $('coll-diff').checked;
    $('move-fields').hidden = !$('moving-yes').checked;
    $('new-home-fields').hidden = $('noPost').checked;
    $('new-home-choice').hidden = !diff;
    if (!diff) $('new-other').checked = true;
    $('new-address').hidden = $('new-pickup').checked;
  }
  showMove();

  /* ---------- errors ---------- */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; });
  }
  function setFieldError(name, msg) {
    var f = $('f-' + name), e = $('err-' + name);
    if (!f || !e) return;
    f.classList.toggle('invalid', !!msg);
    e.textContent = msg || '';
    var input = $(name);
    if (input) { if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); }
  }
  function clearErrors() {
    form.querySelectorAll('.field.invalid').forEach(function (f) { setFieldError(f.id.slice(2), ''); });
    $('form-error').textContent = '';
  }

  function collect() {
    var c = current();
    return {
      action: 'book', pack: c.pack, weeks: c.weeks, start: c.start, coupon: c.coupon, dropSlot: c.dropSlot, pickSlot: c.pickSlot,
      leaveAt: $('leaveAt').value,
      name: $('name').value, email: $('email').value.trim(), phone: $('phone').value,
      address1: $('address1').value, address2: $('address2').value, town: $('town').value, postcode: $('postcode').value,
      collDifferent: $('coll-diff').checked,
      collAddress1: $('collAddress1').value, collAddress2: $('collAddress2').value, collTown: $('collTown').value, collPostcode: $('collPostcode').value,
      moving: chosen('moving'), newHome: chosen('newHome'), noPost: $('noPost').checked,
      newAddress1: $('newAddress1').value, newAddress2: $('newAddress2').value, newTown: $('newTown').value, newPostcode: $('newPostcode').value,
      expectedFee: currentFee(),
      notes: $('notes').value, howHeard: $('howHeard').value, ref: $('ref').value,
      website: $('website').value, terms: $('terms').checked, startEarly: $('startEarly').checked
    };
  }

  /* ---------- submit ---------- */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.sending) return;
    clearErrors();
    var data = collect();
    var errors = {};
    if (!data.pack) errors.pack = 'Please choose a pack.';
    if (!WCC.parseDate(data.start)) errors.start = 'Please choose a delivery date.';
    if (!data.dropSlot) errors.dropSlot = 'Please choose a drop-off time.';
    if (!data.pickSlot) errors.pickSlot = 'Please choose a pick-up time.';
    var v = WCC.validateCustomer(data, null, { liverpoolOnly: settings.liverpoolOnly });
    Object.keys(v.errors).forEach(function (k) { errors[k] = v.errors[k]; });
    if (WCC.parseDate(data.start) && noticeProblem(data.start)) errors.start = noticeProblem(data.start);
    else if (state.quote && !state.quote.ok && state.quote.field === 'start') errors.start = state.quote.message;

    if (needsEarlyStart(data.start) && !data.startEarly) errors.startEarly = 'Please tick this so we can deliver on your chosen date, or choose a later date.';

    var keys = Object.keys(errors);
    if (keys.length) {
      keys.forEach(function (k) { setFieldError(k, errors[k]); });
      $('form-error').textContent = 'Please check the highlighted details.';
      var first = $('f-' + keys[0]);
      if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!LIVE || !state.online) {
      $('form-error').innerHTML = 'Online booking isn\'t open yet. Please email <a href="mailto:' + EMAIL + '">' + EMAIL + '</a> to book.';
      return;
    }

    state.sending = true;
    var btn = $('submit');
    btn.disabled = true; btn.textContent = 'Booking…';
    fetch(API, { method: 'POST', body: JSON.stringify(data) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res.ok) return showDone(res, data.email);
        if (res.errors) Object.keys(res.errors).forEach(function (k) { setFieldError(k, res.errors[k]); });
        if (['start', 'dropSlot', 'pickSlot'].indexOf(res.field) >= 0) setFieldError(res.field, res.message);
        $('form-error').textContent = res.message || 'Your booking didn\'t go through. Please try again.';
        refresh();
      })
      .catch(function () {
        $('form-error').innerHTML = 'We couldn\'t reach our booking system, so your booking may not have been saved. Please try again, or email <a href="mailto:' + EMAIL + '">' + EMAIL + '</a>.';
      })
      .then(function () {
        state.sending = false;
        btn.disabled = false; btn.textContent = 'Book now, pay on delivery';
      });
  });

  function showDone(res, email) {
    $('d-ref').textContent = res.ref;
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: 'booking-made', title: 'Booking made', event: true });
    $('d-pack').textContent = res.pack + ' pack (' + res.crates + ' crates), ' + res.weeks + (res.weeks === 1 ? ' week' : ' weeks');
    $('d-start').textContent = WCC.formatDate(res.start) + ', ' + String(res.dropSlot).toLowerCase();
    $('d-end').textContent = WCC.formatDate(res.end) + ', ' + String(res.pickSlot).toLowerCase();
    $('d-total').textContent = WCC.formatGBP(res.total) + (res.fee ? ' (includes ' + WCC.formatGBP(res.fee) + ' Liverpool fee)' : '');
    $('d-email').textContent = res.emailSent
      ? 'We\'ve emailed a copy to ' + email + '. If you can\'t see it, check your junk folder.'
      : 'We\'ll email you to confirm. Please keep your reference until then.';
    form.hidden = true;
    $('book-faq').hidden = true;
    var intro = document.querySelector('.section-intro');
    if (intro) intro.hidden = true;
    var done = $('done');
    done.hidden = false;
    done.focus();
    done.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  refresh();
})();
