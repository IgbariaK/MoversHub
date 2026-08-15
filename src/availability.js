// מנוע זמינות ותיאום לוח זמנים - ימי עבודה, חלונות הובלה (עד 3 ביום) וחוק ביטול 24 שעות
const db = require('./db');
const { TIME_SLOTS, WORKING_DAYS, CANCELLATION_WINDOW_HOURS } = require('./constants');

function isWorkingDay(dateStr) {
  if (!dateStr) return false;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return false;
  return WORKING_DAYS.includes(d.getDay());
}

function getBookedSlotKeys(moverId, dateStr) {
  const rows = db
    .prepare(
      `SELECT time_slot FROM orders
       WHERE chosen_mover_id = ? AND move_date = ? AND status != 'cancelled' AND time_slot IS NOT NULL`
    )
    .all(moverId, dateStr);
  return rows.map((r) => r.time_slot);
}

/** מחזיר את חלונות ההובלה הפנויים של מוביל בתאריך נתון (ריק אם יום לא עובד / כל החלונות תפוסים) */
function getAvailableSlots(moverId, dateStr) {
  if (!isWorkingDay(dateStr)) return [];
  const booked = getBookedSlotKeys(moverId, dateStr);
  return TIME_SLOTS.filter((s) => !booked.includes(s.key));
}

function isMoverFullyBooked(moverId, dateStr) {
  return isWorkingDay(dateStr) && getAvailableSlots(moverId, dateStr).length === 0;
}

function slotStartDateTime(dateStr, slotKey) {
  const slot = TIME_SLOTS.find((s) => s.key === slotKey);
  if (!dateStr || !slot) return null;
  const dt = new Date(`${dateStr}T${String(slot.startHour).padStart(2, '0')}:00:00`);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/** האם עדיין מותר לבטל (למוביל) - true אם אין תאריך/שעה משובצים, או שנותרות מעל 24 שעות */
function canCancel(order) {
  const start = slotStartDateTime(order.move_date, order.time_slot);
  if (!start) return true;
  const hoursUntil = (start.getTime() - Date.now()) / (1000 * 60 * 60);
  return hoursUntil >= CANCELLATION_WINDOW_HOURS;
}

/**
 * משבץ הזמנה למוביל בתאריך/שעה מסוימים תוך בדיקת זמינות אטומית (עסקה),
 * כדי למנוע מצב שבו שני לקוחות "תופסים" את אותו החלון בו-זמנית.
 * זורק שגיאה עם קוד ב-message אם לא ניתן לשבץ.
 */
function bookSlot({ orderId, moverId, dateStr, slotKey }) {
  const tx = db.transaction(() => {
    if (!isWorkingDay(dateStr)) {
      throw new Error('NOT_WORKING_DAY');
    }
    const stillAvailable = getAvailableSlots(moverId, dateStr).some((s) => s.key === slotKey);
    if (!stillAvailable) {
      throw new Error('SLOT_TAKEN');
    }
    db.prepare(
      `UPDATE orders SET chosen_mover_id = ?, move_date = ?, time_slot = ?, status = 'confirmed'
       WHERE id = ?`
    ).run(moverId, dateStr, slotKey, orderId);
  });
  tx();
}

module.exports = {
  isWorkingDay,
  getAvailableSlots,
  isMoverFullyBooked,
  slotStartDateTime,
  canCancel,
  bookSlot,
};
