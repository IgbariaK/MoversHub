const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const models = require('../models');
const availability = require('../availability');
const requireMover = require('../middleware/requireMover');
const { getHomeSizeLabel } = require('../pricing');
const { TIME_SLOTS } = require('../constants');

router.get('/login', (req, res) => {
  if (req.session.moverId) return res.redirect('/mover');
  res.render('mover/login', { error: null });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  const mover = models.getMoverByUsername((username || '').trim());
  if (!mover || !mover.password_hash || !bcrypt.compareSync(password || '', mover.password_hash)) {
    return res.status(401).render('mover/login', { error: 'שם משתמש או סיסמה שגויים' });
  }
  req.session.moverId = mover.id;
  req.session.moverName = mover.name;
  res.redirect('/mover');
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/mover/login'));
});

router.use(requireMover);

function slotLabel(key) {
  const s = TIME_SLOTS.find((t) => t.key === key);
  return s ? s.label : key;
}

router.get('/', (req, res) => {
  const mover = models.getMoverById(req.session.moverId);
  const orders = models.listOrdersForMover(mover.id).map((o) => ({
    ...o,
    addonsArr: JSON.parse(o.addons || '[]'),
    canCancel: o.status === 'confirmed' && availability.canCancel(o),
    homeSizeLabel: getHomeSizeLabel(o.service_type, o.home_size),
    slotLabel: o.time_slot ? slotLabel(o.time_slot) : null,
  }));
  const upcoming = orders.filter((o) => o.status === 'confirmed');
  const cancelled = orders.filter((o) => o.status === 'cancelled');
  res.render('mover/dashboard', { mover, upcoming, cancelled, allCount: orders.length, error: req.query.error || null });
});

router.post('/orders/:id/cancel', (req, res) => {
  const reason = req.body.reason || null;
  const result = models.moverCancelOrder(req.params.id, req.session.moverId, reason);
  if (!result.ok) {
    const messages = {
      NOT_FOUND: 'ההזמנה לא נמצאה או אינה משויכת אליכם.',
      ALREADY_CANCELLED: 'ההזמנה כבר בוטלה.',
      TOO_LATE: 'לא ניתן לבטל פחות מ-24 שעות לפני מועד ההובלה. צרו קשר עם התמיכה.',
    };
    return res.redirect(`/mover?error=${encodeURIComponent(messages[result.error] || 'שגיאה')}`);
  }
  res.redirect('/mover');
});

module.exports = router;
