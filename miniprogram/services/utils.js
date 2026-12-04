function isEmptyValue(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

function decodeQueryValue(value) {
  try { return decodeURIComponent(String(value || '')); }
  catch (_) { return String(value || ''); }
}

module.exports = { isEmptyValue, decodeQueryValue };
