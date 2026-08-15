// קבועים משותפים לכל האפליקציה
const CITIES = [
  'תל אביב', 'ירושלים', 'חיפה', 'באר שבע', 'נתניה', 'ראשון לציון',
  'פתח תקווה', 'חולון', 'רמת גן', 'אשדוד', 'רחובות', 'הרצליה',
  'כפר סבא', 'מודיעין', 'אילת', 'נהריה', 'טבריה', 'אשקלון',
];

// שעות עבודה: כל מוביל מקבל 3 חלונות הובלה ביום (= עד 3 עבודות ביום)
const TIME_SLOTS = [
  { key: 'morning', label: '08:00-11:00', startHour: 8 },
  { key: 'noon', label: '12:00-15:00', startHour: 12 },
  { key: 'evening', label: '16:00-19:00', startHour: 16 },
];

// ימי עבודה: ראשון-חמישי (JS Date.getDay(): 0=ראשון ... 6=שבת)
const WORKING_DAYS = [0, 1, 2, 3, 4];
const MAX_JOBS_PER_DAY = TIME_SLOTS.length;
const CANCELLATION_WINDOW_HOURS = 24;

module.exports = { CITIES, TIME_SLOTS, WORKING_DAYS, MAX_JOBS_PER_DAY, CANCELLATION_WINDOW_HOURS };
