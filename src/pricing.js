// מנוע תמחור והשוואת מחירים בין מובילים

const HOME_SIZES = {
  apartment_move: [
    { key: '1-2', label: '1-2 חדרים' },
    { key: '3', label: '3 חדרים' },
    { key: '4', label: '4 חדרים' },
    { key: '5+', label: '5 חדרים ומעלה' },
  ],
  office_move: [
    { key: 'small', label: 'משרד קטן (עד 5 עמדות)' },
    { key: 'medium', label: 'משרד בינוני (5-20 עמדות)' },
    { key: 'large', label: 'משרד גדול (20+ עמדות)' },
  ],
  small_move: [
    { key: 'few_items', label: 'כמה פריטים בודדים' },
    { key: 'partial', label: 'חלק מדירה / סטודיו' },
  ],
  warehouse_move: [
    { key: 'small', label: 'מחסן/שטח קטן' },
    { key: 'medium', label: 'מחסן בינוני' },
    { key: 'large', label: 'מחסן או מפעל גדול' },
  ],
  storage: [
    { key: 'small', label: 'עד 5 מ״ק' },
    { key: 'medium', label: '5-15 מ״ק' },
    { key: 'large', label: '15 מ״ק ומעלה' },
  ],
};

const BASE_PRICES = {
  apartment_move: { '1-2': 1500, '3': 2200, '4': 2800, '5+': 3600 },
  office_move: { small: 2800, medium: 4500, large: 7000 },
  small_move: { few_items: 500, partial: 950 },
  warehouse_move: { small: 5000, medium: 8000, large: 13000 },
  storage: { small: 900, medium: 1600, large: 2800 },
};

const ROOM_FACTOR = {
  apartment_move: { '1-2': 2, '3': 3, '4': 4, '5+': 6 },
  office_move: { small: 2, medium: 4, large: 7 },
  small_move: { few_items: 1, partial: 2 },
  warehouse_move: { small: 3, medium: 6, large: 10 },
  storage: { small: 2, medium: 4, large: 8 },
};

function getHomeSizeOptions(serviceType) {
  return HOME_SIZES[serviceType] || HOME_SIZES.apartment_move;
}

function getHomeSizeLabel(serviceType, sizeKey) {
  const options = getHomeSizeOptions(serviceType);
  const found = options.find((o) => o.key === sizeKey);
  return found ? found.label : sizeKey;
}

function basePriceFor(serviceType, homeSize) {
  const table = BASE_PRICES[serviceType] || BASE_PRICES.apartment_move;
  const firstKey = Object.keys(table)[0];
  return table[homeSize] ?? table[firstKey];
}

function roomFactorFor(serviceType, homeSize) {
  const table = ROOM_FACTOR[serviceType] || ROOM_FACTOR.apartment_move;
  const firstKey = Object.keys(table)[0];
  return table[homeSize] ?? table[firstKey] ?? 2;
}

/**
 * מחשב הצעת מחיר עבור מוביל נתון בהתאם לפרטי ההזמנה.
 * @param {object} mover - רשומת מוביל מהמסד (עם addon_prices כאובייקט JS)
 * @param {object} order - { service_type, home_size, from_city, to_city, floor_from, floor_to, has_elevator, addons: string[] }
 * @param {object[]} addonDefs - הגדרות addon_services מהמסד
 */
function computeQuote(mover, order, addonDefs) {
  const breakdown = [];
  const base = basePriceFor(order.service_type, order.home_size);
  breakdown.push({ label: 'מחיר בסיס להובלה', price: base });

  let travel = 0;
  if (order.from_city && order.to_city && order.from_city !== order.to_city) {
    travel += 300;
    breakdown.push({ label: 'מעבר בין ערים', price: 300 });
  }
  const moverRegions = mover.regionsArr || [];
  const coversDirectly = mover.city === order.from_city || mover.city === order.to_city || moverRegions.includes(order.from_city) || moverRegions.includes(order.to_city);
  if (!coversDirectly) {
    travel += 250;
    breakdown.push({ label: 'נסיעה מחוץ לאזור הפעילות הקבוע', price: 250 });
  }

  let floorSurcharge = 0;
  if (!order.has_elevator && ['apartment_move', 'office_move', 'small_move'].includes(order.service_type)) {
    const extraFloorsFrom = Math.max(0, (order.floor_from || 0) - 1);
    const extraFloorsTo = Math.max(0, (order.floor_to || 0) - 1);
    floorSurcharge = (extraFloorsFrom + extraFloorsTo) * 80;
    if (floorSurcharge > 0) breakdown.push({ label: 'עלייה בקומות ללא מעלית', price: floorSurcharge });
  }

  const roomFactor = roomFactorFor(order.service_type, order.home_size);
  let addonsTotal = 0;
  const addonOverrides = mover.addon_prices || {};
  const chosenAddons = order.addons || [];
  for (const addonKey of chosenAddons) {
    const def = addonDefs.find((a) => a.key === addonKey);
    if (!def) continue;
    const unitPrice = addonOverrides[addonKey] ?? def.default_price;
    const qty = addonKey === 'crane' ? 1 : roomFactor;
    const price = unitPrice * qty;
    addonsTotal += price;
    breakdown.push({ label: `${def.label} (${def.icon})`, price });
  }

  const subtotal = base + travel + floorSurcharge + addonsTotal;
  const total = Math.round((subtotal * mover.price_factor) / 10) * 10;

  return {
    basePrice: base,
    travelPrice: travel + floorSurcharge,
    addonsPrice: addonsTotal,
    totalPrice: total,
    breakdown,
  };
}

module.exports = {
  HOME_SIZES,
  BASE_PRICES,
  getHomeSizeOptions,
  getHomeSizeLabel,
  basePriceFor,
  roomFactorFor,
  computeQuote,
};
