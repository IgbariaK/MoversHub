// שכבת גישה למסד הנתונים (SQLite, דרך better-sqlite3)
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'movers.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS service_types (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  icon TEXT NOT NULL,
  description TEXT NOT NULL,
  unit TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS addon_services (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  icon TEXT NOT NULL,
  description TEXT NOT NULL,
  default_price INTEGER NOT NULL,
  unit TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS movers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  regions TEXT NOT NULL,           -- JSON array of cities/regions served
  phone TEXT NOT NULL,
  email TEXT,
  founded_year INTEGER,
  description TEXT,
  services TEXT NOT NULL,          -- JSON array of service_types.key
  addon_prices TEXT NOT NULL DEFAULT '{}', -- JSON map addon_key -> price override
  price_factor REAL NOT NULL DEFAULT 1.0,  -- multiplier applied to base price
  rating REAL NOT NULL DEFAULT 4.5,
  reviews_count INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 1,
  color TEXT NOT NULL DEFAULT '#2563eb',
  username TEXT,                   -- שם משתמש לכניסת המוביל למערכת (ריק = אין כניסה)
  password_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  service_type TEXT NOT NULL,
  home_size TEXT,
  from_city TEXT NOT NULL,
  from_address TEXT,
  to_city TEXT NOT NULL,
  to_address TEXT,
  move_date TEXT,
  time_slot TEXT,                     -- morning | noon | evening (ר' constants.TIME_SLOTS) - נקבע כשמוביל מאושר
  floor_from INTEGER DEFAULT 0,
  floor_to INTEGER DEFAULT 0,
  has_elevator INTEGER DEFAULT 0,
  addons TEXT NOT NULL DEFAULT '[]',  -- JSON array of addon_services.key
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'new', -- new | matched | confirmed | cancelled
  chosen_mover_id INTEGER,
  payment_method TEXT NOT NULL DEFAULT 'cash', -- כרגע רק תשלום במזומן
  cancelled_at TEXT,
  cancelled_by TEXT,                  -- 'mover' | 'admin'
  cancellation_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (chosen_mover_id) REFERENCES movers(id)
);

CREATE TABLE IF NOT EXISTS order_quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  mover_id INTEGER NOT NULL,
  base_price INTEGER NOT NULL,
  addons_price INTEGER NOT NULL,
  travel_price INTEGER NOT NULL,
  total_price INTEGER NOT NULL,
  breakdown TEXT NOT NULL DEFAULT '[]', -- JSON array of {label, price}
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (mover_id) REFERENCES movers(id)
);

CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// מיגרציה תוספתית - מוסיפה עמודות חדשות למסדי נתונים קיימים בלי למחוק נתונים
function ensureColumn(table, column, definition) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!existing.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('movers', 'username', 'TEXT');
ensureColumn('movers', 'password_hash', 'TEXT');
ensureColumn('orders', 'time_slot', 'TEXT');
ensureColumn('orders', 'payment_method', "TEXT NOT NULL DEFAULT 'cash'");
ensureColumn('orders', 'cancelled_at', 'TEXT');
ensureColumn('orders', 'cancelled_by', 'TEXT');
ensureColumn('orders', 'cancellation_reason', 'TEXT');

// אינדקס ייחודי לשם משתמש של מוביל (מספר רשומות עם NULL מותר - זה בסדר ב-SQLite)
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_movers_username ON movers(username)');

module.exports = db;
