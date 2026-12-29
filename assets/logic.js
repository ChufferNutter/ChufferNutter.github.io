/*
 * Wirral Crate Co. booking rules.
 * The website and the Google Sheet script use this same code, so prices and
 * availability are always worked out the same way. Edit prices here (and copy
 * the file into the Sheet script) if they change.
 */
var WCC = (function () {
  'use strict';

  var PACKS = {
    mini:   { id: 'mini',   name: 'Mini',   crates: 10, prices: [40, 50, 60, 70, 80],          extra: 10, suits: 'a studio or a small top-up' },
    small:  { id: 'small',  name: 'Small',  crates: 20, prices: [81, 90, 105, 120, 135],       extra: 15, suits: 'a one-bed flat' },
    medium: { id: 'medium', name: 'Medium', crates: 30, prices: [108, 120, 140, 160, 180],     extra: 20, suits: 'a two-bed home' },
    large:  { id: 'large',  name: 'Large',  crates: 40, prices: [135, 150, 175, 200, 225],     extra: 25, suits: 'a three-bed home' },
    xl:     { id: 'xl',     name: 'XL',     crates: 50, prices: [157.5, 175, 205, 235, 265],   extra: 30, suits: 'a larger family home' }
  };
  var PACK_ORDER = ['mini', 'small', 'medium', 'large', 'xl'];
  var MIN_WEEKS = 1, MAX_WEEKS = 12, DEFAULT_WEEKS = 2;

  // Wirral postcode districts we serve (can be overridden from the Sheet's Settings tab).
  var DEFAULT_DISTRICTS = ['CH41', 'CH42', 'CH43', 'CH44', 'CH45', 'CH46', 'CH47', 'CH48', 'CH49', 'CH60', 'CH61', 'CH62', 'CH63', 'CH64'];
  // Liverpool postcode districts we serve for an extra fee per trip (one trip = one drop-off or one pick-up).
  var LIVERPOOL_DISTRICTS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10', 'L11', 'L12', 'L13', 'L14', 'L15', 'L16', 'L17', 'L18', 'L19'];
  var LIVERPOOL_FEE = 20;
  var CONTACT_EMAIL = 'hello@wirralcrateco.co.uk';
  var WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  /* ---------- prices ---------- */

  function isWholeWeeks(w) { return typeof w === 'number' && w % 1 === 0 && w >= MIN_WEEKS && w <= MAX_WEEKS; }

  function price(packId, weeks) {
    var p = PACKS[packId];
    if (!p || !isWholeWeeks(weeks)) return null;
    if (weeks <= 5) return p.prices[weeks - 1];
    return p.prices[4] + (weeks - 5) * p.extra;
  }

  // Percentage off, rounded to the nearest penny.
  function discounted(amount, percent) {
    if (!percent) return amount;
    return Math.round(amount * (100 - percent)) / 100;
  }

  function formatGBP(n) {
    if (n === null || n === undefined || isNaN(n)) return '';
    return '£' + (Math.round(n * 100) % 100 === 0 ? String(Math.round(n)) : n.toFixed(2));
  }

  /* ---------- dates (always 'YYYY-MM-DD' strings, worked out in UTC) ---------- */

  function toISO(d) { return d.toISOString().slice(0, 10); }

  function parseDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var d = new Date(s + 'T00:00:00Z');
    if (isNaN(d.getTime()) || toISO(d) !== s) return null;
    return d;
  }

  function addDays(s, n) {
    var d = parseDate(s);
    d.setUTCDate(d.getUTCDate() + n);
    return toISO(d);
  }

  function collectionDate(start, weeks) { return addDays(start, weeks * 7); }

  function weekday(s) { return parseDate(s).getUTCDay(); }

  function formatDate(s) {
    var d = parseDate(s);
    if (!d) return s || '';
    var days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return days[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + months[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  function parseWeekdays(text) {
    // "SUN" or "Sat, Sun" -> [0, 6]
    var out = [];
    String(text || '').toUpperCase().split(/[\s,;]+/).forEach(function (t) {
      var i = WEEKDAYS.indexOf(t.slice(0, 3));
      if (i >= 0 && out.indexOf(i) < 0) out.push(i);
    });
    return out;
  }

  /* ---------- postcodes ---------- */

  function normalisePostcode(pc) {
    var s = String(pc || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.length < 5 || s.length > 7) return null;
    s = s.slice(0, -3) + ' ' + s.slice(-3);
    return /^[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}$/.test(s) ? s : null;
  }

  function inServiceArea(pc, districts) {
    var n = normalisePostcode(pc);
    if (!n) return false;
    return (districts || DEFAULT_DISTRICTS).indexOf(n.split(' ')[0]) >= 0;
  }

  function district(pc) { var n = normalisePostcode(pc); return n ? n.split(' ')[0] : ''; }

  // 'wirral', 'liverpool', 'outside', or '' if it isn't a full postcode yet.
  function zone(pc, districts) {
    var d = district(pc);
    if (!d) return '';
    if ((districts || DEFAULT_DISTRICTS).indexOf(d) >= 0) return 'wirral';
    return LIVERPOOL_DISTRICTS.indexOf(d) >= 0 ? 'liverpool' : 'outside';
  }

  // Extra charge for Liverpool trips. Discount codes don't reduce it.
  // Leave collPostcode empty when crates are picked up from the delivery address.
  function liverpoolFee(postcode, collPostcode, districts) {
    var trips = [postcode, collPostcode || postcode].filter(function (pc) { return zone(pc, districts) === 'liverpool'; }).length;
    return trips * LIVERPOOL_FEE;
  }

  /* ---------- time slots ---------- */

  // Minutes after midnight. Labels are what customers see.
  var SLOTS = {
    morning:   { id: 'morning',   name: 'Morning',   label: '8am to 12pm', from: 8 * 60,  to: 12 * 60 },
    afternoon: { id: 'afternoon', name: 'Afternoon', label: '12pm to 5pm', from: 12 * 60, to: 17 * 60 },
    evening:   { id: 'evening',   name: 'Evening',   label: '5pm to 8pm',  from: 17 * 60, to: 20 * 60 }
  };
  var SLOT_ORDER = ['morning', 'afternoon', 'evening'];

  function slotText(id) { var s = SLOTS[id]; return s ? s.name + ' (' + s.label + ')' : ''; }

  // "Morning (8am to 12pm)" or "morning" -> "morning"
  function parseSlot(text) {
    var first = String(text || '').trim().toLowerCase().split(/[\s(]/)[0];
    return SLOTS[first] ? first : '';
  }

  function parseSlotList(text) {
    var out = [];
    String(text || '').split(/[\s,;]+/).forEach(function (t) { var id = parseSlot(t); if (id && out.indexOf(id) < 0) out.push(id); });
    return out.length ? out : SLOT_ORDER.slice();
  }

  /* ---------- availability ---------- */

  function isActive(b) { return String(b.status || '').toLowerCase() !== 'cancelled'; }

  function inRange(day, from, to) { return day >= from && day <= to; }

  function activeBookings(opts) {
    return (opts.bookings || []).filter(function (b) {
      return isActive(b) && b.start && b.end && (!opts.excludeRef || b.ref !== opts.excludeRef);
    });
  }

  /*
   * Which slots are free on one date?
   * Returns { morning: {ok, reason}, afternoon: {...}, evening: {...} }.
   * A slot is closed if: it isn't offered, the weekday is closed, the date is in a
   * Blocked range, it overlaps a shift (busyTimes, widened by shiftBufferMinutes),
   * it already has maxJobsPerSlot jobs, or the day already has maxJobsPerDay jobs.
   */
  function slotsForDate(date, opts) {
    var offered = opts.slotsOffered || SLOT_ORDER;
    var closedDay = (opts.closedWeekdays || []).indexOf(weekday(date)) >= 0;
    var blocked = (opts.blocked || []).some(function (r) { return inRange(date, r.from, r.to); });
    var buffer = opts.shiftBufferMinutes || 0;
    var busy = (opts.busyTimes || []).filter(function (t) { return t.date === date; });
    var bookings = opts._active || activeBookings(opts);
    var dayJobs = bookings.filter(function (b) { return b.start === date || b.end === date; }).length;
    var out = {};
    SLOT_ORDER.forEach(function (id) {
      var s = SLOTS[id], reason = '';
      if (offered.indexOf(id) < 0) reason = 'not offered';
      else if (closedDay || blocked) reason = 'unavailable';
      else if (busy.some(function (t) { return t.from < s.to + buffer && t.to > s.from - buffer; })) reason = 'unavailable';
      else if (opts.maxJobsPerDay && dayJobs >= opts.maxJobsPerDay) reason = 'full';
      else if (opts.maxJobsPerSlot) {
        var n = bookings.filter(function (b) { return (b.start === date && b.dropSlot === id) || (b.end === date && b.pickSlot === id); }).length;
        if (n >= opts.maxJobsPerSlot) reason = 'full';
      }
      out[id] = { ok: !reason, reason: reason };
    });
    return out;
  }

  function anyOpen(slots) { return SLOT_ORDER.some(function (id) { return slots[id].ok; }); }

  /*
   * Can this booking go ahead?
   * opts: packId, start, weeks, dropSlot, pickSlot, bookings [{start, end, crates, status, dropSlot, pickSlot}],
   *       totalCrates, turnaroundDays, blocked [{from, to}], closedWeekdays [0-6], today, minNoticeDays,
   *       maxAdvanceDays, maxJobsPerDay, maxJobsPerSlot, slotsOffered, busyTimes [{date, from, to}],
   *       shiftBufferMinutes, excludeRef
   * Leave dropSlot/pickSlot empty to just see which slots are free.
   * Crates count as out from the delivery date to the pick-up date, plus any turnaround days.
   */
  function checkAvailability(opts) {
    var pack = PACKS[opts.packId];
    if (!pack) return fail('pack', 'Please choose a pack.');
    if (!isWholeWeeks(opts.weeks)) return fail('weeks', 'Hire length must be between 1 and 12 weeks.');
    if (!parseDate(opts.start)) return fail('start', 'Please choose a delivery date.');

    var start = opts.start;
    var end = collectionDate(start, opts.weeks);
    var today = opts.today;
    var minNotice = opts.minNoticeDays || 0;
    var earliest = addDays(today, minNotice);
    if (start < earliest) {
      if (start < today) return fail('start', 'That date has passed. The earliest delivery date is ' + formatDate(earliest) + '.');
      if (start === today) return fail('start', 'We can\'t do same-day drop-offs. The earliest delivery date is ' + formatDate(earliest) + '.');
      if (start === addDays(today, 1)) return fail('start', 'We can\'t take bookings for tomorrow online. Please email ' + CONTACT_EMAIL + ' and we\'ll see if we can fit you in.');
      return fail('start', 'Please book at least ' + minNotice + ' days ahead. The earliest delivery date is ' + formatDate(earliest) + '.');
    }
    if (opts.maxAdvanceDays && start > addDays(today, opts.maxAdvanceDays)) {
      return fail('start', 'We take bookings up to ' + opts.maxAdvanceDays + ' days ahead. Email us for anything further out.');
    }

    var bookings = activeBookings(opts);
    var o2 = {}; for (var k in opts) o2[k] = opts[k];
    o2._active = bookings;
    var dropSlots = slotsForDate(start, o2);
    var pickSlots = slotsForDate(end, o2);
    function withSlots(r) { r.dropSlots = dropSlots; r.pickSlots = pickSlots; r.start = start; r.end = end; return r; }

    if (!anyOpen(dropSlots)) return withSlots(fail('start', 'We\'ve no drop-off times left on ' + formatDate(start) + '. Please pick another date.'));
    if (!anyOpen(pickSlots)) return withSlots(fail('start', 'We\'ve no pick-up times left on ' + formatDate(end) + ', the end of a ' + opts.weeks + '-week hire. Please pick another date or hire length.'));
    if (opts.dropSlot && !(dropSlots[opts.dropSlot] && dropSlots[opts.dropSlot].ok)) {
      return withSlots(fail('dropSlot', 'That drop-off time isn\'t available on ' + formatDate(start) + '. Please choose another.'));
    }
    if (opts.pickSlot && !(pickSlots[opts.pickSlot] && pickSlots[opts.pickSlot].ok)) {
      return withSlots(fail('pickSlot', 'That pick-up time isn\'t available on ' + formatDate(end) + '. Please choose another.'));
    }

    var turnaround = opts.turnaroundDays || 0;
    var total = opts.totalCrates;
    var busyEnd = addDays(end, turnaround);
    for (var day2 = start; day2 <= busyEnd; day2 = addDays(day2, 1)) {
      var used = 0;
      for (var m = 0; m < bookings.length; m++) {
        var b = bookings[m];
        if (inRange(day2, b.start, addDays(b.end, turnaround))) used += Number(b.crates) || 0;
      }
      if (used + pack.crates > total) {
        var free = Math.max(0, total - used);
        return withSlots(fail('start', 'Sorry, we don\'t have ' + pack.crates + ' crates free for those dates (' + free + ' free on ' + formatDate(day2) + '). Try a smaller pack or different dates, or email us.'));
      }
    }

    return withSlots({ ok: true, crates: pack.crates, price: price(opts.packId, opts.weeks) });
  }

  function fail(field, message) { return { ok: false, field: field, message: message }; }

  /* ---------- customer details ---------- */

  var LIMITS = { name: 80, email: 120, phone: 30, address1: 120, address2: 120, town: 60, notes: 600, howHeard: 60, ref: 60, coupon: 30, leaveAt: 120 };

  function clean(v, max) { return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }

  var OUTSIDE = 'Sorry, we don\'t cover this postcode yet. We cover the Wirral (CH41 to CH49, CH60 to CH64) and Liverpool L1 to L19.';

  // opts.liverpoolOnly === false turns off moves where both ends are in Liverpool.
  function validateCustomer(input, districts, opts) {
    var c = {}, errors = {};
    Object.keys(LIMITS).forEach(function (k) { c[k] = clean(input[k], LIMITS[k]); });
    ['collAddress1', 'collAddress2', 'collTown'].forEach(function (k) { c[k] = clean(input[k], 120); });

    if (c.name.length < 2) errors.name = 'Please enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) errors.email = 'Please enter a valid email address.';
    var digits = c.phone.replace(/\D/g, '');
    if (/^\s*\+/.test(c.phone)) digits = digits.indexOf('44') === 0 ? '0' + digits.slice(2) : '00' + digits;
    if (digits.length < 10 || digits.length > 15) errors.phone = 'Please enter a phone number we can reach you on.';
    c.phone = digits;
    if (c.address1.length < 3) errors.address1 = 'Please enter the delivery address.';
    if (c.town.length < 2) errors.town = 'Please enter the town.';

    c.postcode = normalisePostcode(input.postcode);
    if (!c.postcode) errors.postcode = 'Please enter a valid UK postcode.';
    else if (zone(c.postcode, districts) === 'outside') errors.postcode = OUTSIDE;

    c.collDifferent = input.collDifferent === true || input.collDifferent === 'yes';
    if (c.collDifferent) {
      c.collPostcode = normalisePostcode(input.collPostcode);
      if (c.collAddress1.length < 3) errors.collAddress1 = 'Please enter the pick-up address.';
      if (c.collTown.length < 2) errors.collTown = 'Please enter the town.';
      if (!c.collPostcode) errors.collPostcode = 'Please enter a valid UK postcode.';
      else if (zone(c.collPostcode, districts) === 'outside') errors.collPostcode = OUTSIDE;
    } else {
      c.collAddress1 = c.collAddress2 = c.collTown = '';
      c.collPostcode = '';
    }

    if (opts && opts.liverpoolOnly === false && zone(c.postcode, districts) === 'liverpool' &&
        zone(c.collPostcode || c.postcode, districts) === 'liverpool') {
      errors[c.collDifferent ? 'collPostcode' : 'postcode'] = 'We\'re not taking moves within Liverpool right now. One end of your move needs to be on the Wirral.';
    }

    // Welcome card: only for people who say they're moving home. Answering is optional.
    c.moving = input.moving === 'yes' ? 'Yes' : (input.moving === 'no' ? 'No' : '');
    c.noPost = c.moving === 'Yes' && (input.noPost === true || input.noPost === 'yes');
    c.newAddress1 = c.newAddress2 = c.newTown = c.newPostcode = '';
    if (c.moving === 'Yes' && !c.noPost) {
      if (input.newHome === 'pickup' && c.collDifferent) {
        c.newAddress1 = c.collAddress1; c.newAddress2 = c.collAddress2; c.newTown = c.collTown; c.newPostcode = c.collPostcode || '';
      } else {
        var n1 = clean(input.newAddress1, 120), n2 = clean(input.newAddress2, 120), nt = clean(input.newTown, 60), np = clean(input.newPostcode, 10);
        if (n1 || n2 || nt || np) { // blank is fine: they just won't get a card
          c.newAddress1 = n1; c.newAddress2 = n2; c.newTown = nt; c.newPostcode = normalisePostcode(np) || '';
          if (n1.length < 3) errors.newAddress1 = 'Please enter your new address, or leave all of it blank.';
          if (nt.length < 2) errors.newTown = 'Please enter the town.';
          if (!c.newPostcode) errors.newPostcode = 'Please enter a valid UK postcode.';
        }
      }
    }

    if (input.terms !== true && input.terms !== 'yes') errors.terms = 'Please confirm you agree to the hire terms.';
    c.coupon = c.coupon.toUpperCase().replace(/\s/g, '');
    return { ok: Object.keys(errors).length === 0, errors: errors, clean: c };
  }

  // 07700900123 -> 447700900123 (for WhatsApp links)
  function intlPhone(p) {
    var d = String(p || '').replace(/\D/g, '');
    if (d.indexOf('00') === 0) return d.slice(2);
    if (d.indexOf('0') === 0) return '44' + d.slice(1);
    return d;
  }

  // Stop text that starts with = + - @ being run as a spreadsheet formula.
  function sheetSafe(v) {
    var s = String(v === undefined || v === null ? '' : v);
    return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  }

  return {
    PACKS: PACKS, PACK_ORDER: PACK_ORDER, MIN_WEEKS: MIN_WEEKS, MAX_WEEKS: MAX_WEEKS, DEFAULT_WEEKS: DEFAULT_WEEKS,
    DEFAULT_DISTRICTS: DEFAULT_DISTRICTS, CONTACT_EMAIL: CONTACT_EMAIL,
    price: price, discounted: discounted, formatGBP: formatGBP,
    parseDate: parseDate, addDays: addDays, collectionDate: collectionDate, formatDate: formatDate, toISO: toISO,
    parseWeekdays: parseWeekdays, normalisePostcode: normalisePostcode, inServiceArea: inServiceArea,
    LIVERPOOL_DISTRICTS: LIVERPOOL_DISTRICTS, LIVERPOOL_FEE: LIVERPOOL_FEE, district: district, zone: zone, liverpoolFee: liverpoolFee,
    SLOTS: SLOTS, SLOT_ORDER: SLOT_ORDER, slotText: slotText, parseSlot: parseSlot, parseSlotList: parseSlotList, slotsForDate: slotsForDate,
    checkAvailability: checkAvailability, validateCustomer: validateCustomer, sheetSafe: sheetSafe, intlPhone: intlPhone
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = WCC;
