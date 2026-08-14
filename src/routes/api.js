const express = require('express');
const router = express.Router();
const models = require('../models');
const { getHomeSizeOptions } = require('../pricing');

// GET /api/movers?service=&city=&sort=  -> רשימת מובילים לסינון חי בעמוד המובילים
router.get('/movers', (req, res) => {
  const { service = '', city = '', sort = '' } = req.query;
  const movers = models.listMovers({ service, city, sort }).map((m) => ({
    id: m.id,
    name: m.name,
    city: m.city,
    regions: m.regionsArr,
    services: m.servicesArr,
    rating: m.rating,
    reviews_count: m.reviews_count,
    verified: !!m.verified,
    color: m.color,
    price_factor: m.price_factor,
  }));
  res.json({ movers });
});

// GET /api/home-sizes/:service -> אפשרויות גודל עבור סוג שירות (לטופס הדינמי)
router.get('/home-sizes/:service', (req, res) => {
  res.json({ options: getHomeSizeOptions(req.params.service) });
});

module.exports = router;
