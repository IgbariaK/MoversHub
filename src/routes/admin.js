const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const models = require('../models');
const requireAdmin = require('../middleware/requireAdmin');
const { CITIES } = require('../constants');

router.get('/login', (req, res) => {
  if (req.session.adminUsername) return res.redirect('/admin');
  res.render('admin/login', { error: null });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  const admin = models.getAdminByUsername(username);
  if (!admin || !bcrypt.compareSync(password || '', admin.password_hash)) {
    return res.status(401).render('admin/login', { error: 'שם משתמש או סיסמה שגויים' });
  }
  req.session.adminUsername = admin.username;
  res.redirect('/admin');
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

router.use(requireAdmin);

router.get('/', (req, res) => {
  const movers = models.listMovers();
  const orders = models.listOrders();
  res.render('admin/dashboard', {
    moverCount: movers.length,
    orderCount: orders.length,
    newOrderCount: orders.filter((o) => o.status === 'new').length,
    confirmedOrderCount: orders.filter((o) => o.status === 'confirmed').length,
    recentOrders: orders.slice(0, 8),
  });
});

router.get('/movers', (req, res) => {
  const movers = models.listMovers();
  res.render('admin/movers', { movers });
});

router.get('/movers/new', (req, res) => {
  res.render('admin/mover-form', {
    mover: null,
    serviceTypes: models.getServiceTypes(),
    addonServices: models.getAddonServices(),
    cities: CITIES,
    errors: null,
  });
});

router.post('/movers/new', (req, res) => {
  saveMoverFromBody(req.body);
  res.redirect('/admin/movers');
});

router.get('/movers/:id/edit', (req, res) => {
  const mover = models.getMoverById(req.params.id);
  if (!mover) return res.status(404).send('מוביל לא נמצא');
  res.render('admin/mover-form', {
    mover,
    serviceTypes: models.getServiceTypes(),
    addonServices: models.getAddonServices(),
    cities: CITIES,
    errors: null,
  });
});

router.post('/movers/:id/edit', (req, res) => {
  saveMoverFromBody(req.body, req.params.id);
  res.redirect('/admin/movers');
});

router.post('/movers/:id/delete', (req, res) => {
  models.deleteMover(req.params.id);
  res.redirect('/admin/movers');
});

router.get('/orders', (req, res) => {
  const orders = models.listOrders();
  res.render('admin/orders', { orders });
});

router.get('/orders/:id', (req, res) => {
  const order = models.getOrderById(req.params.id);
  if (!order) return res.status(404).send('הזמנה לא נמצאה');
  const quotes = models.getQuotesForOrder(order.id);
  res.render('admin/order-detail', { order, quotes });
});

function saveMoverFromBody(body, id) {
  const services = Array.isArray(body.services) ? body.services : body.services ? [body.services] : [];
  const regions = (body.regions || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const addonPrices = {};
  ['packing', 'disassembly_assembly', 'crane', 'temp_storage'].forEach((key) => {
    const val = body[`addon_${key}`];
    if (val !== undefined && val !== '') addonPrices[key] = parseInt(val, 10);
  });

  const data = {
    name: body.name,
    city: body.city,
    regions: JSON.stringify(regions.length ? regions : [body.city]),
    phone: body.phone,
    email: body.email || null,
    founded_year: parseInt(body.founded_year, 10) || null,
    description: body.description || '',
    services: JSON.stringify(services),
    addon_prices: JSON.stringify(addonPrices),
    price_factor: parseFloat(body.price_factor) || 1.0,
    rating: parseFloat(body.rating) || 4.5,
    reviews_count: parseInt(body.reviews_count, 10) || 0,
    verified: body.verified ? 1 : 0,
    color: body.color || '#2563eb',
  };

  if (id) {
    models.updateMover(id, data);
  } else {
    models.createMover(data);
  }
}

module.exports = router;
