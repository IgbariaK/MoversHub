// סקריפט לאתחול/רענון מסד הנתונים עם נתוני דמו
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');
const { CITIES } = require('./constants');

const SERVICE_TYPES = [
  {
    key: 'apartment_move',
    label: 'העברת דירה',
    icon: '🏠',
    description: 'העברת דירה מלאה מא\' ועד ת\', כולל פירוק והרכבה בסיסיים של רהיטים.',
    unit: 'לפי גודל הדירה',
    sort_order: 1,
  },
  {
    key: 'office_move',
    label: 'העברת משרד',
    icon: '🏢',
    description: 'פינוי והובלת ציוד משרדי, עמדות עבודה, ארונות וארכיונים עם מינימום זמן השבתה.',
    unit: 'לפי גודל המשרד',
    sort_order: 2,
  },
  {
    key: 'small_move',
    label: 'הובלות קטנות',
    icon: '📦',
    description: 'הובלת פריטים בודדים, דירת סטודיו או כמות קטנה של רהיטים וארגזים.',
    unit: 'לפי כמות הפריטים',
    sort_order: 3,
  },
  {
    key: 'warehouse_move',
    label: 'מחסנים ומפעלים',
    icon: '🏭',
    description: 'פינוי, שינוע והתקנה מחדש של מחסנים, קווי ייצור וציוד תעשייתי כבד.',
    unit: 'הצעת מחיר מותאמת',
    sort_order: 4,
  },
  {
    key: 'storage',
    label: 'אחסנה',
    icon: '🗄️',
    description: 'אחסון תכולה במחסנים מאובטחים ומבוקרי אקלים, לכל תקופה שתרצו.',
    unit: 'מחיר לחודש למ״ק',
    sort_order: 5,
  },
];

const ADDON_SERVICES = [
  {
    key: 'packing',
    label: 'אריזה מקצועית',
    icon: '📦',
    description: 'צוות אריזה מקצועי אורז עבורכם את כל התכולה בחומרים איכותיים.',
    default_price: 250,
    unit: 'לחדר',
    sort_order: 1,
  },
  {
    key: 'disassembly_assembly',
    label: 'פירוק והרכבת רהיטים',
    icon: '🔧',
    description: 'פירוק מקצועי של ארונות, מיטות ומטבחים והרכבה מחדש ביעד.',
    default_price: 300,
    unit: 'לפריט',
    sort_order: 2,
  },
  {
    key: 'crane',
    label: 'הובלות מנוף',
    icon: '🏗️',
    description: 'הרמת רהיטים וארגזים דרך חלון/מרפסת באמצעות מנוף - פתרון לקומות גבוהות.',
    default_price: 650,
    unit: 'לאירוע הובלה',
    sort_order: 3,
  },
  {
    key: 'temp_storage',
    label: 'אחסון זמני',
    icon: '🗄️',
    description: 'אחסון זמני של התכולה במחסן מאובטח בין המעברים.',
    default_price: 150,
    unit: 'למ״ק לחודש',
    sort_order: 4,
  },
];

const NAME_PARTS = [
  'אלון', 'הרים', 'מהיר', 'זהב', 'פרימיום', 'אקספרס', 'ברק', 'נתיב',
  'גשר', 'כוכב', 'ספיר', 'יעד', 'דרך', 'אומן', 'מאסטר', 'פלטינום',
  'ורד', 'אלפא', 'פנינה', 'טוב-לב', 'המילניום', 'הצפון', 'הדרום', 'המרכז',
  'ענק', 'שלם', 'נמר', 'איתן', 'ורד הבירה', 'הצוק',
];

const NAME_TEMPLATES = [
  (w) => `${w} הובלות`,
  (w) => `הובלות ${w}`,
  (w) => `${w} שינוע והובלות`,
  (w) => `${w} מובילים`,
  (w) => `${w} - הובלה ואריזה`,
];

const COLORS = ['#2563eb', '#ea580c', '#059669', '#7c3aed', '#dc2626', '#0891b2', '#ca8a04', '#4f46e5'];

function serviceSubsetFor(index) {
  // כל המובילים מציעים העברת דירה + לפחות שירות נוסף אחד, בתבנית קבועה כדי לשמור על גיוון
  const pattern = index % 6;
  switch (pattern) {
    case 0: return ['apartment_move', 'office_move', 'small_move'];
    case 1: return ['apartment_move', 'small_move'];
    case 2: return ['apartment_move', 'office_move', 'warehouse_move', 'storage'];
    case 3: return ['apartment_move', 'storage'];
    case 4: return ['apartment_move', 'office_move', 'small_move', 'storage'];
    default: return ['apartment_move', 'office_move', 'warehouse_move'];
  }
}

function regionsFor(cityIndex) {
  const out = [];
  for (let offset = 0; offset < 4; offset++) {
    out.push(CITIES[(cityIndex + offset) % CITIES.length]);
  }
  return out;
}

function buildMovers() {
  const movers = [];
  let nameCounter = 0;
  for (let i = 0; i < 42; i++) {
    const part = NAME_PARTS[i % NAME_PARTS.length];
    const template = NAME_TEMPLATES[i % NAME_TEMPLATES.length];
    let name = template(part);
    // הימנעות משמות כפולים
    nameCounter++;
    const cityIndex = i % CITIES.length;
    const city = CITIES[cityIndex];
    const ratingOptions = [3.8, 4.0, 4.1, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 5.0];
    const rating = ratingOptions[i % ratingOptions.length];
    const reviewsCount = 12 + ((i * 17) % 180);
    const priceFactor = +(0.85 + ((i * 7) % 46) / 100).toFixed(2); // 0.85 - 1.30
    const founded = 1998 + (i % 26);
    const services = serviceSubsetFor(i);
    const addonPriceOverride = {};
    if (i % 3 === 0) addonPriceOverride.crane = 600 + (i % 4) * 25;
    if (i % 4 === 0) addonPriceOverride.packing = 220 + (i % 5) * 10;

    movers.push({
      name,
      city,
      regions: JSON.stringify(regionsFor(cityIndex)),
      phone: `05${(i % 9) + 1}-${String(1000000 + i * 137).slice(0, 7)}`,
      email: `office@mover${i + 1}.co.il`,
      founded_year: founded,
      description: `${name} פועלת מ${city} ומשרתת את האזור כבר ${2026 - founded} שנים, עם צוותי הובלה מקצועיים וציוד מתאים לכל סוג עבודה.`,
      services: JSON.stringify(services),
      addon_prices: JSON.stringify(addonPriceOverride),
      price_factor: priceFactor,
      rating,
      reviews_count: reviewsCount,
      verified: i % 5 === 0 ? 0 : 1,
      color: COLORS[i % COLORS.length],
    });
  }
  return movers;
}

function seed() {
  const insertServiceType = db.prepare(`
    INSERT INTO service_types (key, label, icon, description, unit, sort_order)
    VALUES (@key, @label, @icon, @description, @unit, @sort_order)
    ON CONFLICT(key) DO UPDATE SET label=excluded.label, icon=excluded.icon,
      description=excluded.description, unit=excluded.unit, sort_order=excluded.sort_order
  `);
  const insertAddon = db.prepare(`
    INSERT INTO addon_services (key, label, icon, description, default_price, unit, sort_order)
    VALUES (@key, @label, @icon, @description, @default_price, @unit, @sort_order)
    ON CONFLICT(key) DO UPDATE SET label=excluded.label, icon=excluded.icon,
      description=excluded.description, default_price=excluded.default_price,
      unit=excluded.unit, sort_order=excluded.sort_order
  `);

  const txStatic = db.transaction(() => {
    for (const s of SERVICE_TYPES) insertServiceType.run(s);
    for (const a of ADDON_SERVICES) insertAddon.run(a);
  });
  txStatic();

  const moverCount = db.prepare('SELECT COUNT(*) AS c FROM movers').get().c;
  if (moverCount === 0) {
    const insertMover = db.prepare(`
      INSERT INTO movers
        (name, city, regions, phone, email, founded_year, description, services, addon_prices, price_factor, rating, reviews_count, verified, color)
      VALUES
        (@name, @city, @regions, @phone, @email, @founded_year, @description, @services, @addon_prices, @price_factor, @rating, @reviews_count, @verified, @color)
    `);
    const txMovers = db.transaction((rows) => {
      for (const row of rows) insertMover.run(row);
    });
    txMovers(buildMovers());
    console.log(`נזרעו ${buildMovers().length} מובילים.`);
  } else {
    console.log(`מובילים כבר קיימים במסד (${moverCount}), דילוג על זריעת מובילים.`);
  }

  // כל מוביל מקבל כניסה עם שם המשתמש = מספר הטלפון שלו, וסיסמת ברירת מחדל משותפת.
  // מנהל יכול לשנות שם משתמש/סיסמה בכל עת דרך טופס עריכת המוביל.
  const demoPasswordHash = bcrypt.hashSync('mover123', 10);

  // מובילים ללא שם משתמש בכלל (מוביל חדש, או התקנה ראשונית)
  const withoutUsername = db.prepare('SELECT id, phone FROM movers WHERE username IS NULL').all();
  // מובילים ששם המשתמש שלהם הוא עדיין תבנית הדמו הישנה (mover<id>) - ממירים גם אותם לטלפון
  const oldPatternMovers = db
    .prepare("SELECT id, phone FROM movers WHERE username = 'mover' || id")
    .all();
  const toMigrate = [...withoutUsername, ...oldPatternMovers];

  if (toMigrate.length > 0) {
    const updateMoverAuth = db.prepare('UPDATE movers SET username = ?, password_hash = ? WHERE id = ?');
    toMigrate.forEach((m) => {
      updateMoverAuth.run(m.phone, demoPasswordHash, m.id);
    });
    console.log(`הונפקה כניסה (שם משתמש = טלפון, סיסמה: mover123) ל-${toMigrate.length} מובילים.`);
  }

  const adminUsername = process.env.ADMIN_USERNAME || 'admin';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
  const existingAdmin = db.prepare('SELECT id FROM admin_users WHERE username = ?').get(adminUsername);
  if (!existingAdmin) {
    const hash = bcrypt.hashSync(adminPassword, 10);
    db.prepare('INSERT INTO admin_users (username, password_hash) VALUES (?, ?)').run(adminUsername, hash);
    console.log(`נוצר משתמש מנהל: ${adminUsername} / ${adminPassword}`);
  } else {
    console.log('משתמש מנהל כבר קיים.');
  }
}

seed();
console.log('זריעת הנתונים הושלמה בהצלחה.');
