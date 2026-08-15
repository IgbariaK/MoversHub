const express = require('express');
const router = express.Router();
const { CITIES, TIME_SLOTS } = require('../constants');
const { getHomeSizeOptions, getHomeSizeLabel } = require('../pricing');
const models = require('../models');
const availability = require('../availability');

router.get('/', (req, res) => {
  const serviceTypes = models.getServiceTypes();
  const allMovers = models.listMovers({ sort: 'rating' });
  const featuredMovers = allMovers.slice(0, 6);
  const stats = {
    moverCount: allMovers.length,
    cityCount: CITIES.length,
    avgRating: (allMovers.reduce((sum, m) => sum + m.rating, 0) / (allMovers.length || 1)).toFixed(1),
  };
  res.render('home', { serviceTypes, featuredMovers, stats, cities: CITIES });
});

router.get('/movers', (req, res) => {
  const { service = '', city = '', sort = '' } = req.query;
  const serviceTypes = models.getServiceTypes();
  const movers = models.listMovers({ service, city, sort });
  res.render('movers', {
    movers,
    serviceTypes,
    cities: CITIES,
    filters: { service, city, sort },
    getHomeSizeLabel,
  });
});

router.get('/movers/:id', (req, res) => {
  const mover = models.getMoverById(req.params.id);
  if (!mover) return res.status(404).render('404');
  const serviceTypes = models.getServiceTypes().filter((s) => mover.servicesArr.includes(s.key));
  const addonServices = models.getAddonServices();
  res.render('mover', { mover, serviceTypes, addonServices });
});

router.get('/order', (req, res) => {
  const serviceTypes = models.getServiceTypes();
  const addonServices = models.getAddonServices();
  const homeSizesByService = {};
  serviceTypes.forEach((s) => {
    homeSizesByService[s.key] = getHomeSizeOptions(s.key);
  });
  const preselectedMoverId = req.query.mover_id || '';
  const preselectedService = req.query.service || '';
  const preselectedMover = preselectedMoverId ? models.getMoverById(preselectedMoverId) : null;
  res.render('order', {
    serviceTypes,
    addonServices,
    cities: CITIES,
    homeSizesByService,
    preselectedMoverId,
    preselectedService,
    preselectedMoverName: preselectedMover ? preselectedMover.name : null,
    minDate: nextWorkingDayISO(),
    errors: null,
    formData: {},
  });
});

function nextWorkingDayISO() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  while (!availability.isWorkingDay(d.toISOString().slice(0, 10))) {
    d.setDate(d.getDate() + 1);
  }
  return d.toISOString().slice(0, 10);
}

router.post('/order', (req, res) => {
  const body = req.body;
  const errors = [];
  const required = ['customer_name', 'phone', 'service_type', 'home_size', 'from_city', 'to_city', 'move_date'];
  for (const field of required) {
    if (!body[field] || String(body[field]).trim() === '') errors.push(field);
  }
  if (body.move_date && !errors.includes('move_date') && !availability.isWorkingDay(body.move_date)) {
    errors.push('move_date_not_working_day');
  }

  if (errors.length) {
    const serviceTypes = models.getServiceTypes();
    const addonServices = models.getAddonServices();
    const homeSizesByService = {};
    serviceTypes.forEach((s) => {
      homeSizesByService[s.key] = getHomeSizeOptions(s.key);
    });
    return res.status(400).render('order', {
      serviceTypes,
      addonServices,
      cities: CITIES,
      homeSizesByService,
      preselectedMoverId: '',
      preselectedService: body.service_type || '',
      preselectedMoverName: null,
      minDate: nextWorkingDayISO(),
      errors,
      formData: body,
    });
  }

  const addons = Array.isArray(body.addons) ? body.addons : body.addons ? [body.addons] : [];

  const orderId = models.createOrder({
    customer_name: body.customer_name.trim(),
    phone: body.phone.trim(),
    email: body.email ? body.email.trim() : null,
    service_type: body.service_type,
    home_size: body.home_size,
    from_city: body.from_city,
    from_address: body.from_address || null,
    to_city: body.to_city,
    to_address: body.to_address || null,
    move_date: body.move_date || null,
    floor_from: parseInt(body.floor_from, 10) || 0,
    floor_to: parseInt(body.floor_to, 10) || 0,
    has_elevator: body.has_elevator ? 1 : 0,
    addons: JSON.stringify(addons),
    notes: body.notes || null,
  });

  res.redirect(`/order/${orderId}/results`);
});

router.get('/order/:id/results', (req, res) => {
  const order = models.getOrderById(req.params.id);
  if (!order) return res.status(404).render('404');

  let quotes = models.getQuotesForOrder(order.id);
  if (quotes.length === 0) {
    models.generateQuotesForOrder(order);
    quotes = models.getQuotesForOrder(order.id);
  }

  // עבור כל מוביל בהשוואה, נבדוק אילו חלונות הובלה פנויים לו בתאריך המבוקש
  quotes.forEach((q) => {
    q.availableSlots = availability.getAvailableSlots(q.mover_id, order.move_date);
  });

  const serviceType = models.getServiceType(order.service_type);
  res.render('order-results', {
    order,
    quotes,
    serviceType,
    getHomeSizeLabel,
    timeSlots: TIME_SLOTS,
    bookingError: req.query.error || null,
  });
});

router.post('/order/:id/choose/:moverId', (req, res) => {
  const { time_slot } = req.body;
  const order = models.getOrderById(req.params.id);
  if (!order) return res.status(404).render('404');
  if (!time_slot) {
    return res.redirect(`/order/${req.params.id}/results?error=NO_SLOT`);
  }
  const result = models.chooseMoverForOrder(req.params.id, parseInt(req.params.moverId, 10), order.move_date, time_slot);
  if (!result.ok) {
    return res.redirect(`/order/${req.params.id}/results?error=${result.error}`);
  }
  res.redirect(`/order/${req.params.id}/results`);
});

router.get('/about', (req, res) => {
  const stats = {
    moverCount: models.listMovers().length,
    cityCount: CITIES.length,
  };
  res.render('about', { stats });
});

router.get('/contact', (req, res) => {
  res.render('contact', { sent: false, errors: null, formData: {} });
});

router.post('/contact', (req, res) => {
  const { name, email, message } = req.body;
  if (!name || !email || !message) {
    return res.status(400).render('contact', { sent: false, errors: ['חסרים שדות חובה'], formData: req.body });
  }
  models.saveContactMessage({ name, email, message });
  res.render('contact', { sent: true, errors: null, formData: {} });
});

module.exports = router;
