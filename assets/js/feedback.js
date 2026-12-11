// Feedback page: send feedback, and show the ones the volunteers chose.
(function () {
  var O = window.OBA, el = O.el, $ = O.$, stars = 0;
  var WORDS = ['', 'Poor', 'Could be better', 'Good', 'Very good', 'Excellent'];

  function drawStars() {
    var box = O.clear($('#fb-stars'));
    for (var i = 1; i <= 5; i++) (function (n) {
      box.appendChild(el('button', { type: 'button', class: 'fb-star' + (n <= stars ? ' on' : ''), role: 'radio',
        'aria-checked': n === stars ? 'true' : 'false', 'aria-label': n + ' of 5: ' + WORDS[n],
        onclick: function () { stars = stars === n ? 0 : n; drawStars(); } }, '★'));
    })(i);
    box.appendChild(el('span', { class: 'fb-star-word', text: stars ? WORDS[stars] : 'Tap a star' }));
  }

  function starLine(n) { var s = ''; for (var i = 1; i <= 5; i++) s += i <= n ? '★' : '☆'; return s; }

  function loadWall() {
    O.apiGet({ action: 'feedback' }).then(function (r) {
      var list = (r && r.feedback) || [];
      if (!list.length) return;
      var box = O.clear($('#fb-wall'));
      list.forEach(function (f) {
        var who = [f.name, f.who].filter(Boolean).join(', ') || 'A visitor';
        box.appendChild(el('figure', { class: 'fb-card' },
          f.stars ? el('div', { class: 'fb-card-stars', 'aria-label': f.stars + ' of 5', text: starLine(f.stars) }) : null,
          el('blockquote', { text: f.message }),
          el('figcaption', { text: who + (f.month ? ' · ' + f.month : '') })));
      });
      $('#fb-wall-wrap').hidden = false;
    }).catch(function () {});
  }

  document.addEventListener('DOMContentLoaded', function () {
    drawStars();
    loadWall();
    $('#fb-msg').addEventListener('input', function () { $('#fb-count').textContent = this.value.length; });
    $('#fb-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var box = O.clear($('#fb-msgbox')), msg = $('#fb-msg').value.trim();
      if (msg.length < 10) { box.appendChild(el('p', { class: 'notice err', text: 'Please write a little more (at least a sentence).' })); return; }
      var btn = $('#fb-send'); btn.disabled = true; btn.textContent = 'Sending…';
      O.apiPost({ action: 'feedback', message: msg, stars: stars || null, name: $('#fb-name').value, email: $('#fb-email').value,
        who: $('#fb-who').value, mayShow: $('#fb-show').checked, website: $('#fb-website').value, deviceId: O.deviceId() })
        .then(function (r) {
          if (r && r.success) {
            $('#fb-form').reset(); stars = 0; drawStars(); $('#fb-count').textContent = '0';
            box.appendChild(el('p', { class: 'notice ok', text: r.message }));
          } else box.appendChild(el('p', { class: 'notice err', text: (r && r.message) || 'Could not send. Please try again.' }));
        })
        .catch(function () { box.appendChild(el('p', { class: 'notice err', text: 'Could not send. Please check your connection and try again.' })); })
        .then(function () { btn.disabled = false; btn.textContent = 'Send feedback'; });
    });
  });
})();
