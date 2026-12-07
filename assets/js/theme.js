// Runs first on every page, before the page is drawn, so a member's chosen
// colours (light or dark) show straight away without a flash.
// No choice saved = follow the phone or computer's own setting.
(function () {
  try {
    var t = localStorage.getItem('oba_theme');
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  } catch (e) {}
})();
