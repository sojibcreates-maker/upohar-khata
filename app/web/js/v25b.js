/* উপহার খাতা v2.5 — event tools: guest list & invitations, budget & vendor payments, countdown + checklist,
   family-wise give/take balance, private return-gift suggestion, year-end summary (image without amounts + private PDF). */
(function () {
  'use strict';
  const U = window.__upohar; if (!U) return;
  const HK = window.__hooks = window.__hooks || {};
  const V = window.__v25 = window.__v25 || {};
  const t = U.t, esc = U.esc, dg = U.dg, ic = U.ic, toast = U.toast, ACT = U.act, VIEWS = U.VIEWS;
  const S = function () { return U.state(); };
  const L = function () { return U.lang(); };
  const money = function (n) { return U.money(n); }, moneyH = function (n) { return U.moneyH(n); };
  const pkey = U.pkey;
  const chevR = function () { return ic('chev', 'flip').replace('<svg', '<svg style="width:18px;height:18px;color:var(--ink3);flex:none"'); };
  function top(title, sub, right) { return '<div class="topbar"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button><div style="flex:1;min-width:0"><h1>' + title + '</h1>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div>' + (right || '') + '</div>'; }
  function num(v) { return +U.toWestern(v) || 0; }
  function daysTo(iso) { if (!iso) return null; return Math.round((new Date(iso + 'T00:00:00') - new Date(U.todayISO() + 'T00:00:00')) / 864e5); }
  function addDays(iso, n) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return U.isoOf(d); }
  function cdText(n) { return n == null ? '' : n > 0 ? t('cdDays', { n: dg(n) }) : n === 0 ? t('cdToday') : t('cdAgo', { n: dg(-n) }); }
  V.daysTo = daysTo; V.cdText = cdText;

  /* ================= home: countdown + event tools ================= */
  HK.homeExtra = function (ev) {
    const st = S(); const d = daysTo(ev.date);
    const tasks = st.tasks.filter(function (x) { return x.eventId === ev.id; }); const done = tasks.filter(function (x) { return x.done; }).length;
    const gs = st.guests.filter(function (g) { return g.eventId === ev.id; }); const yes = gs.filter(function (g) { return g.rsvp === 'yes'; }).length;
    const cd = d != null && d >= 0 ? '<div class="cd-card"><div class="cd-n">' + ic('hourglass') + '<b class="num">' + (d === 0 ? t('cdToday') : dg(d)) + '</b>' + (d ? '<span>' + t('cdDaysLeft') + '</span>' : '') + '</div>' +
      '<div class="cd-side">' + (tasks.length ? '<div class="cd-prog"><i style="width:' + Math.round(done / tasks.length * 100) + '%"></i></div><small>' + t('ckProg', { d: dg(done), n: dg(tasks.length) }) + '</small>' : '<small>' + t('ckNone') + '</small>') +
      (gs.length ? '<small>' + t('gYesOf', { y: dg(yes), n: dg(gs.length) }) + '</small>' : '') + '</div></div>' : '';
    return cd + '<div class="ev-tools"><button data-act="guests" data-v="' + ev.id + '">' + ic('users') + '<span>' + t('guestList') + '</span></button><button data-act="budget" data-v="' + ev.id + '">' + ic('store') + '<span>' + t('budget') + '</span></button><button data-act="checklist" data-v="' + ev.id + '">' + ic('checklist') + '<span>' + t('checklist') + '</span></button></div>';
  };
  HK.eventSheetExtra = function (e) { return '<div class="btn-row"><button class="btn soft" data-act="guests" data-v="' + e.id + '">' + ic('users') + t('guestList') + '</button><button class="btn soft" data-act="budget" data-v="' + e.id + '">' + ic('store') + t('budget') + '</button></div><div class="btn-row"><button class="btn soft" data-act="checklist" data-v="' + e.id + '">' + ic('checklist') + t('checklist') + '</button></div>'; };
  ACT.guests = function (d) { U.closeSheet(); U.go('guests', { id: d.v }); };
  ACT.budget = function (d) { U.closeSheet(); U.go('budget', { id: d.v }); };
  ACT.checklist = function (d) { U.closeSheet(); U.go('checklist', { id: d.v || (U.curEvent() || {}).id }); };

  /* ================= guest list & invitations ================= */
  const RSVP = ['pending', 'yes', 'maybe', 'no'];
  function guestGift(g) { const st = S(); const k = pkey(g.name); return st.entries.filter(function (x) { return x.eventId === g.eventId && pkey(x.name) === k; }); }
  function guestStats(eid) {
    const gs = S().guests.filter(function (g) { return g.eventId === eid; });
    const o = { n: gs.length, people: 0, card: 0, yes: 0, no: 0, maybe: 0, pending: 0, attended: 0, gave: 0, yesPeople: 0 };
    gs.forEach(function (g) { const p = +g.party || 1; o.people += p; if (g.card) o.card++; o[g.rsvp || 'pending']++; if (g.rsvp === 'yes') o.yesPeople += p; if (g.attended) o.attended++; if (guestGift(g).length) o.gave++; });
    return o;
  }
  V.guestStats = guestStats;
  VIEWS.guests = function (p) {
    const ev = U.evById(p.id); if (!ev) return VIEWS.home();
    const st = S(); const ui = U.ui; const f = ui.gstF || 'all'; const q = pkey(ui.gstQ || '');
    const s = guestStats(ev.id);
    const all = st.guests.filter(function (g) { return g.eventId === ev.id; });
    const list = all.filter(function (g) {
      if (q && pkey(g.name + ' ' + (g.phone || '')).indexOf(q) < 0) return false;
      if (f === 'all') return true; if (f === 'card') return !g.card; if (f === 'attended') return !!g.attended;
      if (f === 'gave') return guestGift(g).length > 0; if (f === 'notgave') return !guestGift(g).length;
      return (g.rsvp || 'pending') === f;
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    const chips = [['all', t('all') + ' ' + dg(s.n)], ['pending', t('rs_pending') + ' ' + dg(s.pending)], ['yes', t('rs_yes') + ' ' + dg(s.yes)], ['maybe', t('rs_maybe') + ' ' + dg(s.maybe)], ['no', t('rs_no') + ' ' + dg(s.no)], ['card', t('gCardPending')], ['attended', t('gAttended') + ' ' + dg(s.attended)], ['gave', t('gGave') + ' ' + dg(s.gave)], ['notgave', t('gNotGave')]];
    return {
      html: '<div class="view no-nav">' + top(t('guestList'), ev.name, '<button class="icon-btn" data-act="guestShare" data-v="' + ev.id + '" aria-label="share">' + ic('share') + '</button>') +
        '<div class="g-tiles"><div><b class="num">' + dg(s.n) + '</b><small>' + t('gInvited') + '</small><em>' + t('gPeopleN', { n: dg(s.people) }) + '</em></div><div><b class="num">' + dg(s.card) + '</b><small>' + t('gCardSent') + '</small></div>' +
        '<div><b class="num">' + dg(s.yes) + '</b><small>' + t('rs_yes') + '</small><em>' + t('gPeopleN', { n: dg(s.yesPeople) }) + '</em></div><div><b class="num">' + dg(s.attended) + '</b><small>' + t('gAttended') + '</small></div></div>' +
        '<div class="btn-row"><button class="btn" data-act="guestAdd" data-v="' + ev.id + '">' + ic('plus') + t('gAdd') + '</button><button class="btn soft" data-act="guestMore" data-v="' + ev.id + '">' + ic('contact') + t('gImport') + '</button></div>' +
        '<div class="search mt">' + ic('search') + '<input class="input" id="gq" placeholder="' + t('search') + '" value="' + esc(ui.gstQ || '') + '"></div>' +
        '<div class="chips">' + chips.map(function (c) { return '<button class="chip ' + (f === c[0] ? 'on' : '') + '" data-act="gstF" data-v="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>' +
        (list.length ? '<div class="card">' + list.map(function (g) {
          const gift = guestGift(g); const amt = gift.reduce(function (a, x) { return a + (x.method === 'gift' ? 0 : +x.amount || 0); }, 0);
          return '<button class="row" data-act="guestSheet" data-v="' + g.id + '"><div class="avatar">' + esc(U.initial(g.name)) + '</div><div class="r-main"><div class="r-t">' + esc(g.name) + ((+g.party || 1) > 1 ? ' <span class="tag">×' + dg(g.party) + '</span>' : '') + '</div><div class="r-s">' +
            '<span class="rs rs-' + (g.rsvp || 'pending') + '">' + t('rs_' + (g.rsvp || 'pending')) + '</span>' + (g.card ? ' · ' + ic('mail', 'i13') + t('gCardShort') : '') + (g.attended ? ' · ✓ ' + t('gAttended') : '') + '</div></div>' +
            (gift.length ? '<span class="r-amt">' + (amt ? moneyH(amt) : ic('gift', 'i16')) + '</span>' : '') + '</button>';
        }).join('') + '</div>' : '<div class="card center muted" style="padding:26px">' + (all.length ? t('noMatch') : t('gEmpty')) + '</div>') + '</div>',
      after: function () { const i = document.getElementById('gq'); i.addEventListener('input', function () { U.ui.gstQ = i.value; U.ui.gstQF = true; U.render(); }); if (U.ui.gstQF) { U.ui.gstQF = false; i.focus(); const n = i.value.length; try { i.setSelectionRange(n, n); } catch (e) {} } }
    };
  };
  ACT.gstF = function (d) { U.ui.gstF = d.v; U.render(); };
  function addGuests(eid, arr) {
    const st = S(); const have = {}; st.guests.forEach(function (g) { if (g.eventId === eid) have[pkey(g.name)] = 1; });
    let n = 0; arr.forEach(function (x) { const nm = String(x.name || '').trim().replace(/\s+/g, ' '); if (!nm || have[pkey(nm)]) return; have[pkey(nm)] = 1; st.guests.push({ id: U.uid(), eventId: eid, name: nm, phone: x.phone || '', party: +x.party || 1, card: false, rsvp: 'pending', attended: false, note: '', created: Date.now() }); n++; });
    U.save(); return n;
  }
  V.addGuests = addGuests;
  ACT.guestAdd = function (d) { guestForm(d.v, null); };
  ACT.guestSheet = function (d) { const g = S().guests.find(function (x) { return x.id === d.v; }); if (g) guestForm(g.eventId, g); };
  function guestForm(eid, g) {
    const isNew = !g; g = g || { name: '', phone: '', party: 1, card: false, rsvp: 'pending', attended: false, note: '' };
    let rsvp = g.rsvp || 'pending', card = !!g.card, att = !!g.attended;
    const gift = g.id ? guestGift(g) : [];
    U.openSheet('<h2>' + (isNew ? t('gAdd') : esc(g.name)) + '</h2>' +
      '<label class="field"><span>' + t('name') + '</span><input class="input" id="gN" value="' + esc(g.name) + '" placeholder="' + t('namePh') + '"></label>' +
      '<div class="inline2"><label class="field"><span>' + t('mobile') + '</span><input class="input" id="gP" type="tel" value="' + esc(g.phone || '') + '"></label><label class="field"><span>' + t('gPeople') + '</span><input class="input num" id="gC" inputmode="numeric" value="' + dg(+g.party || 1) + '"></label></div>' +
      '<div class="field"><span>' + t('gRsvp') + '</span><div class="seg">' + RSVP.map(function (r) { return '<button class="' + (rsvp === r ? 'on' : '') + '" data-r="' + r + '">' + t('rs_' + r) + '</button>'; }).join('') + '</div></div>' +
      '<button class="set-row" id="gCard"><div class="s-ic">' + ic('mail') + '</div><div class="s-t">' + t('gCardSent') + '</div><span class="switch ' + (card ? 'on' : '') + '"></span></button>' +
      '<button class="set-row" id="gAtt"><div class="s-ic">' + ic('check') + '</div><div class="s-t">' + t('gAttended') + '</div><span class="switch ' + (att ? 'on' : '') + '"></span></button>' +
      '<label class="field"><span>' + t('noteG') + '</span><input class="input" id="gO" value="' + esc(g.note || '') + '"></label>' +
      (g.id ? '<div class="kv"><span>' + t('gGift') + '</span><b>' + (gift.length ? gift.map(function (x) { return x.method === 'gift' ? esc(x.item) : moneyH(x.amount); }).join(', ') : '—') + '</b></div>' : '') +
      '<div class="btn-row">' + (g.id ? '<button class="btn danger" id="gDel">' + ic('trash') + '</button>' : '') + (g.id && g.phone ? '<button class="btn ghost" id="gInv">' + ic('wa') + '</button>' : '') + '<button class="btn" id="gS" style="flex:2">' + t('save') + '</button></div>' +
      (g.id && !gift.length ? '<button class="btn soft" id="gEntry">' + ic('plus') + t('gAddGift') + '</button>' : ''), function (sh) {
      sh.querySelectorAll('[data-r]').forEach(function (b) { b.onclick = function () { rsvp = b.dataset.r; sh.querySelectorAll('[data-r]').forEach(function (y) { y.classList.toggle('on', y === b); }); }; });
      sh.querySelector('#gCard').onclick = function () { card = !card; this.querySelector('.switch').classList.toggle('on', card); };
      sh.querySelector('#gAtt').onclick = function () { att = !att; this.querySelector('.switch').classList.toggle('on', att); if (att && rsvp === 'pending') { rsvp = 'yes'; sh.querySelectorAll('[data-r]').forEach(function (y) { y.classList.toggle('on', y.dataset.r === 'yes'); }); } };
      if (sh.querySelector('#gDel')) sh.querySelector('#gDel').onclick = function () { const st = S(); const i = st.guests.indexOf(g); st.guests.splice(i, 1); U.save(); U.closeSheet(); U.render(); U.snackbar(t('deleted'), function () { st.guests.splice(i, 0, g); U.save(); U.render(); }); };
      if (sh.querySelector('#gInv')) sh.querySelector('#gInv').onclick = function () { const ev = U.evById(eid) || {}; const txt = inviteText(ev, g.name); const ph = U.phoneInfo(g.phone); U.openUrl('https://wa.me/' + (ph && ph.intl ? ph.intl : U.westernDigits(g.phone).replace(/\D/g, '')) + '?text=' + encodeURIComponent(txt)); if (!g.card) { g.card = true; U.save(); } };
      if (sh.querySelector('#gEntry')) sh.querySelector('#gEntry').onclick = function () { U.closeSheet(); U.act.newEntry(); const d = U.ui.draft; if (d) { d.name = g.name; d.phone = g.phone || ''; d.eventId = eid; U.render(); } };
      sh.querySelector('#gS').onclick = function () {
        const nm = sh.querySelector('#gN').value.trim().replace(/\s+/g, ' '); if (!nm) { toast(t('needName')); return; }
        const o = { name: nm, phone: sh.querySelector('#gP').value.trim(), party: Math.max(1, num(sh.querySelector('#gC').value) || 1), rsvp: rsvp, card: card, attended: att, note: sh.querySelector('#gO').value.trim() };
        const st = S();
        if (isNew) { if (st.guests.some(function (x) { return x.eventId === eid && pkey(x.name) === pkey(nm); })) { toast(t('gDup')); return; } st.guests.push(Object.assign({ id: U.uid(), eventId: eid, created: Date.now() }, o)); }
        else Object.assign(g, o, { updated: Date.now() });
        U.save(); U.closeSheet(); U.render();
      };
    });
  }
  function inviteText(ev, name) {
    return t('gInviteText', { name: name || '', event: ev.name || '', date: ev.date ? U.fmtDate(ev.date) : '', place: ev.place || '', host: ev.host || '' }).replace(/\n\s*\n/g, '\n');
  }
  ACT.guestShare = function (d) {
    const ev = U.evById(d.v); const s = guestStats(d.v); const gs = S().guests.filter(function (g) { return g.eventId === d.v; });
    U.openSheet('<h2>' + t('gShareTitle') + '</h2><button class="set-row" id="gsI"><div class="s-ic">' + ic('mail') + '</div><div class="s-t">' + t('gShareInvite') + '</div></button><button class="set-row" id="gsL"><div class="s-ic">' + ic('file') + '</div><div class="s-t">' + t('gShareList') + '</div></button>', function (sh) {
      sh.querySelector('#gsI').onclick = function () { U.closeSheet(); U.share(inviteText(ev, '')); };
      sh.querySelector('#gsL').onclick = function () { U.closeSheet(); U.share(ev.name + ' — ' + t('guestList') + ' (' + dg(s.n) + ')\n' + gs.map(function (g, i) { return dg(i + 1) + '. ' + g.name + ((+g.party || 1) > 1 ? ' ×' + dg(g.party) : '') + ' — ' + t('rs_' + (g.rsvp || 'pending')); }).join('\n')); };
    });
  };
  ACT.guestMore = function (d) {
    const eid = d.v;
    U.openSheet('<h2>' + t('gImport') + '</h2>' +
      '<button class="set-row" id="giC"><div class="s-ic">' + ic('contact') + '</div><div class="s-t">' + t('gFromContacts') + '<div class="muted">' + t('gFromContactsSub') + '</div></div></button>' +
      '<button class="set-row" id="giP"><div class="s-ic">' + ic('users') + '</div><div class="s-t">' + t('gFromPeople') + '<div class="muted">' + t('gFromPeopleSub') + '</div></div></button>' +
      '<button class="set-row" id="giT"><div class="s-ic">' + ic('edit') + '</div><div class="s-t">' + t('gPaste') + '<div class="muted">' + t('gPasteSub') + '</div></div></button>', function (sh) {
      sh.querySelector('#giC').onclick = function () { pickContactsFor(eid); };
      sh.querySelector('#giP').onclick = function () { peoplePicker(eid); };
      sh.querySelector('#giT').onclick = function () {
        U.openSheet('<h2>' + t('gPaste') + '</h2><textarea class="input" id="gT" rows="7" placeholder="' + t('membersPh') + '"></textarea><button class="btn mt" id="gTS">' + t('add') + '</button>', function (s2) {
          s2.querySelector('#gTS').onclick = function () { const n = addGuests(eid, s2.querySelector('#gT').value.split(/\n|,|،/).map(function (x) { const m = /^(.*?)[\s\-–]*((?:\+|00)?[\d০-৯٠-٩][\d০-৯٠-٩\s\-]{6,})?$/.exec(x.trim()); return { name: m ? m[1] : x, phone: m && m[2] ? m[2].trim() : '' }; })); U.closeSheet(); toast(t('gAddedN', { n: dg(n) })); U.render(); };
        });
      };
    });
  };
  function pickContactsFor(eid) {
    if (navigator.contacts && navigator.contacts.select && !U.nat('pickContact')) {
      navigator.contacts.select(['name', 'tel'], { multiple: true }).then(function (r) { const n = addGuests(eid, (r || []).map(function (c) { return { name: (c.name || [])[0] || '', phone: (c.tel || [])[0] || '' }; })); U.closeSheet(); toast(t('gAddedN', { n: dg(n) })); U.render(); }).catch(function () {});
      return;
    }
    if (!U.nat('pickContact')) { toast(t('contactUnavailable')); return; }
    const prev = window.onNativeContact;
    window.onNativeContact = function (c) {
      window.onNativeContact = prev;
      const n = c ? addGuests(eid, [c]) : 0;
      U.closeSheet(); U.render();
      if (n) U.openSheet('<h2>' + t('gAddedN', { n: dg(n) }) + '</h2><div class="muted">' + esc(c.name) + '</div><div class="btn-row"><button class="btn ghost" id="cDone">' + t('done') + '</button><button class="btn" id="cMore">' + ic('contact') + t('gAddAnother') + '</button></div>', function (sh) {
        sh.querySelector('#cDone').onclick = function () { U.closeSheet(); };
        sh.querySelector('#cMore').onclick = function () { pickContactsFor(eid); };
      });
      else toast(t('gDup'));
    };
    try { U.NB.pickContact(); } catch (e) { window.onNativeContact = prev; toast(t('contactUnavailable')); }
  }
  function peoplePicker(eid) {
    const have = {}; S().guests.forEach(function (g) { if (g.eventId === eid) have[pkey(g.name)] = 1; });
    const ps = U.people().filter(function (p) { return !have[p.key]; }); const sel = {};
    U.openSheet('<h2>' + t('gFromPeople') + '</h2>' + (ps.length ? '<div class="pick-list">' + ps.map(function (p) { return '<button class="set-row" data-k="' + esc(p.key) + '"><span class="avatar" style="width:34px;height:34px;font-size:14px">' + esc(U.initial(p.name)) + '</span><div class="s-t">' + esc(p.name) + (p.phone ? '<div class="muted num">' + esc(p.phone) + '</div>' : '') + '</div><span class="rem-chk">' + ic('check') + '</span></button>'; }).join('') + '</div>' +
      '<button class="btn mt" id="ppS">' + t('add') + '</button>' : '<p class="muted">' + t('noPeople') + '</p>'), function (sh) {
      sh.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { sel[b.dataset.k] = !sel[b.dataset.k]; b.querySelector('.rem-chk').classList.toggle('on', sel[b.dataset.k]); }; });
      const s = sh.querySelector('#ppS'); if (s) s.onclick = function () { const n = addGuests(eid, ps.filter(function (p) { return sel[p.key]; }).map(function (p) { return { name: p.name, phone: p.phone }; })); U.closeSheet(); toast(t('gAddedN', { n: dg(n) })); U.render(); };
    });
  }

  /* ================= budget & vendor payments ================= */
  function budgetStats(eid) {
    const st = S(); const cats = {};
    U.EXP_CATS.forEach(function (c) { cats[c] = { plan: 0, spent: 0 }; });
    st.budget.filter(function (b) { return b.eventId === eid; }).forEach(function (b) { (cats[b.category] = cats[b.category] || { plan: 0, spent: 0 }).plan += +b.planned || 0; });
    U.expensesOf(eid).forEach(function (x) { (cats[x.category] = cats[x.category] || { plan: 0, spent: 0 }).spent += +x.amount || 0; });
    let plan = 0, spent = 0; Object.keys(cats).forEach(function (c) { plan += cats[c].plan; spent += cats[c].spent; });
    const vend = st.vendors.filter(function (v) { return v.eventId === eid; }).map(function (v) { const paid = (v.payments || []).reduce(function (a, p) { return a + (+p.amount || 0); }, 0); return { v: v, paid: paid, due: Math.max(0, (+v.total || 0) - paid) }; });
    const due = vend.reduce(function (a, x) { return a + x.due; }, 0);
    const gifts = U.stats(eid).total;
    return { cats: cats, plan: plan, spent: spent, left: plan - spent, vend: vend, due: due, gifts: gifts, projected: gifts - Math.max(plan, spent + due) };
  }
  V.budgetStats = budgetStats;
  VIEWS.budget = function (p) {
    const ev = U.evById(p.id); if (!ev) return VIEWS.home();
    const b = budgetStats(ev.id);
    const catRows = U.EXP_CATS.map(function (c) {
      const x = b.cats[c]; const pct = x.plan ? Math.min(100, Math.round(x.spent / x.plan * 100)) : (x.spent ? 100 : 0); const over = x.plan && x.spent > x.plan;
      return '<button class="row bud-row" data-act="budgetLine" data-v="' + c + '" data-e="' + ev.id + '"><div class="r-main"><div class="r-t">' + t('e_' + c) + '</div><div class="bud-bar' + (over ? ' over' : '') + '"><i style="width:' + pct + '%"></i></div><div class="r-s">' + t('bSpentOf', { s: money(x.spent), p: x.plan ? money(x.plan) : '—' }) + '</div></div>' + (over ? '<span class="pill-warn">' + t('bOver') + '</span>' : '') + '</button>';
    }).join('');
    return {
      html: '<div class="view no-nav">' + top(t('budget'), ev.name) +
        '<div class="bud-sum"><div><small>' + t('bPlanned') + '</small><b>' + moneyH(b.plan) + '</b></div><div><small>' + t('bSpent') + '</small><b>' + moneyH(b.spent) + '</b></div><div><small>' + t('bLeft') + '</small><b class="' + (b.left >= 0 ? 'pos' : 'neg') + '">' + moneyH(b.left) + '</b></div></div>' +
        '<div class="bud-sum two2"><div><small>' + t('totalGifts') + '</small><b>' + moneyH(b.gifts) + '</b></div><div><small>' + t('bVendorDue') + '</small><b class="' + (b.due ? 'neg' : '') + '">' + moneyH(b.due) + '</b></div></div>' +
        '<div class="muted bud-proj">' + t('bProjected', { n: money(b.projected) }) + '</div>' +
        '<div class="sec-h"><h3>' + t('bByCat') + '</h3><button class="link" data-act="expenses" data-v="' + ev.id + '">' + t('expenses') + '</button></div><div class="card">' + catRows + '</div>' +
        '<div class="sec-h"><h3>' + t('vendors') + '</h3><button class="link" data-act="vendorAdd" data-v="' + ev.id + '">+ ' + t('add') + '</button></div>' +
        (b.vend.length ? '<div class="card">' + b.vend.map(function (x) {
          return '<button class="row" data-act="vendorSheet" data-v="' + x.v.id + '"><div class="avatar outline">' + ic('store').replace('<svg', '<svg style="width:20px;height:20px"') + '</div><div class="r-main"><div class="r-t">' + esc(x.v.name) + '</div><div class="r-s">' + t('e_' + (x.v.category || 'other')) + ' · ' + t('vPaidOf', { p: money(x.paid), t: money(+x.v.total || 0) }) + '</div></div>' +
            (x.due ? '<span class="r-amt neg">' + moneyH(x.due) + '</span>' : '<span class="tag">' + t('vPaidFull') + '</span>') + '</button>';
        }).join('') + '</div>' : '<button class="btn soft" data-act="vendorAdd" data-v="' + ev.id + '">' + ic('store') + t('vAdd') + '</button>') + '</div>'
    };
  };
  ACT.budgetLine = function (d) {
    const st = S(); const eid = d.e; const c = d.v; const line = st.budget.find(function (x) { return x.eventId === eid && x.category === c; });
    U.openSheet('<h2>' + t('e_' + c) + '</h2><label class="field"><span>' + t('bPlanned') + ' (' + esc(U.sym()) + ')</span><input class="input num" inputmode="numeric" id="bP" value="' + (line && line.planned ? dg(line.planned) : '') + '"></label>' +
      '<label class="field"><span>' + t('noteG') + '</span><input class="input" id="bN" value="' + esc(line ? line.note || '' : '') + '"></label><div class="btn-row"><button class="btn ghost" id="bX">' + ic('wallet') + t('addExpense') + '</button><button class="btn" id="bS" style="flex:2">' + t('save') + '</button></div>', function (sh) {
      sh.querySelector('#bS').onclick = function () { const v = num(sh.querySelector('#bP').value); const note = sh.querySelector('#bN').value.trim(); if (line) { line.planned = v; line.note = note; } else st.budget.push({ id: U.uid(), eventId: eid, category: c, planned: v, note: note }); U.save(); U.closeSheet(); U.render(); };
      sh.querySelector('#bX').onclick = function () { U.expenseForm(eid, { category: c, date: U.todayISO() }); };
    });
  };
  ACT.vendorAdd = function (d) { vendorForm(d.v, null); };
  ACT.vendorSheet = function (d) { const v = S().vendors.find(function (x) { return x.id === d.v; }); if (v) vendorDetail(v); };
  function vendorForm(eid, v) {
    const isNew = !v; v = v || { name: '', category: 'food', phone: '', total: 0, note: '', payments: [] }; let cat = v.category || 'food';
    U.openSheet('<h2>' + (isNew ? t('vAdd') : t('edit')) + '</h2><label class="field"><span>' + t('vName') + '</span><input class="input" id="vN" value="' + esc(v.name) + '" placeholder="' + t('vNamePh') + '"></label>' +
      '<div class="field"><span>' + t('expCat') + '</span><div class="chips" style="margin:0;padding:0;flex-wrap:wrap">' + U.EXP_CATS.map(function (c) { return '<button class="chip ' + (c === cat ? 'on' : '') + '" data-c="' + c + '">' + t('e_' + c) + '</button>'; }).join('') + '</div></div>' +
      '<div class="inline2"><label class="field"><span>' + t('vTotal') + ' (' + esc(U.sym()) + ')</span><input class="input num" inputmode="numeric" id="vT" value="' + (v.total ? dg(v.total) : '') + '"></label><label class="field"><span>' + t('mobile') + '</span><input class="input" type="tel" id="vP" value="' + esc(v.phone || '') + '"></label></div>' +
      '<label class="field"><span>' + t('noteG') + '</span><input class="input" id="vO" value="' + esc(v.note || '') + '"></label>' +
      '<div class="btn-row">' + (isNew ? '' : '<button class="btn danger" id="vDel">' + ic('trash') + '</button>') + '<button class="btn" id="vS" style="flex:2">' + t('save') + '</button></div>', function (sh) {
      sh.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { cat = b.dataset.c; sh.querySelectorAll('[data-c]').forEach(function (y) { y.classList.toggle('on', y === b); }); }; });
      if (sh.querySelector('#vDel')) sh.querySelector('#vDel').onclick = function () {
        U.confirmBox(t('vDelConfirm'), t('delete'), function () { const st = S(); const ids = (v.payments || []).map(function (p) { return p.expenseId; }); st.expenses = st.expenses.filter(function (x) { return ids.indexOf(x.id) < 0; }); st.vendors = st.vendors.filter(function (x) { return x.id !== v.id; }); U.save(); U.render(); });
      };
      sh.querySelector('#vS').onclick = function () {
        const nm = sh.querySelector('#vN').value.trim(); if (!nm) { toast(t('needName')); return; }
        const o = { name: nm, category: cat, total: num(sh.querySelector('#vT').value), phone: sh.querySelector('#vP').value.trim(), note: sh.querySelector('#vO').value.trim() };
        const st = S(); if (isNew) st.vendors.push(Object.assign({ id: U.uid(), eventId: eid, payments: [], created: Date.now() }, o)); else { Object.assign(v, o); (v.payments || []).forEach(function (p) { const x = st.expenses.find(function (e) { return e.id === p.expenseId; }); if (x) { x.category = cat; x.note = nm + (p.note ? ' — ' + p.note : ''); } }); }
        U.save(); U.closeSheet(); U.render();
      };
    });
  }
  function vendorDetail(v) {
    const paid = (v.payments || []).reduce(function (a, p) { return a + (+p.amount || 0); }, 0); const due = Math.max(0, (+v.total || 0) - paid);
    U.openSheet('<h2>' + esc(v.name) + '</h2><div class="muted" style="margin:-8px 0 12px">' + t('e_' + (v.category || 'other')) + (v.phone ? ' · <span class="num">' + esc(v.phone) + '</span>' : '') + '</div>' +
      '<div class="ev-sum"><div><small>' + t('vTotal') + '</small><b>' + moneyH(+v.total || 0) + '</b></div><div><small>' + t('vPaid') + '</small><b>' + moneyH(paid) + '</b></div><div><small>' + t('vDue') + '</small><b class="' + (due ? 'neg' : 'pos') + '">' + moneyH(due) + '</b></div></div>' +
      ((v.payments || []).length ? '<div class="card" style="margin:10px 0">' + v.payments.map(function (p, i) { return '<div class="row"><div class="r-main"><div class="r-t">' + moneyH(p.amount) + '</div><div class="r-s">' + U.fmtDate(p.date) + (p.note ? ' · ' + esc(p.note) : '') + '</div></div><button class="icon-btn" data-pd="' + i + '" aria-label="' + t('delete') + '">' + ic('trash') + '</button></div>'; }).join('') + '</div>' : '') +
      '<div class="inline2"><label class="field"><span>' + t('vPayAmt') + '</span><input class="input num" inputmode="numeric" id="pA" value="' + (due ? dg(due) : '') + '"></label><label class="field"><span>' + t('date') + '</span><input class="input" type="date" id="pD" value="' + U.todayISO() + '"></label></div>' +
      '<label class="field"><span>' + t('noteG') + '</span><input class="input" id="pN" placeholder="' + t('vPayNotePh') + '"></label>' +
      '<div class="btn-row"><button class="btn ghost" id="vE">' + ic('edit') + '</button>' + (v.phone ? '<button class="btn ghost" id="vC">' + ic('phone') + '</button>' : '') + '<button class="btn" id="pS" style="flex:2">' + ic('check') + t('vPay') + '</button></div>', function (sh) {
      sh.querySelector('#vE').onclick = function () { vendorForm(v.eventId, v); };
      if (sh.querySelector('#vC')) sh.querySelector('#vC').onclick = function () { U.openUrl('tel:' + U.westernDigits(v.phone).replace(/[^\d+]/g, '')); };
      sh.querySelectorAll('[data-pd]').forEach(function (b) { b.onclick = function () { const st = S(); const p = v.payments.splice(+b.dataset.pd, 1)[0]; if (p) st.expenses = st.expenses.filter(function (x) { return x.id !== p.expenseId; }); U.save(); vendorDetail(v); U.render(); vendorDetail(v); }; });
      sh.querySelector('#pS').onclick = function () {
        const a = num(sh.querySelector('#pA').value); if (!a) { toast(t('needAmount')); return; }
        const st = S(); const note = sh.querySelector('#pN').value.trim(); const date = sh.querySelector('#pD').value || U.todayISO();
        const ex = { id: U.uid(), eventId: v.eventId, category: v.category || 'other', amount: a, note: v.name + (note ? ' — ' + note : ''), date: date, created: Date.now(), vendorId: v.id };
        st.expenses.push(ex); v.payments = v.payments || []; v.payments.push({ id: U.uid(), amount: a, date: date, note: note, expenseId: ex.id });
        U.save(); toast(t('vPaidToast')); U.render(); vendorDetail(v);
      };
    });
  }

  /* ================= countdown + checklist ================= */
  // [key, days before the event]; titles come from i18n (ck_<key>)
  const TPL = {
    wedding: [['venue', 90], ['budget', 90], ['guestlist', 60], ['kazi', 45], ['cards', 30], ['dress', 30], ['photo', 30], ['decor', 21], ['food', 21], ['jewelry', 21], ['holud', 14], ['transport', 10], ['confirm', 7], ['cash', 3], ['ledger', 1], ['thanks', -3], ['returnrem', -7]],
    aqiqah: [['animal', 14], ['guestlist', 10], ['cook', 7], ['invite', 7], ['name', 7], ['share', 2], ['ledger', 1], ['thanks', -3]],
    birthday: [['guestlist', 14], ['cake', 5], ['decor', 5], ['invite', 7], ['return', 3], ['ledger', 1], ['thanks', -2]],
    farewell: [['chanda', 14], ['giftbuy', 5], ['venue2', 7], ['speech', 3], ['ledger', 1]],
    other: [['guestlist', 14], ['invite', 7], ['budget', 14], ['ledger', 1], ['thanks', -3]]
  };
  V.TPL = TPL;
  function tasksOf(eid) { return S().tasks.filter(function (x) { return x.eventId === eid; }); }
  V.tasksOf = tasksOf;
  VIEWS.checklist = function (p) {
    const ev = U.evById(p.id); if (!ev) return VIEWS.home();
    const ts = tasksOf(ev.id).slice().sort(function (a, b) { return (a.done - b.done) || String(a.due || '9').localeCompare(String(b.due || '9')); });
    const done = ts.filter(function (x) { return x.done; }).length; const d = daysTo(ev.date);
    const today = U.todayISO();
    return {
      html: '<div class="view no-nav">' + top(t('checklist'), ev.name) +
        '<div class="cd-big"><div class="cd-n">' + ic('hourglass') + '<b>' + (ev.date ? cdText(d) : t('cdNoDate')) + '</b></div>' + (ev.date ? '<small>' + U.fmtDateX(ev.date) + '</small>' : '<button class="link" data-act="eventSheet" data-v="' + ev.id + '">' + t('cdSetDate') + '</button>') +
        (ts.length ? '<div class="cd-prog big"><i style="width:' + Math.round(done / ts.length * 100) + '%"></i></div><small>' + t('ckProg', { d: dg(done), n: dg(ts.length) }) + '</small>' : '') + '</div>' +
        '<div class="btn-row"><button class="btn" data-act="taskAdd" data-v="' + ev.id + '">' + ic('plus') + t('ckAdd') + '</button><button class="btn soft" data-act="taskTpl" data-v="' + ev.id + '">' + ic('checklist') + t('ckTemplate') + '</button></div>' +
        (ts.length ? '<div class="card mt">' + ts.map(function (x) {
          const late = !x.done && x.due && x.due < today;
          return '<div class="row rem-row' + (x.done ? ' done' : '') + (late ? ' overdue' : '') + '"><button class="rem-chk ' + (x.done ? 'on' : '') + '" data-act="taskToggle" data-v="' + x.id + '" aria-label="done">' + ic('check') + '</button>' +
            '<button class="r-main" style="text-align:start" data-act="taskEdit" data-v="' + x.id + '"><div class="r-t">' + esc(x.title) + '</div><div class="r-s">' + (x.due ? U.fmtDate(x.due) + ' · ' + cdText(daysTo(x.due)) : t('ckNoDue')) + (x.remId ? ' · ' + ic('bell', 'i13') : '') + '</div></button>' + (late ? '<span class="pill-warn">' + t('overdue') + '</span>' : '') + '</div>';
        }).join('') + '</div>' : '<div class="card center muted mt" style="padding:26px">' + t('ckEmpty') + '</div>') + '</div>'
    };
  };
  function applyTemplate(eid) {
    const ev = U.evById(eid); const st = S(); const tpl = TPL[ev.type] || TPL.other; const have = {};
    tasksOf(eid).forEach(function (x) { have[x.key || pkey(x.title)] = 1; });
    let n = 0;
    tpl.forEach(function (r, i) { if (have[r[0]]) return; st.tasks.push({ id: U.uid(), eventId: eid, key: r[0], title: t('ck_' + r[0]), due: ev.date ? addDays(ev.date, -r[1]) : '', done: false, created: Date.now() + i }); n++; });
    U.save(); return n;
  }
  V.applyTemplate = applyTemplate;
  ACT.taskTpl = function (d) { const n = applyTemplate(d.v); toast(n ? t('ckTplAdded', { n: dg(n) }) : t('ckTplNone')); U.render(); };
  ACT.taskToggle = function (d) { const x = S().tasks.find(function (y) { return y.id === d.v; }); if (!x) return; x.done = !x.done; x.doneAt = x.done ? Date.now() : null; const r = x.remId && S().reminders.find(function (y) { return y.id === x.remId; }); if (r) r.done = x.done; U.save(); U.syncReminders(); U.render(); };
  ACT.taskAdd = function (d) { taskForm(d.v, null); };
  ACT.taskEdit = function (d) { const x = S().tasks.find(function (y) { return y.id === d.v; }); if (x) taskForm(x.eventId, x); };
  function taskForm(eid, x) {
    const isNew = !x; x = x || { title: '', due: '' }; let rem = !!x.remId;
    U.openSheet('<h2>' + (isNew ? t('ckAdd') : t('edit')) + '</h2><label class="field"><span>' + t('ckTitle') + '</span><input class="input" id="kT" value="' + esc(x.title) + '" placeholder="' + t('ckTitlePh') + '"></label>' +
      '<div class="inline2"><label class="field"><span>' + t('ckDue') + '</span><input class="input" type="date" id="kD" value="' + esc(x.due || '') + '"></label><label class="field"><span>' + t('remTime') + '</span><input class="input" type="time" id="kH" value="09:00"></label></div>' +
      '<button class="set-row" id="kR"><div class="s-ic">' + ic('bell') + '</div><div class="s-t">' + t('ckRemind') + '</div><span class="switch ' + (rem ? 'on' : '') + '"></span></button>' +
      '<div class="btn-row">' + (isNew ? '' : '<button class="btn danger" id="kDel">' + ic('trash') + '</button>') + '<button class="btn" id="kS" style="flex:2">' + t('save') + '</button></div>', function (sh) {
      sh.querySelector('#kR').onclick = function () { rem = !rem; this.querySelector('.switch').classList.toggle('on', rem); };
      if (sh.querySelector('#kDel')) sh.querySelector('#kDel').onclick = function () { const st = S(); st.tasks = st.tasks.filter(function (y) { return y.id !== x.id; }); if (x.remId) st.reminders = st.reminders.filter(function (r) { return r.id !== x.remId; }); U.save(); U.syncReminders(); U.closeSheet(); U.render(); };
      sh.querySelector('#kS').onclick = function () {
        const title = sh.querySelector('#kT').value.trim(); if (!title) { toast(t('ckNeedTitle')); return; }
        const due = sh.querySelector('#kD').value; const time = sh.querySelector('#kH').value || '09:00';
        const st = S(); if (isNew) { x = { id: U.uid(), eventId: eid, title: title, due: due, done: false, created: Date.now() }; st.tasks.push(x); } else { x.title = title; x.due = due; }
        const old = x.remId && st.reminders.find(function (r) { return r.id === x.remId; });
        if (rem) { if (!due) { toast(t('needDate')); return; } if (old) Object.assign(old, { name: title, date: due, time: time, done: !!x.done }); else { const r = { id: U.uid(), kind: 'task', taskId: x.id, name: title, date: due, time: time, note: (U.evById(eid) || {}).name || '', done: false, created: Date.now() }; st.reminders.push(r); x.remId = r.id; } if (U.nat('requestNotifPermission')) { try { U.NB.requestNotifPermission(); } catch (e) {} } }
        else if (old) { st.reminders = st.reminders.filter(function (r) { return r.id !== old.id; }); x.remId = null; }
        U.save(); U.syncReminders(); U.closeSheet(); U.render();
      };
    });
  }

  /* ================= families / households ================= */
  function famStats(f) {
    const st = S(); const keys = {}; (f.members || []).forEach(function (k) { keys[k] = 1; });
    let rec = 0, give = 0, nr = 0, ng = 0; const per = {};
    st.entries.forEach(function (x) { const k = pkey(x.name); if (!keys[k]) return; const v = x.method === 'gift' ? (+x.amount || 0) : (+x.amount || 0); rec += v; nr++; (per[k] = per[k] || { name: x.name, rec: 0, give: 0 }).rec += v; });
    st.given.forEach(function (x) { const k = pkey(x.name); if (!keys[k]) return; const v = +x.amount || 0; give += v; ng++; (per[k] = per[k] || { name: x.name, rec: 0, give: 0 }).give += v; });
    (f.members || []).forEach(function (k) { if (!per[k]) per[k] = { name: k, rec: 0, give: 0 }; });
    return { rec: rec, give: give, net: rec - give, nr: nr, ng: ng, per: per };
  }
  V.famStats = famStats;
  function famOf(key) { return S().families.find(function (f) { return (f.members || []).indexOf(key) >= 0; }); }
  V.famOf = famOf;
  VIEWS.families = function () {
    const fs = S().families;
    return {
      html: '<div class="view no-nav">' + top(t('families'), t('familiesSub')) +
        '<button class="btn" data-act="famAdd">' + ic('plus') + t('famNew') + '</button>' +
        (fs.length ? '<div class="stagger mt">' + fs.map(function (f) {
          const s = famStats(f);
          return '<button class="gcard" data-act="family" data-v="' + f.id + '"><div style="display:flex;justify-content:space-between;gap:10px"><div style="min-width:0"><h4>' + esc(f.name) + '</h4><div class="g-s">' + t('famMembersN', { n: dg((f.members || []).length) }) + '</div></div>' +
            '<div style="text-align:end"><div class="g-amt ' + (s.net >= 0 ? 'pos' : 'neg') + '">' + moneyH(s.net) + '</div><div class="g-s">' + t('famNetLbl') + '</div></div></div>' +
            '<div class="fam-bar"><span>' + t('received') + ' ' + money(s.rec) + '</span><span>' + t('given') + ' ' + money(s.give) + '</span></div></button>';
        }).join('') + '</div>' : '<div class="card center muted mt" style="padding:26px">' + t('famEmpty') + '</div>') + '</div>'
    };
  };
  VIEWS.family = function (p) {
    const f = S().families.find(function (x) { return x.id === p.id; }); if (!f) return VIEWS.families();
    const s = famStats(f);
    return {
      html: '<div class="view no-nav">' + top(esc(f.name), t('familyOne'), '<button class="icon-btn" data-act="famEdit" data-v="' + f.id + '">' + ic('edit') + '</button>') +
        '<div class="two"><div class="tile center"><div class="t-lbl">' + t('received') + '</div><div class="t-big">' + moneyH(s.rec) + '</div></div><div class="tile white center"><div class="t-lbl">' + t('given') + '</div><div class="t-big">' + moneyH(s.give) + '</div></div></div>' +
        '<div class="card center fam-net"><small>' + t('famNetLbl') + '</small><b class="' + (s.net >= 0 ? 'pos' : 'neg') + '">' + moneyH(s.net) + '</b><div class="muted" style="font-size:13px">' + (s.net > 0 ? t('famNetPos') : s.net < 0 ? t('famNetNeg') : t('famNetZero')) + '</div></div>' +
        '<div class="sec-h"><h3>' + t('famMembers') + '</h3><button class="link" data-act="famMembers" data-v="' + f.id + '">+ ' + t('add') + '</button></div>' +
        '<div class="card">' + Object.keys(s.per).map(function (k) { const x = s.per[k]; return '<button class="row" data-act="person" data-v="' + esc(k) + '"><div class="avatar">' + esc(U.initial(x.name)) + '</div><div class="r-main"><div class="r-t">' + esc(x.name) + '</div><div class="r-s">' + t('received') + ' ' + money(x.rec) + ' · ' + t('given') + ' ' + money(x.give) + '</div></div>' + chevR() + '</button>'; }).join('') + '</div></div>'
    };
  };
  ACT.families = function () { U.go('families'); };
  ACT.family = function (d) { U.go('family', { id: d.v }); };
  ACT.famAdd = function () { famForm(null); };
  ACT.famEdit = function (d) { famForm(S().families.find(function (x) { return x.id === d.v; })); };
  ACT.famMembers = function (d) { famPicker(S().families.find(function (x) { return x.id === d.v; })); };
  function famForm(f) {
    U.openSheet('<h2>' + (f ? t('edit') : t('famNew')) + '</h2><label class="field"><span>' + t('famName') + '</span><input class="input" id="fN" value="' + esc(f ? f.name : '') + '" placeholder="' + t('famNamePh') + '"></label>' +
      '<div class="btn-row">' + (f ? '<button class="btn danger" id="fD">' + ic('trash') + '</button>' : '') + '<button class="btn" id="fS" style="flex:2">' + t('save') + '</button></div>', function (sh) {
      if (sh.querySelector('#fD')) sh.querySelector('#fD').onclick = function () { U.confirmBox(t('famDelConfirm'), t('delete'), function () { const st = S(); st.families = st.families.filter(function (x) { return x.id !== f.id; }); U.save(); U.go('families', {}, true); }); };
      sh.querySelector('#fS').onclick = function () {
        const nm = sh.querySelector('#fN').value.trim(); if (!nm) { toast(t('needName')); return; }
        if (f) { f.name = nm; U.save(); U.closeSheet(); U.render(); return; }
        const nf = { id: U.uid(), name: nm, members: [], created: Date.now() }; S().families.push(nf); U.save(); U.closeSheet(); U.go('family', { id: nf.id }); famPicker(nf);
      };
    });
  }
  function famPicker(f, preset) {
    const ps = U.people(); const sel = {}; (f.members || []).forEach(function (k) { sel[k] = true; }); if (preset) sel[preset] = true;
    U.openSheet('<h2>' + t('famMembers') + ' — ' + esc(f.name) + '</h2><div class="search">' + ic('search') + '<input class="input" id="fq" placeholder="' + t('search') + '"></div><div class="pick-list" id="fpl">' + ps.map(function (p) {
      const other = famOf(p.key); const busy = other && other.id !== f.id;
      return '<button class="set-row" data-k="' + esc(p.key) + '" data-s="' + esc(pkey(p.name + ' ' + (p.phone || ''))) + '"><span class="avatar" style="width:34px;height:34px;font-size:14px">' + esc(U.initial(p.name)) + '</span><div class="s-t">' + esc(p.name) + (busy ? '<div class="muted">' + esc(other.name) + '</div>' : '') + '</div><span class="rem-chk' + (sel[p.key] ? ' on' : '') + '">' + ic('check') + '</span></button>';
    }).join('') + '</div><button class="btn mt" id="fpS">' + t('save') + '</button>', function (sh) {
      sh.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { sel[b.dataset.k] = !sel[b.dataset.k]; b.querySelector('.rem-chk').classList.toggle('on', !!sel[b.dataset.k]); }; });
      sh.querySelector('#fq').addEventListener('input', function (e) { const q = pkey(e.target.value); sh.querySelectorAll('[data-k]').forEach(function (b) { b.style.display = !q || b.dataset.s.indexOf(q) >= 0 ? '' : 'none'; }); });
      sh.querySelector('#fpS').onclick = function () {
        const st = S(); const mem = Object.keys(sel).filter(function (k) { return sel[k]; });
        st.families.forEach(function (o) { if (o.id !== f.id) o.members = (o.members || []).filter(function (k) { return mem.indexOf(k) < 0; }); });   // one family per person
        f.members = mem; U.save(); U.closeSheet(); U.render();
      };
    });
  }
  V.famPicker = famPicker;
  ACT.famAssign = function (d) {
    const st = S(); const key = d.v;
    U.openSheet('<h2>' + t('famAssign') + '</h2>' + st.families.map(function (f) { return '<button class="set-row" data-f="' + f.id + '"><div class="s-ic">' + ic('family') + '</div><div class="s-t">' + esc(f.name) + '<div class="muted">' + t('famMembersN', { n: dg((f.members || []).length) }) + '</div></div></button>'; }).join('') +
      '<button class="btn soft mt" id="faN">' + ic('plus') + t('famNew') + '</button>', function (sh) {
      sh.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { st.families.forEach(function (o) { o.members = (o.members || []).filter(function (k) { return k !== key; }); }); const f = st.families.find(function (x) { return x.id === b.dataset.f; }); f.members.push(key); U.save(); U.closeSheet(); U.render(); }; });
      sh.querySelector('#faN').onclick = function () {
        U.openSheet('<h2>' + t('famNew') + '</h2><label class="field"><span>' + t('famName') + '</span><input class="input" id="fN" placeholder="' + t('famNamePh') + '"></label><button class="btn" id="fS">' + t('save') + '</button>', function (s2) {
          s2.querySelector('#fS').onclick = function () { const nm = s2.querySelector('#fN').value.trim(); if (!nm) { toast(t('needName')); return; } st.families.forEach(function (o) { o.members = (o.members || []).filter(function (k) { return k !== key; }); }); st.families.push({ id: U.uid(), name: nm, members: [key], created: Date.now() }); U.save(); U.closeSheet(); U.render(); };
        });
      };
    });
  };

  /* ================= return-gift suggestion (private) ================= */
  const BIG = { wedding: 3, aqiqah: 2, birthday: 1, farewell: 1, other: 1 };
  function niceRound(v) { const step = v < 1000 ? 100 : v < 10000 ? 500 : 1000; return { val: Math.max(step, Math.round(v / step) * step), step: step }; }
  function suggestFor(key, occ) {
    const st = S();
    const rec = st.entries.filter(function (x) { return pkey(x.name) === key; }).sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
    if (!rec.length) return null;
    const last = rec[0]; const ev = U.evById(last.eventId) || {};
    const base = +last.amount || 0; if (!base) return { noValue: true, last: last, ev: ev };
    const theirs = ev.type || 'other'; occ = occ || theirs;
    let f = 1; if (BIG[occ] > BIG[theirs]) f = 1.25; else if (BIG[occ] < BIG[theirs]) f = 0.75;
    const r = niceRound(base * f);
    const since = String(last.date || U.isoOf(new Date(last.created || 0)));
    const back = st.given.filter(function (x) { return pkey(x.name) === key && String(x.date || '') >= since; }).reduce(function (a, x) { return a + (+x.amount || 0); }, 0);
    return { base: base, factor: f, amount: r.val, upTo: r.val + r.step, occ: occ, theirs: theirs, last: last, ev: ev, back: back, done: back >= r.val, gift: last.method === 'gift' };
  }
  V.suggestFor = suggestFor;
  HK.personExtra = function (key, name) {
    const st = S(); const fam = famOf(key);
    const famHtml = '<div class="fam-chip-row">' + (fam ? '<button class="fam-chip" data-act="family" data-v="' + fam.id + '">' + ic('family') + '<span>' + t('famLbl') + ': ' + esc(fam.name) + '</span></button>' : '<button class="fam-chip add" data-act="famAssign" data-v="' + esc(key) + '">' + ic('family') + '<span>' + t('famAssign') + '</span></button>') + '</div>';
    const occ = (U.ui.sugOcc && U.ui.sugOcc[key]) || null;
    const s = suggestFor(key, occ);
    if (!s) return famHtml;
    if (s.noValue) return famHtml;
    const chips = U.TYPES.map(function (ty) { return '<button class="chip ' + (s.occ === ty ? 'on' : '') + '" data-act="sugOcc" data-k="' + esc(key) + '" data-v="' + ty + '">' + t('t_' + ty) + '</button>'; }).join('');
    return famHtml + '<div class="sug-card"><div class="sug-h">' + ic('bulb') + '<b>' + t('sugTitle') + '</b><span class="sug-lock">' + ic('lock') + t('sugPrivate') + '</span></div>' +
      '<div class="sug-occ">' + t('sugFor') + '</div><div class="chips sug-chips">' + chips + '</div>' +
      '<div class="sug-amt">' + moneyH(s.amount) + ' <small>– ' + money(s.upTo) + '</small></div>' +
      '<div class="sug-why">' + t('sugWhy', { amt: money(s.base), ev: esc(s.ev.name || ''), type: t('t_' + s.theirs) }) + (s.factor !== 1 ? ' ' + t(s.factor > 1 ? 'sugBigger' : 'sugSmaller') : '') + '</div>' +
      (s.back ? '<div class="sug-back ' + (s.done ? 'pos' : '') + '">' + (s.done ? '✓ ' + t('sugDone', { amt: money(s.back) }) : t('sugPartly', { amt: money(s.back) })) + '</div>' : '') +
      '<div class="sug-note">' + t('sugNote') + '</div></div>';
  };
  ACT.sugOcc = function (d) { U.ui.sugOcc = U.ui.sugOcc || {}; U.ui.sugOcc[d.k] = d.v; U.render(); };

  /* ================= year-end summary ================= */
  function yearOf(x) { const s = String(x.date || (x.created ? U.isoOf(new Date(x.created)) : '')); return s.slice(0, 4); }
  function years() { const st = S(); const y = {}; st.entries.forEach(function (x) { y[yearOf(x)] = 1; }); st.given.forEach(function (x) { y[yearOf(x)] = 1; }); st.events.forEach(function (e) { if (e.date) y[String(e.date).slice(0, 4)] = 1; }); return Object.keys(y).filter(function (k) { return /^\d{4}$/.test(k); }).sort().reverse(); }
  function yearStats(y) {
    const st = S(); const ent = st.entries.filter(function (x) { return yearOf(x) === y; }); const giv = st.given.filter(function (x) { return yearOf(x) === y; });
    const cash = function (x) { return x.method === 'gift' ? 0 : (+x.amount || 0); };
    const rec = ent.reduce(function (a, x) { return a + cash(x); }, 0); const giv$ = giv.reduce(function (a, x) { return a + cash(x); }, 0);
    const evs = {}; ent.forEach(function (x) { (evs[x.eventId] = evs[x.eventId] || { sum: 0, n: 0, guests: {} }).sum += cash(x); evs[x.eventId].n++; evs[x.eventId].guests[pkey(x.name)] = 1; });
    const evList = Object.keys(evs).map(function (id) { const e = U.evById(id) || { name: '—', type: 'other' }; return { e: e, sum: evs[id].sum, n: evs[id].n, guests: Object.keys(evs[id].guests).length }; }).sort(function (a, b) { return b.sum - a.sum; });
    const exp = st.expenses.filter(function (x) { return String(x.date || '').slice(0, 4) === y; }).reduce(function (a, x) { return a + (+x.amount || 0); }, 0);
    const people = {}; ent.forEach(function (x) { people[pkey(x.name)] = (people[pkey(x.name)] || 0) + cash(x); });
    const top = Object.keys(people).map(function (k) { const x = ent.find(function (e) { return pkey(e.name) === k; }); return { name: x.name, sum: people[k] }; }).sort(function (a, b) { return b.sum - a.sum; }).slice(0, 5);
    const by = {}; U.METHODS.forEach(function (m) { by[m] = { n: 0, sum: 0 }; }); ent.forEach(function (x) { by[x.method].n++; by[x.method].sum += +x.amount || 0; });
    return { y: y, ent: ent, giv: giv, rec: rec, give: giv$, net: rec - giv$, events: evList, exp: exp, guests: Object.keys(people).length, items: ent.filter(function (x) { return x.method === 'gift'; }).length, top: top, by: by };
  }
  V.yearStats = yearStats; V.years = years;
  VIEWS.year = function (p) {
    const ys = years(); const cy = String(new Date().getFullYear()); const y = p.y || U.ui.yearSel || (ys.indexOf(cy) >= 0 ? cy : (ys.find(function (k) { return k <= cy; }) || ys[0])) || cy;
    const s = yearStats(y);
    return {
      html: '<div class="view no-nav">' + top(t('yearS'), t('yearOf', { y: dg(y) })) +
        (ys.length > 1 ? '<div class="chips">' + ys.map(function (k) { return '<button class="chip ' + (k === y ? 'on' : '') + '" data-act="yearSel" data-v="' + k + '">' + dg(k) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="hero yr-hero"><div class="floral">' + floralSVG('#fff') + '</div><div class="hero-label">' + t('yearReceived') + '</div><div class="hero-amt sm"><span class="num">' + money(s.rec) + '</span></div><div class="hero-meta"><span class="hero-pill">' + t('yrEventsN', { n: dg(s.events.length) }) + '</span><span class="hero-pill">' + t('guestsN', { n: dg(s.guests) }) + '</span></div></div>' +
        '<div class="bud-sum"><div><small>' + t('yearGiven') + '</small><b>' + moneyH(s.give) + '</b></div><div><small>' + t('totalExpenses') + '</small><b>' + moneyH(s.exp) + '</b></div><div><small>' + t('yearBalance') + '</small><b class="' + (s.net >= 0 ? 'pos' : 'neg') + '">' + moneyH(s.net) + '</b></div></div>' +
        '<div class="sec-h"><h3>' + t('yrTopEvents') + '</h3></div>' + (s.events.length ? '<div class="card">' + s.events.slice(0, 5).map(function (x, i) { return '<div class="row"><div class="avatar">' + dg(i + 1) + '</div><div class="r-main"><div class="r-t">' + esc(x.e.name) + '</div><div class="r-s">' + t('t_' + (x.e.type || 'other')) + ' · ' + t('guestsN', { n: dg(x.guests) }) + '</div></div><span class="r-amt">' + moneyH(x.sum) + '</span></div>'; }).join('') + '</div>' : '<div class="card center muted" style="padding:20px">—</div>') +
        (s.top.length ? '<div class="sec-h"><h3>' + t('yrTopGivers') + '</h3></div><div class="card">' + s.top.map(function (x) { return '<div class="row"><div class="avatar">' + esc(U.initial(x.name)) + '</div><div class="r-main"><div class="r-t">' + esc(x.name) + '</div></div><span class="r-amt">' + moneyH(x.sum) + '</span></div>'; }).join('') + '</div>' : '') +
        '<div class="sec-h"><h3>' + t('yrShare') + '</h3></div>' +
        '<div class="yr-noamt muted">' + ic('lock') + '<span>' + t('yrNoAmountsSub') + '</span></div>' +
        '<div class="card-prev"><canvas id="yrCv" width="1080" height="1350"></canvas></div>' +
        '<div class="btn-row"><button class="btn" data-act="yrShareImg" data-v="' + y + '">' + ic('share') + t('share') + '</button><button class="btn ghost" data-act="yrSaveImg" data-v="' + y + '">' + ic('download') + t('saveImg') + '</button></div>' +
        '<button class="btn soft mt" data-act="yrPdf" data-v="' + y + '">' + ic('pdf') + t('yrPdf') + '</button></div>',
      after: function () { drawYear(document.getElementById('yrCv'), s); }
    };
  };
  ACT.yearView = function () { U.go('year', {}); };
  ACT.yearSel = function (d) { U.ui.yearSel = d.v; const st = U.stack(); st[st.length - 1].p = { y: d.v }; U.render(); };
  function drawYear(cv, s) {
    if (!cv) return Promise.resolve();
    const g = cv.getContext('2d'); const W = 1080, H = 1350; const l = L(); const rtl = l === 'ar';
    const css = getComputedStyle(document.documentElement); const rose = (css.getPropertyValue('--rose') || '#C97B84').trim() || '#C97B84'; const roseD = (css.getPropertyValue('--rose-d') || '#B0636D').trim() || '#B0636D';
    const fam = l === 'ar' ? '"Noto Naskh Arabic","Tiro Bangla",Poppins' : l === 'bn' ? '"Tiro Bangla",Poppins' : 'Poppins,"Tiro Bangla"';
    const F = function (px, w) { return (w || 400) + ' ' + px + 'px ' + fam; };
    const ready = document.fonts && document.fonts.load ? Promise.all([document.fonts.load(F(40)), document.fonts.load('600 40px Poppins')]).catch(function () {}) : Promise.resolve();
    return ready.then(function () {
      const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, '#FFFFFF'); grd.addColorStop(1, '#F6EEF0'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
      g.fillStyle = rose; g.globalAlpha = 0.12; g.beginPath(); g.arc(W - 80, 120, 260, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(90, H - 60, 220, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      g.textAlign = 'center'; g.direction = rtl ? 'rtl' : 'ltr';
      g.fillStyle = roseD; g.font = F(40); g.fillText(t('appName'), W / 2, 150);
      g.fillStyle = '#1A1A1A'; g.font = F(92, l === 'bn' ? 400 : 600); g.fillText(t('yrCardTitle', { y: dg(s.y) }), W / 2, 280);
      g.fillStyle = '#5E5658'; g.font = F(40); g.fillText(t('yrCardSub'), W / 2, 350);
      const tiles = [[dg(s.events.length), t('yrcEvents')], [dg(s.guests), t('yrcGuests')], [dg(s.ent.length), t('yrcGifts')], [dg(s.giv.length), t('yrcGiven')]];
      tiles.forEach(function (x, i) {
        const cx = i % 2 ? W * 0.72 : W * 0.28, cy = 480 + Math.floor(i / 2) * 230;
        g.fillStyle = '#FFFFFF'; g.shadowColor = 'rgba(0,0,0,.08)'; g.shadowBlur = 24; roundRect(g, cx - 220, cy - 90, 440, 190, 36); g.fill(); g.shadowBlur = 0;
        g.fillStyle = rose; g.font = F(x[0].length > 9 ? 52 : 76, 600); g.fillText(x[0], cx, cy + 12);
        g.fillStyle = '#5E5658'; g.font = F(34); g.fillText(x[1], cx, cy + 70);
      });
      g.fillStyle = '#1A1A1A'; g.font = F(42, l === 'bn' ? 400 : 600); g.fillText(t('yrTopEvents'), W / 2, 980);
      g.font = F(38); g.fillStyle = '#3A3235';
      s.events.slice(0, 3).forEach(function (x, i) { g.fillText(dg(i + 1) + '. ' + x.e.name, W / 2, 1050 + i * 60); });
      if (!s.events.length) g.fillText('—', W / 2, 1050);
      g.fillStyle = roseD; g.font = F(36); g.fillText(t('yrThanks'), W / 2, 1270);
    });
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  V.drawYear = drawYear;
  ACT.yrShareImg = function (d) {
    const cv = document.getElementById('yrCv'); const data = cv.toDataURL('image/png'); const txt = t('yrShareText', { y: dg(d.v) });
    if (U.nat('shareImage')) { U.NB.shareImage(data.split(',')[1], txt); return; }
    cv.toBlob(function (b) { const f = new File([b], 'year-' + d.v + '.png', { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], text: txt }).catch(function () {}); else { const a = document.createElement('a'); a.href = data; a.download = 'year-' + d.v + '.png'; a.click(); } });
  };
  ACT.yrSaveImg = function () { const data = document.getElementById('yrCv').toDataURL('image/png'); if (U.nat('saveImage')) { U.NB.saveImage(data.split(',')[1]); return; } const a = document.createElement('a'); a.href = data; a.download = 'year-summary.png'; document.body.appendChild(a); a.click(); a.remove(); toast(t('imgSaved')); };
  function yearReport(y) {
    const s = yearStats(y); const st = S(); const counter = L() === 'bn' ? 'bengali' : (L() === 'ar' && st.settings.arDigits ? 'arabic-indic' : 'decimal');
    const MM = U.METHODS.filter(function (m) { return m !== 'gift'; });
    return window.buildReport({
      lang: L(), dir: L() === 'ar' ? 'rtl' : 'ltr', base: '', title: t('yearOf', { y: y }) + ' — ' + t('appName'), appName: t('appName'), reportTitle: t('yearS'),
      logo: giftSVG(), floral: floralSVG('#C97B84'), pageLabel: t('page'), counter: counter, style: st.settings.pdfStyle === 'color' ? 'color' : 'print', sign: null,
      footerLeft: t('appName') + '  •  ' + t('generatedOn') + ': ' + U.fmtDT(Date.now()),
      event: { name: t('yearOf', { y: dg(y) }), meta: [[t('khatas'), (V.profiles ? V.profiles.name(V.profiles.active()) : '')], [t('yrEventsLbl'), dg(s.events.length)], [t('guests'), dg(s.guests)]] },
      cards: [{ label: t('yearReceived'), value: money(s.rec), accent: true }, { label: t('yearGiven'), value: money(s.give) }, { label: t('totalExpenses'), value: money(s.exp) }, { label: t('yearBalance'), value: money(s.net) }],
      net: null,
      methodTitle: t('byMethod'), methodHead: [t('method'), t('count'), t('amount'), t('share_')],
      methods: MM.map(function (m) { const p = s.rec ? s.by[m].sum / s.rec * 100 : 0; return [t('m_' + m), dg(s.by[m].n), money(s.by[m].sum), p.toFixed(1), dg(Math.round(p)) + '%']; }),
      methodTotal: [t('total'), dg(s.ent.length - s.items), money(s.rec), dg(100) + '%'],
      giftTitle: t('giftItems'), giftHead: [t('serial'), t('itemDesc'), t('from'), t('value')],
      gifts: s.ent.filter(function (x) { return x.method === 'gift'; }).map(function (x, i) { return [dg(i + 1), x.item, x.name, x.amount ? money(x.amount) : '—']; }), giftTotal: '',
      expTitle: t('yrEventsLbl'), expHead: [t('evName'), t('type'), t('date'), t('amount')],
      expenses: s.events.map(function (x) { return [x.e.name, t('t_' + (x.e.type || 'other')), U.fmtDate(x.e.date), money(x.sum)]; }),
      entriesTitle: t('yrGivenTable') + ' (' + dg(s.giv.length) + ')',
      head: [t('serial'), t('name'), t('occasion'), '', t('method'), t('amountOrItem'), t('noteG'), t('date')],
      rows: s.giv.map(function (x, i) { return [dg(i + 1), x.name, x.occasion || '', '', t('m_' + x.method), x.method === 'gift' ? (x.item || t('m_gift')) : money(x.amount), '', U.fmtDate(x.date), x.method === 'gift']; })
    });
  }
  V.yearReport = yearReport;
  ACT.yrPdf = function (d) { U.exportPdf(null, { html: yearReport(d.v), name: t('yearOf', { y: d.v }).replace(/[\\/:*?"<>|]+/g, '_') + '_' + Date.now() + '.pdf' }); };

  /* ================= settings rows from this module ================= */
  HK.settingsRows2 = function (k) {
    return {
      profile2: [['family household পরিবার গোষ্ঠী খানা عائلة أسرة', k.row('families', 'family', t('families'), dg(S().families.length), null, t('familiesSub'))]],
      notif: [['checklist task কাজ চেকলিস্ট countdown কাউন্টডাউন قائمة مهام', k.row('checklist', 'checklist', t('checklist'), null, null, t('ckSetSub'))]]
    };
  };

  /* demo: extend the v2.4 demo with v2.5 data so every screen has something to show */
  const oldDemo = U.loadDemo;
  ACT.demo = function () {
    oldDemo(); const st = S(); const w = st.events[st.events.length - 2] || st.events[0]; if (!w) return;
    const gl = ['সানিয়া খাতুন', 'মারুফ হোসেন', 'আব্দুল করিম', 'তানভীর আহমেদ', 'শফিকুল ইসলাম', 'নাজমা বেগম', 'রফিক উদ্দিন', 'জাহিদ হাসান'];
    gl.forEach(function (n, i) { st.guests.push({ id: U.uid(), eventId: w.id, name: n, phone: '', party: i % 3 + 1, card: i < 6, rsvp: ['yes', 'yes', 'maybe', 'yes', 'yes', 'pending', 'no', 'yes'][i], attended: i < 4 || i === 7, note: '', created: Date.now() + i }); });
    st.budget.push({ id: U.uid(), eventId: w.id, category: 'venue', planned: 25000, note: '' }, { id: U.uid(), eventId: w.id, category: 'food', planned: 35000, note: '' }, { id: U.uid(), eventId: w.id, category: 'decor', planned: 10000, note: '' }, { id: U.uid(), eventId: w.id, category: 'photo', planned: 8000, note: '' });
    const vx = st.expenses.find(function (x) { return x.eventId === w.id && x.category === 'food'; });
    st.vendors.push({ id: U.uid(), eventId: w.id, name: 'হাজী বিরিয়ানি হাউস', category: 'food', phone: '01700000000', total: 45000, note: '', payments: vx ? [{ id: U.uid(), amount: vx.amount, date: vx.date, note: '', expenseId: vx.id }] : [], created: Date.now() });
    applyTemplate(w.id); st.tasks.filter(function (x) { return x.eventId === w.id; }).slice(0, 5).forEach(function (x) { x.done = true; });
    st.families.push({ id: U.uid(), name: 'খালার পরিবার', members: [pkey('সানিয়া খাতুন'), pkey('রুবিনা ইসলাম')], created: Date.now() });
    U.save(); toast(t('demoLoaded')); U.tab('home');
  };
})();
