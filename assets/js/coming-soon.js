// Mentors "Coming soon" and FAQ pages: point the life-membership links at the joining page.
(function () {
  if (!(window.OBA && OBA.config && OBA.safeUrl)) return;
  var url = OBA.safeUrl(OBA.config.LIFE_MEMBERSHIP_URL) || '#';
  Array.prototype.forEach.call(document.querySelectorAll('#lm-link, .lm-link'), function (a) { a.href = url; });
})();
