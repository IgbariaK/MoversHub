require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const morgan = require('morgan');

// ודא שהמסד קיים ומאותחל (טבלאות + נתוני דמו)
require('./db');
require('./seed');

const pagesRouter = require('./routes/pages');
const apiRouter = require('./routes/api');
const adminRouter = require('./routes/admin');
const moverRouter = require('./routes/mover');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(morgan('dev'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'movers-hub-dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 4 },
  })
);

app.use((req, res, next) => {
  res.locals.currentPath = req.path;
  res.locals.currentYear = new Date().getFullYear();
  res.locals.isAdmin = !!req.session.adminUsername;
  res.locals.isMover = !!req.session.moverId;
  next();
});

app.use('/', pagesRouter);
app.use('/api', apiRouter);
app.use('/admin', adminRouter);
app.use('/mover', moverRouter);

app.use((req, res) => {
  res.status(404).render('404');
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('שגיאת שרת - נסו שוב מאוחר יותר.');
});

app.listen(PORT, () => {
  console.log(`🚚 movers-hub פועל בכתובת http://localhost:${PORT}`);
});
