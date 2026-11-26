export function getCurrencySymbol(currency) {
  if (!currency) return '$';
  const c = String(currency).toUpperCase().trim();
  switch (c) {
    case 'INR':
    case '₹':
    case 'RS':
    case 'RS.':
    case 'RUPEES':
      return '₹';
    case 'EUR':
    case '€':
      return '€';
    case 'GBP':
    case '£':
      return '£';
    case 'CAD':
    case 'C$':
      return 'C$';
    case 'AUD':
    case 'A$':
      return 'A$';
    case 'JPY':
    case '¥':
    case 'CNY':
      return '¥';
    case 'USD':
    case '$':
    case 'US$':
    default:
      return '$';
  }
}

export function formatCurrency(amount, currency = 'USD') {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return '—';
  }
  const symbol = getCurrencySymbol(currency);
  return `${symbol} ${Number(amount).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPercent(val) {
  if (val === null || val === undefined || isNaN(val)) {
    return '—';
  }
  return `${Number(val).toFixed(1)}%`;
}

export function formatWeight(min, max, unit = 'kg') {
  if (min === null && max === null) return 'Any weight';
  if (max === null || max === undefined) return `> ${min} ${unit}`;
  return `${min} - ${max} ${unit}`;
}

export function formatExtractedAt(dateString) {
  if (!dateString) return '—';
  try {
    let str = String(dateString).trim();
    if (!str.endsWith('Z') && !/[+-]\d{2}(:\d{2})?$/.test(str)) {
      str += 'Z';
    }
    const d = new Date(str);
    if (isNaN(d.getTime())) {
      const fallback = new Date(dateString);
      if (isNaN(fallback.getTime())) return '—';
      return formatLocalDate(fallback);
    }
    return formatLocalDate(d);
  } catch {
    return '—';
  }
}

function formatLocalDate(d) {
  const day = String(d.getDate()).padStart(2, '0');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = monthNames[d.getMonth()];
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const formattedHours = String(hours).padStart(2, '0');
  return `${day} ${month} ${year}, ${formattedHours}:${minutes} ${ampm}`;
}

