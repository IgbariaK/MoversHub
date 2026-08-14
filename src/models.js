// שכבת מודלים - שאילתות מסד הנתונים ועיבוד הנתונים
const db = require('./db');
const { computeQuote } = require('./pricing');

function parseMover(row) {
  if (!row) return row;
  return {
    ...row,
    regionsArr: JSON.parse(row.regions || '[]'),
    servicesArr: JSON.parse(row.services || '[]'),
    addon_prices: JSON.parse(row.addon_prices || '{}'),
  };
}

function getServiceTypes() {
  return db.prepare('SELECT * FROM service_types ORDER BY sort_order').all();
}

function getServiceType(key) {
  return db.prepare('SELECT * FROM service_types WHERE key = ?').get(key);
}

function getAddonServices() {
  return db.prepare('SELECT * FROM addon_services ORDER BY sort_order').all();
}

function listMovers({ service, city, sort } = {}) {
  let rows = db.prepare('SELECT * FROM movers').all().map(parseMover);

  if (service) {
    rows = rows.filter((m) => m.servicesArr.includes(service));
  }
  if (city) {
    rows = rows.filter((m) => m.city === city || m.regionsArr.includes(city));
  }

  switch (sort) {
    case 'rating':
      rows.sort((a, b) => b.rating - a.rating || b.reviews_count - a.reviews_count);
      break;
    case 'price':
      rows.sort((a, b) => a.price_factor - b.price_factor);
      break;
    case 'reviews':
      rows.sort((a, b) => b.reviews_count - a.reviews_count);
      break;
    default:
      rows.sort((a, b) => b.verified - a.verified || b.rating - a.rating);
  }
  return rows;
}

function getMoverById(id) {
  const row = db.prepare('SELECT * FROM movers WHERE id = ?').get(id);
  return parseMover(row);
}

function createMover(data) {
  const stmt = db.prepare(`
    INSERT INTO movers (name, city, regions, phone, email, founded_year, description, services, addon_prices, price_factor, rating, reviews_count, verified, color)
    VALUES (@name, @city, @regions, @phone, @email, @founded_year, @description, @services, @addon_prices, @price_factor, @rating, @reviews_count, @verified, @color)
  `);
  return stmt.run(data);
}

function updateMover(id, data) {
  const stmt = db.prepare(`
    UPDATE movers SET
      name=@name, city=@city, regions=@regions, phone=@phone, email=@email,
      founded_year=@founded_year, description=@description, services=@services,
      addon_prices=@addon_prices, price_factor=@price_factor, rating=@rating,
      reviews_count=@reviews_count, verified=@verified, color=@color
    WHERE id=@id
  `);
  return stmt.run({ ...data, id });
}

function deleteMover(id) {
  return db.prepare('DELETE FROM movers WHERE id = ?').run(id);
}

function createOrder(data) {
  const stmt = db.prepare(`
    INSERT INTO orders
      (customer_name, phone, email, service_type, home_size, from_city, from_address,
       to_city, to_address, move_date, floor_from, floor_to, has_elevator, addons, notes, status)
    VALUES
      (@customer_name, @phone, @email, @service_type, @home_size, @from_city, @from_address,
       @to_city, @to_address, @move_date, @floor_from, @floor_to, @has_elevator, @addons, @notes, 'new')
  `);
  const info = stmt.run(data);
  return info.lastInsertRowid;
}

function getOrderById(id) {
  return db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
}

function listOrders() {
  return db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
}

/**
 * מוצא מובילים מתאימים להזמנה, מחשב הצעת מחיר לכל אחד, שומר ומחזיר את התוצאה ממוינת לפי מחיר.
 */
function generateQuotesForOrder(order) {
  const addonDefs = getAddonServices();
  const parsedOrder = {
    ...order,
    addons: JSON.parse(order.addons || '[]'),
  };

  const candidates = listMovers({ service: order.service_type }).filter(
    (m) =>
      m.city === order.from_city ||
      m.city === order.to_city ||
      m.regionsArr.includes(order.from_city) ||
      m.regionsArr.includes(order.to_city)
  );

  // אם אין מספיק מובילים תואמים באזור, נרחיב לכל המובילים שמציעים את סוג השירות
  const pool = candidates.length >= 3 ? candidates : listMovers({ service: order.service_type });

  const insertQuote = db.prepare(`
    INSERT INTO order_quotes (order_id, mover_id, base_price, addons_price, travel_price, total_price, breakdown)
    VALUES (@order_id, @mover_id, @base_price, @addons_price, @travel_price, @total_price, @breakdown)
  `);

  const results = pool.map((mover) => {
    const quote = computeQuote(mover, parsedOrder, addonDefs);
    insertQuote.run({
      order_id: order.id,
      mover_id: mover.id,
      base_price: quote.basePrice,
      addons_price: quote.addonsPrice,
      travel_price: quote.travelPrice,
      total_price: quote.totalPrice,
      breakdown: JSON.stringify(quote.breakdown),
    });
    return { mover, quote };
  });

  results.sort((a, b) => a.quote.totalPrice - b.quote.totalPrice);
  db.prepare("UPDATE orders SET status = 'matched' WHERE id = ?").run(order.id);
  return results.slice(0, 10);
}

function getQuotesForOrder(orderId) {
  const rows = db
    .prepare(
      `SELECT oq.*, m.name AS mover_name, m.city AS mover_city, m.rating AS mover_rating,
              m.reviews_count AS mover_reviews_count, m.color AS mover_color, m.verified AS mover_verified,
              m.phone AS mover_phone
       FROM order_quotes oq
       JOIN movers m ON m.id = oq.mover_id
       WHERE oq.order_id = ?
       ORDER BY oq.total_price ASC`
    )
    .all(orderId);
  return rows.map((r) => ({ ...r, breakdown: JSON.parse(r.breakdown || '[]') }));
}

function chooseMoverForOrder(orderId, moverId) {
  db.prepare("UPDATE orders SET chosen_mover_id = ?, status = 'confirmed' WHERE id = ?").run(moverId, orderId);
}

function getAdminByUsername(username) {
  return db.prepare('SELECT * FROM admin_users WHERE username = ?').get(username);
}

function saveContactMessage({ name, email, message }) {
  db.prepare('INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)').run(name, email, message);
}

module.exports = {
  parseMover,
  getServiceTypes,
  getServiceType,
  getAddonServices,
  listMovers,
  getMoverById,
  createMover,
  updateMover,
  deleteMover,
  createOrder,
  getOrderById,
  listOrders,
  generateQuotesForOrder,
  getQuotesForOrder,
  chooseMoverForOrder,
  getAdminByUsername,
  saveContactMessage,
};
