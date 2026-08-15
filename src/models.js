// שכבת מודלים - שאילתות מסד הנתונים ועיבוד הנתונים
const db = require('./db');
const { computeQuote } = require('./pricing');
const availability = require('./availability');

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
    INSERT INTO movers (name, city, regions, phone, email, founded_year, description, services, addon_prices, price_factor, rating, reviews_count, verified, color, username, password_hash)
    VALUES (@name, @city, @regions, @phone, @email, @founded_year, @description, @services, @addon_prices, @price_factor, @rating, @reviews_count, @verified, @color, @username, @password_hash)
  `);
  return stmt.run(data);
}

function updateMover(id, data) {
  // אם לא נשלחה סיסמה חדשה, שומרים על הסיסמה הקיימת
  const setPasswordClause = data.password_hash ? 'password_hash=@password_hash,' : '';
  const stmt = db.prepare(`
    UPDATE movers SET
      name=@name, city=@city, regions=@regions, phone=@phone, email=@email,
      founded_year=@founded_year, description=@description, services=@services,
      addon_prices=@addon_prices, price_factor=@price_factor, rating=@rating,
      reviews_count=@reviews_count, verified=@verified, color=@color, username=@username
      ${setPasswordClause ? ',' + setPasswordClause.replace(/,$/, '') : ''}
    WHERE id=@id
  `);
  return stmt.run({ ...data, id });
}

/** מוחק מוביל בבטחה - מנקה קודם הצעות מחיר ומשייך מחדש הזמנות שבחרו בו, כדי לא לשבור מפתחות זרים */
function deleteMover(id) {
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM order_quotes WHERE mover_id = ?').run(id);
    db.prepare('UPDATE orders SET chosen_mover_id = NULL WHERE chosen_mover_id = ?').run(id);
    db.prepare('DELETE FROM movers WHERE id = ?').run(id);
  });
  tx();
}

function getMoverByUsername(username) {
  const row = db.prepare('SELECT * FROM movers WHERE username = ?').get(username);
  return parseMover(row);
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

/**
 * לקוח בוחר מוביל ספציפי מתוך ההשוואה + חלון הובלה פנוי. משבץ באופן אטומי (ר' availability.bookSlot).
 * מחזיר { ok: true } או { ok: false, error: 'NOT_WORKING_DAY' | 'SLOT_TAKEN' }
 */
function chooseMoverForOrder(orderId, moverId, dateStr, slotKey) {
  try {
    availability.bookSlot({ orderId, moverId, dateStr, slotKey });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function getAdminByUsername(username) {
  return db.prepare('SELECT * FROM admin_users WHERE username = ?').get(username);
}

function saveContactMessage({ name, email, message }) {
  db.prepare('INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)').run(name, email, message);
}

/** כל ההזמנות המשובצות למוביל נתון, הקרובות קודם */
function listOrdersForMover(moverId) {
  return db
    .prepare(
      `SELECT * FROM orders
       WHERE chosen_mover_id = ?
       ORDER BY (move_date IS NULL) ASC, move_date ASC, time_slot ASC, created_at DESC`
    )
    .all(moverId);
}

/** ביטול הזמנה ע"י המוביל - חסום פחות מ-24 שעות לפני מועד ההובלה */
function moverCancelOrder(orderId, moverId, reason) {
  const order = getOrderById(orderId);
  if (!order || order.chosen_mover_id !== Number(moverId)) return { ok: false, error: 'NOT_FOUND' };
  if (order.status === 'cancelled') return { ok: false, error: 'ALREADY_CANCELLED' };
  if (!availability.canCancel(order)) return { ok: false, error: 'TOO_LATE' };
  db.prepare(
    "UPDATE orders SET status = 'cancelled', cancelled_at = datetime('now'), cancelled_by = 'mover', cancellation_reason = ? WHERE id = ?"
  ).run(reason || null, orderId);
  return { ok: true };
}

/** ביטול הזמנה ע"י מנהל - ללא הגבלת 24 שעות */
function adminCancelOrder(orderId, reason) {
  db.prepare(
    "UPDATE orders SET status = 'cancelled', cancelled_at = datetime('now'), cancelled_by = 'admin', cancellation_reason = ? WHERE id = ?"
  ).run(reason || null, orderId);
}

/** עדכון מלא של הזמנה ע"י מנהל - כולל שיוך מוביל/תאריך/שעה, ללא בדיקות זמינות (שליטה מלאה) */
function adminUpdateOrder(orderId, data) {
  db.prepare(
    `UPDATE orders SET
       customer_name=@customer_name, phone=@phone, email=@email, service_type=@service_type,
       home_size=@home_size, from_city=@from_city, from_address=@from_address, to_city=@to_city,
       to_address=@to_address, move_date=@move_date, time_slot=@time_slot, floor_from=@floor_from,
       floor_to=@floor_to, has_elevator=@has_elevator, addons=@addons, notes=@notes, status=@status,
       chosen_mover_id=@chosen_mover_id
     WHERE id=@id`
  ).run({ ...data, id: orderId });
}

/** יצירת הזמנה ידנית ע"י מנהל - משובצת ישירות למוביל/תאריך/שעה, בלי שלב השוואת המחירים */
function adminCreateOrder(data) {
  const stmt = db.prepare(`
    INSERT INTO orders
      (customer_name, phone, email, service_type, home_size, from_city, from_address, to_city, to_address,
       move_date, time_slot, floor_from, floor_to, has_elevator, addons, notes, status, chosen_mover_id)
    VALUES
      (@customer_name, @phone, @email, @service_type, @home_size, @from_city, @from_address, @to_city, @to_address,
       @move_date, @time_slot, @floor_from, @floor_to, @has_elevator, @addons, @notes, @status, @chosen_mover_id)
  `);
  return stmt.run(data).lastInsertRowid;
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
  getMoverByUsername,
  createOrder,
  getOrderById,
  listOrders,
  generateQuotesForOrder,
  getQuotesForOrder,
  chooseMoverForOrder,
  getAdminByUsername,
  saveContactMessage,
  listOrdersForMover,
  moverCancelOrder,
  adminCancelOrder,
  adminUpdateOrder,
  adminCreateOrder,
};
