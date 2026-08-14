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
    populateHomeSizes();
  }
});
