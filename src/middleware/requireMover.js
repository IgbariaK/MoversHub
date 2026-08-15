module.exports = function requireMover(req, res, next) {
  if (req.session && req.session.moverId) return next();
  return res.redirect('/mover/login');
};
