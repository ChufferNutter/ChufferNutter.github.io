/*
 * Paste your Google Apps Script web app URL between the quotes below.
 * It looks like: https://script.google.com/macros/s/AKfy.../exec
 * Until it's filled in, the booking page shows prices but asks people to email you.
 *
 * WHATSAPP_NUMBER: your business WhatsApp number in international format, digits only,
 * e.g. 447700900123 for 07700 900123. Leave it empty to hide the WhatsApp links.
 */
window.WCC_CONFIG = {
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbzqaB7js0A5FqQ55Jgbduk3MZuT15nLEoHGFSn965cidJJ-w5zWy_F5JCS3EwA_TGld/exec',
  WHATSAPP_NUMBER: '',
  // Google review link (Business Profile > Ask for reviews). The QR code on the welcome card opens /review/, which sends people here.
  // While it's empty, /review/ asks people to email instead.
  REVIEW_URL: '',
  // GoatCounter account name. Empty means visits aren't counted.
  GOATCOUNTER_CODE: 'wirralcrateco'
};
