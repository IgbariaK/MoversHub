// אינטראקציות צד לקוח - תפריט נייד, סינון חי, טופס הזמנה דינמי
document.addEventListener('DOMContentLoaded', () => {
  // תפריט נייד
  const navToggle = document.getElementById('navToggle');
  const mainNav = document.getElementById('mainNav');
  if (navToggle && mainNav) {
    navToggle.addEventListener('click', () => mainNav.classList.toggle('open'));
  }

  // סינון אוטומטי בעמוד המובילים - שינוי בכל select שולח את הטופס
  const filtersForm = document.getElementById('filtersForm');
  if (filtersForm) {
    ['filterService', 'filterCity', 'filterSort'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => filtersForm.submit());
    });
  }

  // טופס הזמנה - עדכון דינמי של אפשרויות "גודל" לפי סוג השירות שנבחר
  const serviceSelect = document.getElementById('serviceType');
  const homeSizeSelect = document.getElementById('homeSize');
  if (serviceSelect && homeSizeSelect && window.HOME_SIZES_BY_SERVICE) {
    const populateHomeSizes = (preselect) => {
      const options = window.HOME_SIZES_BY_SERVICE[serviceSelect.value] || [];
      homeSizeSelect.innerHTML = '';
      options.forEach((opt) => {
        const el = document.createElement('option');
        el.value = opt.key;
        el.textContent = opt.label;
        if (preselect && preselect === opt.key) el.selected = true;
        homeSizeSelect.appendChild(el);
      });
    };
    serviceSelect.addEventListener('change', () => populateHomeSizes());
    populateHomeSizes(window.PRESELECTED_HOME_SIZE || null);
  }

  // טופס הזמנה - אזהרה מיידית אם נבחר יום שישי/שבת (אנחנו עובדים א'-ה' בלבד)
  const moveDateInput = document.getElementById('moveDate');
  const moveDateWarning = document.getElementById('moveDateWarning');
  const orderSubmitBtn = document.querySelector('#orderForm button[type=submit]');
  if (moveDateInput && moveDateWarning) {
    const checkWorkingDay = () => {
      if (!moveDateInput.value) return;
      const day = new Date(`${moveDateInput.value}T00:00:00`).getDay();
      const isBadDay = day === 5 || day === 6; // שישי/שבת
      moveDateWarning.hidden = !isBadDay;
      if (orderSubmitBtn) orderSubmitBtn.disabled = isBadDay;
    };
    moveDateInput.addEventListener('change', checkWorkingDay);
    checkWorkingDay();
  }
});
