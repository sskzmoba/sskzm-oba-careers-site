// On phones, a video marked data-full-on-phone opens full screen when played.
// iPhones do this by themselves because the video has no playsinline.
(function () {
  var phone = window.matchMedia('(max-width: 700px)');
  Array.prototype.forEach.call(document.querySelectorAll('video[data-full-on-phone]'), function (v) {
    v.addEventListener('play', function () {
      if (!phone.matches || document.fullscreenElement || document.webkitFullscreenElement) return;
      try {
        var p = v.requestFullscreen ? v.requestFullscreen() : v.webkitRequestFullscreen ? v.webkitRequestFullscreen() : null;
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    });
  });
})();
