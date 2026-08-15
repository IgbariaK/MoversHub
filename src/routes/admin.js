const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const models = require('../models');
const requireAdmin = require('../middleware/requireAdmin');
const { CITIES, TIME_SLOTS } = require('../constants');
const { getHomeSizeOptions } = require('../pricing');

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
  try {
    saveMoverFromBody(req.body);
    res.redirect('/admin/movers');
  } catch (err) {
    res.status(400).render('admin/mover-form', {
      mover: null,
      serviceTypes: models.getServiceTypes(),
      addonServices: models.getAddonServices(),
      cities: CITIES,
      errors: [usernameTakenOrGeneric(err)],
    });
  }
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
  try {
    saveMoverFromBody(req.body, req.params.id);
    res.redirect('/admin/movers');
  } catch (err) {
    res.status(400).render('admin/mover-form', {
      mover: models.getMoverById(req.params.id),
      serviceTypes: models.getServiceTypes(),
      addonServices: models.getAddonServices(),
      cities: CITIES,
      errors: [usernameTakenOrGeneric(err)],
    });
  }
});

function usernameTakenOrGeneric(err) {
  if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') return 'שם המשתמש כבר תפוס ע"י מוביל אחר. בחרו שם אחר.';
  return 'שגיאה בשמירת המוביל. נסו שוב.';
}

router.post('/movers/:id/delete', (req, res) => {
  models.deleteMover(req.params.id);
  res.redirect('/admin/movers');
});

router.get('/orders', (req, res) => {
  const orders = models.listOrders();
  res.render('admin/orders', { orders });
});

function homeSizesByService() {
  const serviceTypes = models.getServiceTypes();
  const map = {};
  serviceTypes.forEach((s) => {
    map[s.key] = getHomeSizeOptions(s.key);
  });
  return map;
}

router.get('/orders/new', (req, res) => {
  res.render('admin/order-form', {
    order: null,
    movers: models.listMovers(),
    serviceTypes: models.getServiceTypes(),
    addonServices: models.getAddonServices(),
    cities: CITIES,
    timeSlots: TIME_SLOTS,
    homeSizesByService: homeSizesByService(),
  });
});

router.post('/orders/new', (req, res) => {
  const id = models.adminCreateOrder(orderDataFromBody(req.body));
  res.redirect(`/admin/orders/${id}`);
});

router.get('/orders/:id', (req, res) => {
  const order = models.getOrderById(req.params.id);
  if (!order) return res.status(404).send('הזמנה לא נמצאה');
  const quotes = models.getQuotesForOrder(order.id);
  const chosenMover = order.chosen_mover_id ? models.getMoverById(order.chosen_mover_id) : null;
  res.render('admin/order-detail', { order, quotes, chosenMover, timeSlots: TIME_SLOTS });
});

router.get('/orders/:id/edit', (req, res) => {
  const order = models.getOrderById(req.params.id);
  if (!order) return res.status(404).send('הזמנה לא נמצאה');
  res.render('admin/order-form', {
    order,
    movers: models.listMovers(),
    serviceTypes: models.getServiceTypes(),
    addonServices: models.getAddonServices(),
    cities: CITIES,
    timeSlots: TIME_SLOTS,
    homeSizesByService: homeSizesByService(),
  });
});

router.post('/orders/:id/edit', (req, res) => {
  models.adminUpdateOrder(req.params.id, orderDataFromBody(req.body));
  res.redirect(`/admin/orders/${req.params.id}`);
});

router.post('/orders/:id/cancel', (req, res) => {
  models.adminCancelOrder(req.params.id, req.body.reason || 'בוטל ע"י מנהל האתר');
  res.redirect(req.get('referer') || `/admin/orders/${req.params.id}`);
});

function orderDataFromBody(body) {
  const addons = Array.isArray(body.addons) ? body.addons : body.addons ? [body.addons] : [];
  return {
    customer_name: body.customer_name,
    phone: body.phone,
    email: body.email || null,
    service_type: body.service_type,
    home_size: body.home_size,
    from_city: body.from_city,
    from_address: body.from_address || null,
    to_city: body.to_city,
    to_address: body.to_address || null,
    move_date: body.move_date || null,
    time_slot: body.time_slot || null,
    floor_from: parseInt(body.floor_from, 10) || 0,
    floor_to: parseInt(body.floor_to, 10) || 0,
    has_elevator: body.has_elevator ? 1 : 0,
    addons: JSON.stringify(addons),
    notes: body.notes || null,
    status: body.status || 'confirmed',
    chosen_mover_id: body.chosen_mover_id ? parseInt(body.chosen_mover_id, 10) : null,
  };
}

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
    // ברירת מחדל: שם המשתמש הוא מספר הטלפון של המוביל, וסיסמת ברירת מחדל משותפת - ניתן לשנות ידנית בכל עת
    username: body.username && body.username.trim() ? body.username.trim() : body.phone,
    password_hash: body.password && body.password.trim()
      ? bcrypt.hashSync(body.password.trim(), 10)
      : id
        ? null // בעריכה, שדה ריק = השארת הסיסמה הקיימת
        : bcrypt.hashSync('mover123', 10), // ביצירה, שדה ריק = סיסמת ברירת מחדל
  };

  if (id) {
    models.updateMover(id, data);
  } else {
    models.createMover(data);
  }
}

module.exports = router;
