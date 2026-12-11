// Mentors page: email-code login, question board, mentors list,
// WhatsApp-style conversations, profile.
(function () {
  var O = window.OBA, el = O.el, $ = O.$;
  var TOKEN_KEY = 'oba_m_token';
  var TABS = ['questions', 'find', 'inbox', 'profile'];
  var HASH = { questions: 'questions', find: 'mentors', inbox: 'messages', profile: 'profile' };
  var me = null, options = null, mentors = [], pollTimer = null, openThreadId = null;
  var qData = null, qSection = null, qFieldsFilled = false;
  var drafts = {}, replyTo = {};            // per conversation: unsent text and the message being replied to
  var wide = window.matchMedia('(min-width: 900px)');

  var preload = {}, mentorKey = null, fieldsFilled = false;
  function token() { return O.store(TOKEN_KEY); }
  // Field filter options come from the server list (sent with m_me), so they always match.
  function fillFieldFilter() {
    if (fieldsFilled || !options || !options.fields) return;
    var sel = $('#m-field');
    options.fields.forEach(function (f) { sel.appendChild(el('option', { value: f, text: f })); });
    fieldsFilled = true;
  }
  function call(action, body) {
    return O.apiPost(Object.assign({ action: action, token: token() }, body || {})).then(function (r) {
      if (r && r.code === 'login') { O.store(TOKEN_KEY, null); showOut(); O.toast('Please log in again.'); throw new Error('login'); }
      return r;
    });
  }
  function initials(name) { return String(name || '?').split(/\s+/).filter(String).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); }
  function firstName(name) {
    var w = String(name || '').replace(/\s*\(.*?\)\s*/g, ' ').split(/\s+/).filter(function (x) { return x && !/\.$/.test(x) && !/^(Col|Cdr|Capt|Maj|Lt|Gen|Brig|Dr|Prof|Sri|Shri|Mr)$/i.test(x); });
    return w[0] || String(name || '').split(' ')[0] || 'them';
  }
  function plural(n, one, many) { return n === 1 ? one : many; }
  function skeleton(box, n) { for (var i = 0; i < (n || 2); i++) box.appendChild(el('div', { class: 'skeleton' })); }
  function micTip() { return el('small', { class: 'mic-tip', text: 'Tip: tap the 🎤 on your keyboard to speak instead of typing.' }); }

  // ---------- Public stats ----------
  function loadStats() {
    O.apiPost({ action: 'm_publicStats' }).then(function (s) {
      var box = O.clear($('#m-stats'));
      if (!s || !s.success) return;
      var fields = Object.keys(s.byField || {}).length;
      box.appendChild(el('span', {}, el('b', { text: String(s.mentors) }), plural(s.mentors, 'mentor', 'mentors')));
      if (fields) box.appendChild(el('span', {}, el('b', { text: String(fields) }), plural(fields, 'area', 'areas')));
      if (s.conversations) box.appendChild(el('span', {}, el('b', { text: String(s.conversations) }), plural(s.conversations, 'conversation so far', 'conversations so far')));
    }).catch(function () {});
  }

  // ---------- Login ----------
  function showOut() {
    stopPoll();
    if (!$('#m-stats').firstChild) loadStats();
    $('#view-out').hidden = false; $('#view-in').hidden = true;
    document.body.classList.remove('m-in');
  }
  function loginErr(msg) { var b = $('#login-err'); b.textContent = msg || ''; b.hidden = !msg; }

  function sendCode(e) {
    e.preventDefault(); loginErr('');
    var email = $('#email').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { loginErr('Please check the email address.'); return; }
    var btn = $('#send-code'); btn.disabled = true; btn.textContent = 'Sending…';
    O.apiPost({ action: 'm_requestCode', email: email }).then(function (r) {
      btn.disabled = false; btn.textContent = 'Email me a code';
      if (!r.success) { loginErr(r.message); return; }
      O.store('oba_m_email', email);
      $('#code-msg').textContent = r.message;
      $('#login-form').hidden = true; $('#code-form').hidden = false; $('#code').focus();
    }).catch(function () { btn.disabled = false; btn.textContent = 'Email me a code'; loginErr('Could not connect. Please try again.'); });
  }
  function verify(e) {
    e.preventDefault(); loginErr('');
    var code = $('#code').value.replace(/\D/g, '');
    if (code.length !== 6) { loginErr('The code has 6 digits.'); return; }
    O.apiPost({ action: 'm_verifyCode', email: $('#email').value.trim(), code: code }).then(function (r) {
      if (!r.success) { loginErr(r.message); return; }
      O.store(TOKEN_KEY, r.token);
      $('#code').value = ''; $('#code-form').hidden = true; $('#login-form').hidden = false;
      start();
    }).catch(function () { loginErr('Could not connect. Please try again.'); });
  }

  // ---------- Logged in ----------
  function start() {
    if (!token()) { showOut(); return; }
    // One call brings the profile, questions and conversations, so the page opens faster.
    call('m_me', { with: ['questions', 'inbox'] }).then(function (r) {
      if (!r.success) { showOut(); return; }
      me = r; options = r.options;
      preload.questions = r.questions || null; preload.inbox = r.inbox || null;
      fillFieldFilter();
      $('#view-out').hidden = true; $('#view-in').hidden = false;
      document.body.classList.add('m-in');
      $('#hello').textContent = 'Welcome, ' + r.member.name + (r.member.batch ? ' (' + r.member.batch + ')' : '') + '.';
      setUnread(r.unread); setQBadge(r.questionsForMe);
      fillProfileForm();
      // Links in our emails open a conversation (#t=...) or a tab (#questions).
      var h = location.hash, tm = h.match(/^#t=([\w-]+)/);
      if (!r.profile) { showTab('profile'); return; }
      if (tm) { showTab('inbox'); openThread(decodeURIComponent(tm[1])); return; }   // showTab leaves #messages behind it, so Back returns to the list
      var want = null;
      TABS.forEach(function (t) { if (h === '#' + HASH[t] || h === '#' + t) want = t; });
      showTab(want || (r.unread ? 'inbox' : 'questions'));
    }).catch(function () {});
  }
  function badge(sel, n, title) {
    Array.prototype.forEach.call(document.querySelectorAll(sel), function (b) { b.hidden = !n; b.textContent = n > 9 ? '9+' : String(n || ''); b.title = n && title ? n + ' ' + title : ''; });
  }
  function setUnread(n) { badge('#unread, #unread2', n, 'unread'); }
  function setQBadge(n) { badge('#qbadge, #qbadge2', n, 'waiting in your areas'); }

  function showTab(name) {
    TABS.forEach(function (t) {
      $('#tab-' + t).setAttribute('aria-selected', t === name ? 'true' : 'false');
      $('#pane-' + t).hidden = t !== name;
    });
    history.replaceState(null, '', '#' + HASH[name]);
    Array.prototype.forEach.call(document.querySelectorAll('.m-tabbar [data-tab]'), function (b) { b.setAttribute('aria-selected', b.getAttribute('data-tab') === name ? 'true' : 'false'); });
    stopPoll();
    if (name !== 'inbox') openThreadId = null;
    if (name === 'questions') loadQuestions();
    if (name === 'find') loadMentors();
    if (name === 'inbox') { closeThreadView(); loadInbox(); }
  }

  // ---------- Questions ----------
  var SECTIONS = [['waiting', 'Waiting for a Kazak'], ['open', 'Open'], ['answered', 'Answered']];
  var EMPTY = {
    waiting: ['Nothing is waiting', 'Every question has someone helping. Thank you, mentors!'],
    open: ['No open questions right now', 'Have something on your mind? Tap “Ask a question” above.'],
    answered: ['Nothing here yet', 'Questions that mentors have taken up stay here for 60 days.']
  };
  // Shows what we already have at once, then refreshes in the background.
  function loadQuestions() {
    var list = $('#q-list'), pre = preload.questions;
    preload.questions = null;
    if (pre) { gotQuestions(pre); return; }
    if (qData) renderQuestions(); else skeleton(O.clear(list), 2);
    call('m_questions').then(gotQuestions).catch(function () {});
  }
  function gotQuestions(r) {
    var list = $('#q-list');
    if (!r.success) { O.clear(list).appendChild(el('p', { class: 'notice err', text: r.message })); return; }
    qData = r;
    if (!qSection) qSection = r.is_mentor && r.questions.some(function (q) { return q.section === 'waiting'; }) ? 'waiting' : 'open';
    fillQFields();
    renderQuestions();
  }
  function fillQFields() {
    if (qFieldsFilled || !options) return;
    var sel = $('#q-field');
    if (qData && qData.is_mentor) sel.appendChild(el('option', { value: '__mine', text: 'My areas' }));
    options.fields.forEach(function (f) { sel.appendChild(el('option', { value: f, text: f })); });
    if (qData && qData.is_mentor) sel.value = '__mine';
    qFieldsFilled = true;
  }
  function qFiltered() {
    var f = $('#q-field').value;
    return qData.questions.filter(function (q) {
      if (!f) return true;
      if (f === '__mine') return q.mine || qData.my_fields.indexOf(q.field) !== -1;
      return q.field === f;
    });
  }
  function renderQuestions() {
    if (!qData) return;
    var all = qFiltered();
    var bar = O.clear($('#q-sections'));
    SECTIONS.forEach(function (s) {
      var n = all.filter(function (q) { return q.section === s[0]; }).length;
      bar.appendChild(el('button', { type: 'button', class: 'q-sec' + (s[0] === 'waiting' && n ? ' warn' : ''), 'aria-pressed': qSection === s[0] ? 'true' : 'false',
        onclick: function () { qSection = s[0]; renderQuestions(); } }, s[1], el('span', { class: 'n', text: String(n) })));
    });
    var list = O.clear($('#q-list'));
    if (!qData.is_mentor && qSection !== 'answered') list.appendChild(el('p', { class: 'q-note' },
      'Could you help with any of these? Tick “I can guide other Kazaks” in your ',
      el('button', { type: 'button', class: 'linklike', onclick: function () { showTab('profile'); } }, 'Profile'), '.'));
    var items = all.filter(function (q) { return q.section === qSection; });
    if (qSection === 'waiting' && items.length) list.appendChild(el('p', { class: 'q-note', text: 'No mentor has offered to help with these for a week or more. Can you?' }));
    if (!items.length) { list.appendChild(el('div', { class: 'empty' }, el('h3', { text: EMPTY[qSection][0] }), el('p', { text: EMPTY[qSection][1] }))); return; }
    items.forEach(function (q) { list.appendChild(qCard(q)); });
  }
  function whoAsked(q) {
    if (q.mine) return 'Your question' + (q.name_hidden ? '. Your name is hidden.' : '');
    return q.name ? q.name + ', batch ' + q.batch : 'A Kazak from batch ' + q.batch + ' (name hidden)';
  }
  function helpersText(q) {
    if (!q.helpers.length) return q.section === 'waiting' ? 'No one has offered to help yet.' : 'No one yet.';
    return 'Helping: ' + q.helpers.map(function (h) { return h.name + ' (' + h.batch + ')'; }).join(', ');
  }
  function qCard(q) {
    var actions = el('div', { class: 'q-actions' });
    if (q.my_thread) actions.appendChild(el('button', { class: 'btn btn-navy', type: 'button', onclick: function () { goThread(q.my_thread); } }, 'Open our conversation'));
    else if (q.can_take) actions.appendChild(el('button', { class: 'btn btn-navy', type: 'button', onclick: function () { take(q); } }, 'I can help'));
    if (q.mine && q.section !== 'answered' && q.helpers.length) actions.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { enough(q); } }, 'I have enough help'));
    if (q.mine) actions.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { removeQ(q); } }, 'Take it off the board'));
    if (q.section === 'answered' && !q.mine) q.helpers.forEach(function (h) {
      if (h.listed && (!me.profile || h.id !== me.profile.id)) actions.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { askMentor({ id: h.id, name: h.name, batch: h.batch, headline: '' }); } }, 'Similar question? Ask ' + firstName(h.name)));
    });
    if (!q.mine) actions.appendChild(el('button', { class: 'btn btn-ghost q-report', type: 'button', onclick: function () { reportQ(q); } }, 'Report'));
    return el('article', { class: 'q-card' + (q.mine ? ' mine' : '') + (q.section === 'waiting' ? ' waiting' : '') },
      el('div', { class: 'q-top' }, el('span', { class: 'pill', text: q.field }), el('span', { class: 'q-when', text: O.ago(q.at) })),
      el('p', { class: 'q-body', text: q.body }),
      el('div', { class: 'q-who', text: whoAsked(q) }),
      el('div', { class: 'q-help' + (q.helpers.length ? ' has' : ''), text: helpersText(q) }),
      actions);
  }
  function take(q) {
    if (!confirm('Offer to help with this question?\n\nA private conversation with the Kazak who asked will start, and they will get an email.')) return;
    call('m_take', { questionId: q.id }).then(function (r) {
      if (!r.success) { O.toast(r.message); if (r.code === 'mentor') showTab('profile'); else loadQuestions(); return; }
      O.toast(r.message);
      goThread(r.threadId);
    }).catch(function () {});
  }
  function enough(q) {
    if (!confirm('Mark this question as answered? No new mentors will be able to take it. Your conversations carry on.')) return;
    call('m_questionEnough', { questionId: q.id }).then(function (r) { O.toast(r.message); loadQuestions(); }).catch(function () {});
  }
  function removeQ(q) {
    if (!confirm('Take your question off the board? Any conversations about it carry on.')) return;
    call('m_questionRemove', { questionId: q.id }).then(function (r) { O.toast(r.message); loadQuestions(); }).catch(function () {});
  }
  function reportQ(q) {
    var why = prompt('Tell the OBA team, in confidence, what is wrong with this question:');
    if (!why) return;
    call('m_questionReport', { questionId: q.id, reason: why }).then(function (r) { O.toast(r.message); loadQuestions(); }).catch(function () {});
  }

  // Ask a question: three short steps.
  var askStep = 1, askField = '';
  function openAsk() {
    if (!me.profile) { showTab('profile'); O.toast('Set up your profile first. It takes a minute.'); return; }
    askField = ''; $('#ask-body').value = '';
    document.querySelector('#ask-form input[value="show"]').checked = true;
    var box = O.clear($('#ask-fields'));
    options.fields.forEach(function (f) {
      box.appendChild(el('button', { type: 'button', class: 'ask-field', role: 'radio', 'aria-checked': 'false', 'data-field': f,
        onclick: function () { askField = f; markField(); askGo(2); } }, f));
    });
    askGo(1);
    $('#ask-dlg').showModal();
  }
  function markField() {
    Array.prototype.forEach.call(document.querySelectorAll('.ask-field'), function (b) { b.setAttribute('aria-checked', b.getAttribute('data-field') === askField ? 'true' : 'false'); });
  }
  function askErr(msg) { var b = $('#ask-err'); b.textContent = msg || ''; b.hidden = !msg; }
  function askGo(n) {
    askStep = n; askErr('');
    [1, 2, 3].forEach(function (i) { $('#ask-' + i).hidden = i !== n; });
    $('#ask-stepno').textContent = 'Step ' + n + ' of 3' + (askField && n > 1 ? '. ' + askField : '');
    $('#ask-back').textContent = n === 1 ? 'Cancel' : 'Back';
    var next = $('#ask-next');
    next.hidden = n === 1 && !askField;
    next.textContent = n === 3 ? 'Send my question' : 'Next';
    if (n === 2) setTimeout(function () { $('#ask-body').focus(); }, 50);
    if (n === 3) {
      var hide = document.querySelector('#ask-form input[name="ask-name"]:checked').value === 'hide';
      O.clear($('#ask-preview')).appendChild(el('div', {},
        el('p', { class: 'q-preview-h', text: 'This is how it will look:' }),
        el('div', { class: 'q-top' }, el('span', { class: 'pill', text: askField })),
        el('p', { class: 'q-body', text: $('#ask-body').value.trim() }),
        el('div', { class: 'q-who', text: hide ? 'A Kazak from batch ' + me.member.batch + ' (name hidden)' : me.member.name + ', batch ' + me.member.batch })));
    }
  }
  function askNext() {
    if (askStep === 1) { if (askField) askGo(2); return; }
    if (askStep === 2) {
      if ($('#ask-body').value.trim().length < 20) { askErr('Please write a little more, so a mentor can understand your question.'); return; }
      askGo(3); return;
    }
    var btn = $('#ask-next'); btn.disabled = true;
    var hide = document.querySelector('#ask-form input[name="ask-name"]:checked').value === 'hide';
    call('m_ask', { field: askField, body: $('#ask-body').value.trim(), showName: !hide }).then(function (r) {
      btn.disabled = false;
      if (!r.success) { askErr(r.message); if (r.code === 'profile') { $('#ask-dlg').close(); showTab('profile'); } return; }
      $('#ask-dlg').close();
      O.toast(r.message);
      qSection = 'open';
      if ($('#q-field').value && $('#q-field').value !== '__mine') $('#q-field').value = '';
      showTab('questions');
    }).catch(function () { btn.disabled = false; });
  }

  // ---------- Mentors list ----------
  function loadMentors() {
    var list = $('#mentor-list'), key = $('#m-field').value + '|' + $('#m-q').value.trim();
    if (me && !me.profile) { O.clear(list); list.appendChild(el('div', { class: 'empty' }, el('p', { text: 'Set up your profile first, then you can write to mentors.' }), el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { showTab('profile'); } }, 'Set up my profile'))); return; }
    if (key !== mentorKey || !list.firstChild) skeleton(O.clear(list), 2);   // same search again: keep the list on screen while it refreshes
    mentorKey = key;
    call('m_listMentors', { field: $('#m-field').value, q: $('#m-q').value.trim() }).then(function (r) {
      O.clear(list);
      mentors = r.mentors || [];
      if (!mentors.length) {
        list.appendChild(el('div', { class: 'empty' }, el('h3', { text: 'No mentors match yet' }),
          el('p', { text: 'The circle is just starting. Try another area, ask on the Questions board, or offer to mentor yourself from “Profile”.' })));
        return;
      }
      mentors.forEach(function (m) { list.appendChild(mentorCard(m)); });
    }).catch(function () {});
  }

  function mentorCard(m) {
    var btn;
    if (m.my_thread) btn = el('button', { class: 'btn', type: 'button', onclick: function () { goThread(m.my_thread.id); } }, m.my_thread.status === 'pending' ? 'Request sent: view' : 'Open conversation');
    else btn = el('button', { class: 'btn btn-navy', type: 'button', disabled: !m.has_room, onclick: function () { askMentor(m); } }, m.has_room ? 'Ask for guidance' : 'Fully booked for now');
    return el('article', { class: 'mentor' },
      el('div', { class: 'top' }, el('div', { class: 'avatar', 'aria-hidden': 'true', text: initials(m.name) }),
        el('div', { class: 'who' }, el('b', { text: m.name }), el('span', { text: 'Batch ' + m.batch + (m.city ? ', ' + m.city : '') }))),
      m.headline ? el('div', { class: 'headline', text: m.headline }) : null,
      el('div', {}, m.fields.map(function (f) { return el('span', { class: 'pill', text: f }); }),
        el('span', { class: 'pill ' + (m.has_room ? 'room' : 'full'), text: m.has_room ? 'Has time' : 'Full' })),
      m.offers.length ? el('div', { style: 'color:var(--ink-2);font-size:.92em', text: 'Can help with: ' + m.offers.join(', ') }) : null,
      m.bio ? el('p', { class: 'bio', text: m.bio }) : null,
      el('div', { style: 'color:var(--ink-3);font-size:.88em', text: [m.availability, m.modes.length ? 'Prefers: ' + m.modes.join(', ') : ''].filter(String).join('. ') }),
      btn);
  }

  var requesting = null;
  function askMentor(m) {
    if (!me.profile || !me.profile.is_mentee) { showTab('profile'); O.toast('Tick “I would like guidance” in your profile to write to mentors.'); return; }
    requesting = m;
    $('#req-who').textContent = 'To ' + m.name + ', batch ' + m.batch + (m.headline ? '. ' + m.headline : '');
    $('#req-topic').value = ''; $('#req-msg').value = me.profile && me.profile.seeking ? me.profile.seeking : '';
    $('#req-err').hidden = true;
    var kinds = O.clear($('#req-kinds'));
    Object.keys(options.kinds).forEach(function (k, i) {
      kinds.appendChild(el('label', { class: 'choice' }, el('input', { type: 'radio', name: 'kind', value: k, checked: i === 0 }), options.kinds[k]));
    });
    $('#req-dlg').showModal();
  }
  function sendRequest(e) {
    if (!e.submitter || e.submitter.value !== 'send') return;      // Cancel closes normally
    e.preventDefault();
    var kind = (document.querySelector('#req-kinds input:checked') || {}).value || 'quick';
    var btn = $('#req-send'); btn.disabled = true;
    call('m_request', { mentorId: requesting.id, topic: $('#req-topic').value.trim(), kind: kind, message: $('#req-msg').value.trim() }).then(function (r) {
      btn.disabled = false;
      if (!r.success) { var b = $('#req-err'); b.textContent = r.message; b.hidden = false; return; }
      $('#req-dlg').close();
      O.toast(r.message);
      if (!$('#pane-find').hidden) loadMentors();
    }).catch(function () { btn.disabled = false; });
  }

  // ---------- Messages: list on the left (wide screens) or on its own (phones) ----------
  var STATUS = { pending: 'Waiting for reply', active: 'Active', declined: 'Declined', closed: 'Closed', withdrawn: 'Withdrawn', expired: 'No reply', left: 'Member left' };
  function goThread(id) { showTab('inbox'); openThread(id); }
  function backToList() {
    if (history.state && history.state.thread) { history.back(); return; }   // popstate closes it
    closeThreadView(); history.replaceState(null, '', '#messages'); loadInbox();
  }
  window.addEventListener('popstate', function (e) {
    if (openThreadId && !(e.state && e.state.thread)) { closeThreadView(); history.replaceState(null, '', '#messages'); loadInbox(); }
  });
  // The open conversation fills the phone screen and follows the keyboard.
  if (window.visualViewport) {
    var fitChat = function () {
      document.documentElement.style.setProperty('--vvh', window.visualViewport.height + 'px');
      document.documentElement.style.setProperty('--vvtop', window.visualViewport.offsetTop + 'px');
    };
    window.visualViewport.addEventListener('resize', fitChat); window.visualViewport.addEventListener('scroll', fitChat); fitChat();
  }
  wide.addEventListener('change', function () { document.body.classList.toggle('chat-open', !!openThreadId && !wide.matches); });
  function closeThreadView() {
    openThreadId = null; stopPoll();
    document.body.classList.remove('chat-open');
    $('#inbox-split').classList.remove('reading');
    O.clear($('#thread')).appendChild(el('div', { class: 'chat-empty' }, el('p', { text: 'Choose a conversation to read it here.' })));
  }
  function loadInbox() {
    var box = $('#inbox');
    if (!box.firstChild) skeleton(box, 3);
    var pre = preload.inbox;
    preload.inbox = null;
    (pre ? Promise.resolve(pre) : call('m_inbox')).then(function (r) {
      var threads = r.threads || [];
      O.clear(box);
      setUnread(threads.reduce(function (a, t) { return a + t.unread; }, 0));
      if (!threads.length) { box.appendChild(el('div', { class: 'empty' }, el('h3', { text: 'No conversations yet' }), el('p', { text: 'When you ask a question or write to a mentor, your conversations appear here.' }))); return; }
      box.appendChild(el('div', { class: 'inbox' }, threads.map(function (t) {
        return el('button', { class: 'inbox-item' + (t.unread ? ' unread' : '') + (t.id === openThreadId ? ' current' : ''), type: 'button', 'data-id': t.id, onclick: function () { openThread(t.id); } },
          el('div', { class: 'avatar', 'aria-hidden': 'true', text: initials(t.other.name), style: 'width:44px;height:44px;font-size:.95rem' }),
          el('div', { class: 't' }, el('b', { text: t.other.name + (t.other.batch ? ' (' + t.other.batch + ')' : '') }),
            el('span', { text: (t.role === 'mentor' ? 'You are guiding. ' : '') + t.topic }),
            el('span', { text: t.snippet })),
          el('div', { style: 'text-align:right' }, el('span', { class: 'status ' + t.status, text: STATUS[t.status] || t.status }),
            t.unread ? el('div', {}, el('span', { class: 'badge', text: String(t.unread) })) : el('div', { style: 'font-size:.78rem;color:var(--ink-3);margin-top:4px', text: O.ago(t.updated_at) })));
      })));
    }).catch(function () {});
  }

  function openThread(id) {
    openThreadId = id;
    $('#inbox-split').classList.add('reading');
    Array.prototype.forEach.call(document.querySelectorAll('.inbox-item'), function (b) { b.classList.toggle('current', b.getAttribute('data-id') === id); });
    var box = O.clear($('#thread'));
    skeleton(box, 2);
    // A history step of its own, so the phone's Back button returns to the list.
    if (history.state && history.state.thread) history.replaceState({ thread: id }, '', '#t=' + encodeURIComponent(id));
    else history.pushState({ thread: id }, '', '#t=' + encodeURIComponent(id));
    if (!wide.matches) document.body.classList.add('chat-open');
    renderThread(id, true);
    startPoll();
  }

  function dayLabel(ts) {
    var d = new Date(ts), t = new Date(); t.setHours(0, 0, 0, 0);
    var day = new Date(d); day.setHours(0, 0, 0, 0);
    var diff = Math.round((t - day) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' });
  }
  function timeLabel(ts) { return new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); }
  function snippet(s) { s = String(s || '').replace(/\s+/g, ' '); return s.length > 90 ? s.slice(0, 88) + '…' : s; }

  function contactBox(o) {
    if (!o || (!o.phone && !o.email)) return null;
    var box = el('div', { class: 'contact-box' });
    if (o.phone) {
      var digits = o.phone.replace(/\D/g, '');
      if (digits.length === 10) digits = '91' + digits;
      box.appendChild(el('p', { text: firstName(o.name) + ' shared their mobile: ' + o.phone }));
      box.appendChild(el('div', { class: 'contact-actions' },
        el('a', { class: 'btn btn-navy', href: 'tel:' + o.phone.replace(/[^\d+]/g, '') }, 'Call'),
        el('a', { class: 'btn btn-wa', href: 'https://wa.me/' + digits, target: '_blank', rel: 'noopener' }, 'WhatsApp')));
    }
    if (o.email) box.appendChild(el('p', {}, firstName(o.name) + ' shared their email: ', el('a', { href: 'mailto:' + o.email, text: o.email })));
    return box;
  }

  function renderThread(id, scroll) {
    return call('m_thread', { threadId: id }).then(function (r) {
      if (id !== openThreadId) return;
      var box = O.clear($('#thread'));
      if (!r.success) { box.appendChild(el('p', { class: 'notice err', text: r.message })); return; }
      var t = r.thread, o = r.other, byId = {};
      r.messages.forEach(function (m) { if (m.id) byId[m.id] = m; });
      var otherName = o ? o.name : 'Former member';

      var chat = el('div', { class: 'chat' });
      chat.appendChild(el('div', { class: 'chat-head' },
        el('button', { class: 'chat-back', type: 'button', 'aria-label': 'Back to all conversations', onclick: backToList }, '←'),
        el('div', { class: 'avatar', 'aria-hidden': 'true', text: initials(otherName) }),
        el('div', { class: 'chat-who' }, el('b', { text: otherName + (o && o.batch ? ' (' + o.batch + ')' : '') }),
          el('span', { text: t.topic + (t.kindLabel ? (/[?.!]$/.test(t.topic) ? ' ' : '. ') + t.kindLabel : '') })),
        el('span', { class: 'status ' + t.status, text: STATUS[t.status] || t.status }),
        el('button', { class: 'chat-menu', type: 'button', 'aria-label': 'More options', 'aria-expanded': 'false', onclick: function () {
          var open = chat.classList.toggle('menu-open'); this.setAttribute('aria-expanded', open ? 'true' : 'false');
        } }, '⋮')));
      if (t.role === 'mentor' && o && o.seeking) chat.appendChild(el('div', { class: 'chat-note' }, el('b', { text: 'Looking for: ' }), o.seeking));
      var cb = contactBox(o); if (cb) chat.appendChild(cb);

      var prev = document.getElementById('msgs'), prevTop = prev ? prev.scrollTop : null;
      var msgs = el('div', { class: 'msgs', id: 'msgs' });
      var lastDay = '';
      r.messages.forEach(function (m) {
        var day = dayLabel(m.at);
        if (day !== lastDay) { msgs.appendChild(el('div', { class: 'day', text: day })); lastDay = day; }
        var quoted = m.reply_to && byId[m.reply_to];
        var bubble = el('div', { class: 'bubble ' + (m.mine ? 'mine' : 'theirs'), id: m.id ? 'msg-' + m.id : null },
          quoted ? el('button', { type: 'button', class: 'quote', onclick: function () {
            var target = document.getElementById('msg-' + quoted.id);
            if (target) { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); target.classList.add('flash'); setTimeout(function () { target.classList.remove('flash'); }, 1200); }
          } }, el('b', { text: quoted.mine ? 'You' : firstName(otherName) }), el('span', { text: snippet(quoted.body) })) : null,
          el('div', { class: 'body', text: m.body }),
          el('time', { text: timeLabel(m.at) }));
        var row = el('div', { class: 'msg-row ' + (m.mine ? 'mine' : 'theirs') }, bubble);
        if (t.status === 'active' && m.id) row.appendChild(el('button', { class: 'reply-btn', type: 'button', 'aria-label': 'Reply to this message', onclick: function () { setReply(id, m, otherName); } }, '↩ Reply'));
        msgs.appendChild(row);
      });
      var latest = el('button', { class: 'to-latest', type: 'button', 'aria-label': 'Go to the newest message', hidden: true,
        onclick: function () { msgs.scrollTo({ top: msgs.scrollHeight, behavior: 'smooth' }); } }, '↓');
      msgs.addEventListener('scroll', function () { latest.hidden = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 160; });
      chat.appendChild(el('div', { class: 'msgs-wrap' }, msgs, latest));

      if (t.status === 'pending' && t.role === 'mentor') {
        var reply = el('textarea', { placeholder: 'Optional: a short reply (for example, a good time to talk)', maxlength: '2000', style: 'min-height:80px' });
        chat.appendChild(el('div', { class: 'panel' }, el('b', { text: 'Will you take this up?' }), reply,
          el('div', { style: 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap' },
            el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { respond(id, true, reply.value); } }, 'Accept'),
            el('button', { class: 'btn', type: 'button', onclick: function () { respond(id, false, reply.value); } }, 'Not this time'))));
      } else if (t.status === 'pending') {
        chat.appendChild(el('p', { class: 'notice', text: 'Your request has been sent. You will get an email when ' + (o ? firstName(o.name) : 'the mentor') + ' replies. Requests with no reply close after 3 weeks.' }));
      } else if (t.status === 'active') {
        chat.appendChild(composer(id, otherName));
      }

      var actions = el('div', { class: 'chat-actions' });
      // Sharing stays in sight (seniors would not look in a menu); Close and Report sit behind the ⋮ on phones.
      var share = el('div', { class: 'chat-share' });
      if (t.status === 'active') share.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
        call('m_sharePhone', { threadId: id, share: !t.i_shared_phone }).then(function (x) {
          if (!x.success) { O.toast(x.message); if (x.code === 'nophone') showTab('profile'); return; }
          O.toast(x.shared ? 'Your mobile number is now visible to ' + firstName(otherName) + '.' : 'Your mobile number is hidden again.');
          renderThread(id);
        });
      } }, t.i_shared_phone ? '📞 Hide my mobile' : '📞 Share my mobile'));
      if (t.status === 'active') share.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
        call('m_shareEmail', { threadId: id, share: !t.i_shared_email }).then(function (x) {
          if (!x.success) { O.toast(x.message); return; }
          O.toast(x.shared ? 'Your email' + (t.my_email ? ' (' + t.my_email + ')' : '') + ' is now visible to ' + firstName(otherName) + '.' : 'Your email is hidden again.');
          renderThread(id);
        });
      } }, t.i_shared_email ? '✉ Hide my email' : '✉ Share my email'));
      if (share.children.length) chat.insertBefore(share, chat.querySelector('.msgs-wrap'));
      if (t.status === 'active' || t.status === 'pending') actions.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
        if (!confirm(t.status === 'pending' && t.role === 'mentee' ? 'Withdraw this request?' : 'Close this conversation? You can always start a new one later.')) return;
        call('m_close', { threadId: id }).then(function () { renderThread(id); });
      } }, t.status === 'pending' && t.role === 'mentee' ? 'Withdraw request' : 'Close conversation'));
      actions.appendChild(el('button', { class: 'btn btn-ghost', type: 'button', onclick: function () {
        var why = prompt('Tell the OBA team, in confidence, what is wrong:');
        if (!why) return;
        call('m_report', { threadId: id, reason: why }).then(function (x) { O.toast(x.message); });
      } }, 'Report'));
      chat.appendChild(actions);
      box.appendChild(chat);
      if (scroll) msgs.scrollTop = msgs.scrollHeight;
      else if (prevTop !== null) msgs.scrollTop = prevTop;      // a refresh keeps your place
      if (scroll) call('m_me').then(function (x) { if (x.success) { setUnread(x.unread); setQBadge(x.questionsForMe); } });   // badges catch up after reading
    }).catch(function () {});
  }

  function composer(id, otherName) {
    var ta = el('textarea', { id: 'compose', placeholder: 'Write a message', maxlength: '2000', rows: '1', 'aria-label': 'Message' });
    ta.value = drafts[id] || '';
    ta.addEventListener('input', function () { drafts[id] = ta.value; grow(ta); });
    var send = el('button', { class: 'send', type: 'button', 'aria-label': 'Send' },
      svg('M3.4 20.4 21 12 3.4 3.6 3.4 10.1 15 12 3.4 13.9z'));
    send.addEventListener('click', function () {
      var text = ta.value.trim(); if (!text) { ta.focus(); return; }
      send.disabled = true;
      call('m_send', { threadId: id, body: text, replyTo: replyTo[id] ? replyTo[id].id : '' }).then(function (x) {
        send.disabled = false;
        if (!x.success) { O.toast(x.message); return; }
        drafts[id] = ''; replyTo[id] = null;
        renderThread(id, true);
      }).catch(function () { send.disabled = false; });
    });
    var rp = replyTo[id];
    var replyBar = rp ? el('div', { class: 'reply-bar' },
      el('div', {}, el('b', { text: 'Replying to ' + (rp.mine ? 'yourself' : firstName(otherName)) }), el('span', { text: snippet(rp.body) })),
      el('button', { type: 'button', 'aria-label': 'Cancel reply', onclick: function () { replyTo[id] = null; renderThread(id); } }, '✕')) : null;
    setTimeout(function () { grow(ta); }, 0);
    return el('div', { class: 'composer-wrap' }, replyBar, el('div', { class: 'composer' }, ta, send), micTip());
  }
  function setReply(id, m) {
    replyTo[id] = { id: m.id, body: m.body, mine: m.mine };
    var ta = document.getElementById('compose');
    if (ta) drafts[id] = ta.value;
    renderThread(id).then(function () { var c = document.getElementById('compose'); if (c) c.focus(); });
  }
  function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'; }
  function svg(d) {
    var NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', 'currentColor'); s.appendChild(p);
    return s;
  }

  function respond(id, accept, message) {
    call('m_respond', { threadId: id, accept: accept, message: message.trim() }).then(function (r) {
      if (!r.success) { O.toast(r.message); return; }
      O.toast(accept ? 'Accepted. You can now message each other.' : 'Declined politely. Thank you for replying.');
      renderThread(id, true);
    });
  }

  // Checks for new messages every 20 seconds while a conversation is open
  // and the page is visible. Not live chat, just a gentle refresh.
  function startPoll() {
    stopPoll();
    pollTimer = setInterval(function () {
      if (document.hidden || !openThreadId) return;
      var ta = document.getElementById('compose');
      if (ta && ta === document.activeElement) return;      // do not redraw while typing
      var msgs = document.getElementById('msgs');
      var atBottom = msgs && msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 40;
      renderThread(openThreadId, atBottom);
    }, 20000);
  }
  function stopPoll() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

  // ---------- Profile ----------
  function checks(container, list, selected, name, max) {
    var box = O.clear($(container));
    list.forEach(function (v) {
      var cb = el('input', { type: 'checkbox', name: name, value: v, checked: selected.indexOf(v) !== -1 });
      if (max) cb.addEventListener('change', function () {
        var on = box.querySelectorAll('input:checked');
        if (on.length > max) { this.checked = false; O.toast('Please pick up to ' + max + '.'); }
      });
      box.appendChild(el('label', {}, cb, v));
    });
  }
  function picked(container) { return Array.prototype.slice.call(document.querySelectorAll(container + ' input:checked')).map(function (i) { return i.value; }); }

  function fillProfileForm() {
    var p = me.profile || { fields: [], offers: [], modes: ['Messages here'] };
    $('#profile-h').textContent = me.profile ? 'Your mentors profile' : 'Set up your profile';
    $('#p-mentor').checked = !!p.is_mentor; $('#p-mentee').checked = me.profile ? !!p.is_mentee : true;
    checks('#p-fields', options.fields, p.fields || [], 'fields', 4);
    checks('#p-offers', options.offers, p.offers || [], 'offers');
    checks('#p-modes', options.modes, p.modes || [], 'modes');
    $('#p-headline').value = p.headline || ''; $('#p-org').value = p.organisation || ''; $('#p-city').value = p.city || '';
    $('#p-bio').value = p.bio || ''; $('#p-phone').value = p.phone || '';
    $('#p-cap').value = p.capacity || 3;
    $('#p-digest').checked = me.profile ? p.digest !== false : true;
    $('#p-promise').checked = !!p.promised;
    $('#p-consent').checked = !!me.profile;
    $('#profile-actions').hidden = !me.profile;
    $('#pause').textContent = me.profile && me.profile.status === 'paused' ? 'List me again' : 'Pause my listing';
    toggleSections();
  }
  function toggleSections() {
    $('#mentor-fields').hidden = !$('#p-mentor').checked;
  }
  function saveProfile(e) {
    e.preventDefault();
    var msg = O.clear($('#profile-msg'));
    var problem = !$('#p-mentor').checked && !$('#p-mentee').checked ? 'Please choose how you would like to take part.'
      : $('#p-mentor').checked && !picked('#p-fields').length ? 'Please pick at least one area you can guide in.'
      : $('#p-mentor').checked && !$('#p-headline').value.trim() ? 'Please write one line about yourself, so Kazaks know who you are.'
      : $('#p-mentor').checked && !$('#p-promise').checked ? 'Please tick the mentor promise.'
      : !$('#p-consent').checked ? 'Please tick the box to agree, at the bottom.' : '';
    if (problem) { msg.appendChild(el('p', { class: 'notice err', text: problem })); return; }
    var body = {
      consent: $('#p-consent').checked,
      promise: $('#p-mentor').checked ? $('#p-promise').checked : false,
      profile: {
        is_mentor: $('#p-mentor').checked, is_mentee: $('#p-mentee').checked,
        fields: picked('#p-fields'), offers: picked('#p-offers'), modes: picked('#p-modes'),
        headline: $('#p-headline').value, organisation: $('#p-org').value, city: $('#p-city').value, bio: $('#p-bio').value,
        availability: '', capacity: $('#p-cap').value, seeking: '', phone: $('#p-phone').value,
        digest: $('#p-digest').checked
      }
    };
    call('m_saveProfile', body).then(function (r) {
      msg.appendChild(el('p', { class: 'notice ' + (r.success ? 'ok' : 'err'), text: r.message }));
      if (r.success) call('m_me').then(function (x) {
        var first = !me.profile;
        me = x; fillProfileForm(); loadStats(); setQBadge(x.questionsForMe);
        qData = null; qFieldsFilled = false; qSection = null;
        var sel = $('#q-field'); while (sel.options.length > 1) sel.remove(1);
        if (first) { O.toast('Saved. Welcome to the circle!'); showTab('questions'); }
      });
    }).catch(function () {});
  }

  document.addEventListener('DOMContentLoaded', function () {
    $('#lm-link').href = O.safeUrl(O.config.LIFE_MEMBERSHIP_URL) || '#';
    $('#email').value = O.store('oba_m_email') || '';
    $('#login-form').addEventListener('submit', sendCode);
    $('#code-form').addEventListener('submit', verify);
    $('#change-email').addEventListener('click', function () { $('#code-form').hidden = true; $('#login-form').hidden = false; loginErr(''); });
    $('#logout').addEventListener('click', function () { call('m_logout').catch(function () {}); O.store(TOKEN_KEY, null); me = null; showOut(); });
    TABS.forEach(function (t) { $('#tab-' + t).addEventListener('click', function () { showTab(t); }); });
    Array.prototype.forEach.call(document.querySelectorAll('.m-tabbar [data-tab]'), function (b) {
      b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); window.scrollTo(0, 0); });
    });
    var tq; $('#m-q').addEventListener('input', function () { clearTimeout(tq); tq = setTimeout(loadMentors, 350); });
    $('#m-field').addEventListener('change', loadMentors);
    $('#q-field').addEventListener('change', renderQuestions);
    $('#ask-open').addEventListener('click', openAsk);
    $('#ask-next').addEventListener('click', askNext);
    $('#ask-back').addEventListener('click', function () { if (askStep === 1) $('#ask-dlg').close(); else askGo(askStep - 1); });
    Array.prototype.forEach.call(document.querySelectorAll('#ask-form input[name="ask-name"]'), function (r) { r.addEventListener('change', function () { askGo(3); }); });
    $('#req-form').addEventListener('submit', sendRequest);
    $('#profile-form').addEventListener('submit', saveProfile);
    $('#p-mentor').addEventListener('change', toggleSections);
    $('#p-mentee').addEventListener('change', toggleSections);
    $('#pause').addEventListener('click', function () {
      var paused = me.profile && me.profile.status === 'paused';
      call('m_setStatus', { status: paused ? 'active' : 'paused' }).then(function (r) { O.toast(r.message); call('m_me').then(function (x) { me = x; fillProfileForm(); }); });
    });
    $('#delete-me').addEventListener('click', function () {
      if (!confirm('Delete your mentors profile, your questions and every message you wrote? This cannot be undone.')) return;
      call('m_deleteMe', { confirm: 'DELETE' }).then(function (r) { O.toast(r.message); O.store(TOKEN_KEY, null); showOut(); loadStats(); });
    });
    start();
  });
})();
