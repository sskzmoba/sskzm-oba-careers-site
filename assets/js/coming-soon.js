// Mentors "Coming soon" page: point the life-membership link at the joining page.
(function () {
  var a = document.getElementById('lm-link');
  if (a && window.OBA && OBA.config && OBA.safeUrl) a.href = OBA.safeUrl(OBA.config.LIFE_MEMBERSHIP_URL) || '#';
})();
