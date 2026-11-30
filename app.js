/* Read-only attendance report site. Reads data.json produced by the local app. */
(function () {
  'use strict';
  var LEAVES = ['اعتيادية', 'مرضية', 'تعويضية'];
  var CLS = { 'حاضر': 'ok', 'غير مبرر': 'bad', 'اعتيادية': 'leave', 'مرضية': 'sick', 'تعويضية': 'comp' };
  var WD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var MO = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
  var app = document.getElementById('app');
  var D = null, names = {};

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pd(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function arDate(s) { var d = pd(s); return WD[d.getDay()] + ' ' + d.getDate() + ' ' + MO[d.getMonth()] + ' ' + d.getFullYear(); }
  function monthName(ym) { var p = ym.split('-'); return MO[+p[1] - 1] + ' ' + p[0]; }
  function chip(st) { return '<span class="chip ' + (CLS[st] || 'late') + '">' + esc(st) + '</span>'; }
  function n(v, cls) { return v ? (cls ? '<span class="' + cls + '">' + v + '</span>' : String(v)) : '<span class="zero">0</span>'; }
  function hm2min(s) { var p = s.split(':'); return +p[0] * 60 + +p[1]; }
  function pct(m) { m = Math.min(Math.max(m, 420), 900); return ((m - 420) * 100 / 480).toFixed(2); }

  /* Attendance bar over the official shift: blue = present, red = missed minutes (with their count). */
  function strip(r) {
    var st = D.settings, total = Math.max(1, hm2min(st.end) - hm2min(st.start));
    function pc(m) { return +(Math.min(Math.max(m, 0), total) * 100 / total).toFixed(2); }
    function pill(m, t) { return '<span class="pill' + (m ? ' on' : '') + '" title="' + t + '">' + (m ? esc(m) + 'د' : '') + '</span>'; }
    var h = '<div class="barrow" role="img" aria-label="الدخول ' + esc(r['in']) + '، الخروج ' + esc(r.out) + '، زمنية صباحية ' + esc(r.late) + ' دقيقة، زمنية نهاية الدوام ' + esc(r.early) + ' دقيقة">' + pill(r.late, 'زمنية صباحية') + '<div class="strip">';
    if (r['in'] && r.out) {
      var a = pc(r.late), b = pc(total - r.early);
      function seg(cls, x, w) { return '<span class="seg ' + cls + '" style="inset-inline-start:' + x + '%;width:' + w.toFixed(2) + '%"></span>'; }
      if (r.late) h += seg('miss', 0, Math.max(a, 1.5));
      if (b > a) h += seg('here', a, b - a);
      if (r.early) h += seg('miss', Math.min(b, 98.5), Math.max(100 - b, 1.5));
    }
    return h + '</div>' + pill(r.early, 'زمنية نهاية الدوام') + '</div>';
  }
  function scale() {
    var st = D.settings, s0 = hm2min(st.start), total = Math.max(1, hm2min(st.end) - s0), h = '<div class="barrow" aria-hidden="true"><span class="pill"></span><div class="scale">';
    for (var hr = Math.ceil(s0 / 60); hr * 60 <= s0 + total; hr++) {
      h += '<span style="inset-inline-start:' + ((hr * 60 - s0) * 100 / total).toFixed(2) + '%">' + (hr > 12 ? hr - 12 : hr) + '</span>';
    }
    return h + '</div><span class="pill"></span></div>';
  }
  var LEGEND = '<div class="legend"><span><i style="background:var(--here)"></i>وقت الحضور</span><span><i style="background:var(--miss)"></i>زمنية</span></div>';

  /* ---------- calculations (mirror of the local app) ---------- */
  function summarize(from, to, onlyId) {
    var rows = {}, cum = {};
    D.employees.forEach(function (e) {
      if (onlyId != null && e.id !== onlyId) return;
      rows[e.id] = { id: e.id, name: e.name, active: e.active, present: 0, late: 0, early: 0, zamani: 0, period: 0,
        leaves: { 'اعتيادية': 0, 'مرضية': 0, 'تعويضية': 0 }, unjust: 0, days: [], seen: false };
      cum[e.id] = 0;
    });
    D.days.forEach(function (day) {
      var inRange = day.date >= from && day.date <= to;
      day.records.forEach(function (r) {
        var s = rows[r.id]; if (!s) return;
        if (day.date <= to) cum[r.id] += r.counter;
        if (!inRange) return;
        s.seen = true;
        s.days.push({ date: day.date, r: r });
        s.late += r.late; s.early += r.early; s.zamani += r.zamani; s.period += r.counter;
        if (r.status in s.leaves) s.leaves[r.status]++;
        else if (r.status === 'غير مبرر') s.unjust++;
        else if (r.status === 'حاضر') s.present++;
      });
    });
    var dm = D.settings.day_minutes;
    return Object.keys(rows).map(function (k) {
      var s = rows[k]; s.cum = cum[k]; s.cumDays = Math.floor(s.cum / dm); s.cumRem = s.cum % dm; return s;
    }).filter(function (s) { return s.active || s.seen || onlyId != null; })
      .sort(function (a, b) { return a.id - b.id; });
  }
  function lastDay() { for (var i = D.days.length - 1; i >= 0; i--) if (D.days[i].uploaded) return D.days[i]; return null; }

  /* ---------- views ---------- */
  function overview() {
    var day = lastDay();
    if (!day) { app.innerHTML = '<p class="empty">لا توجد بيانات منشورة بعد.</p>'; return; }
    var d = pd(day.date), from = iso(new Date(d.getFullYear(), d.getMonth(), 1));
    var sum = summarize(from, day.date), counts = {};
    day.records.forEach(function (r) { counts[r.status] = (counts[r.status] || 0) + 1; });
    var monthAlerts = D.alerts.filter(function (a) { return a.month === day.date.slice(0, 7); });
    var h = '<div data-view="overview"><div class="head"><div><h1>' + arDate(day.date) + '</h1><p>آخر يوم دوام مسجل</p></div></div>';
    h += '<section class="panel"><div class="big">' +
      '<div><b>' + (counts['حاضر'] || 0) + '</b><span>حاضرون</span></div>' +
      '<div><b>' + ((counts['اعتيادية'] || 0) + (counts['مرضية'] || 0) + (counts['تعويضية'] || 0)) + '</b><span>مجازون</span></div>' +
      '<div><b>' + (counts['غير مبرر'] || 0) + '</b><span>غياب غير مبرر</span></div>' +
      '<div><b>' + monthAlerts.length + '</b><span>تنبيهات هذا الشهر</span></div></div></section>';
    h += '<section class="panel"><header><div><h2>حضور اليوم</h2><p>الشريط يمثل وقت الدوام، والأحمر هو الزمنية (التأخير يميناً والخروج المبكر يساراً) وعددها بجانبه</p></div>' + LEGEND + '</header>' +
      '<div class="table-wrap"><table><thead><tr><th>الموظف</th><th>الحالة</th><th class="n">الدخول</th><th class="n">الخروج</th><th class="hide-sm" style="min-width:320px">' + scale() + '</th><th class="n">زمنية صباحية</th><th class="n">زمنية نهاية الدوام</th></tr></thead><tbody>';
    var byId = {}; day.records.forEach(function (r) { byId[r.id] = r; });
    sum.forEach(function (s) {
      var r = byId[s.id] || { status: '—', late: 0, early: 0 };
      h += '<tr data-day-row="' + s.id + '"><td><a href="#/emp/' + s.id + '">' + esc(s.name) + '</a></td><td>' + chip(r.status) + (r.zamani ? ' <span class="chip late">زمنية يدوية ' + esc(r.zamani) + '</span>' : '') + '</td>' +
        '<td class="n">' + esc(r['in'] || '—') + '</td><td class="n">' + esc(r.out || '—') + '</td><td class="hide-sm">' + (r['in'] ? strip(r) : '') + '</td>' +
        '<td class="n">' + n(r.late, 'late-v') + '</td><td class="n">' + n(r.early, 'early-v') + '</td></tr>';
    });
    h += '</tbody></table></div></section>';
    h += '<section class="panel"><header><div><h2>' + monthName(day.date.slice(0, 7)) + ' حتى الآن</h2><p>الزمنية: التأخير والخروج المبكر تلقائياً، مع الزمنية اليدوية</p></div><a href="#/report?from=' + from + '&to=' + day.date + '">التقرير الكامل</a></header>' + summaryTable(sum, from, day.date, true) + '</section></div>';
    app.innerHTML = h;
  }

  function summaryTable(sum, from, to, compact) {
    var h = '<div class="table-wrap"><table><thead><tr><th>الموظف</th><th class="n">حضور</th><th class="n">زمنية صباحية</th><th class="n">زمنية نهاية الدوام</th><th class="n">زمنية يدوية</th><th class="n">مجموع الزمنية</th><th class="n">أيام متحولة (تراكمي)</th>';
    if (!compact) LEAVES.forEach(function (t) { h += '<th class="n">' + t + '</th>'; });
    h += '<th class="n">غير مبرر</th></tr></thead><tbody>';
    sum.forEach(function (s) {
      h += '<tr data-emp-row="' + s.id + '"><td><a href="#/emp/' + s.id + '?from=' + from + '&to=' + to + '">' + esc(s.name) + '</a></td>' +
        '<td class="n">' + s.present + '</td><td class="n" data-col="late">' + n(s.late, 'late-v') + '</td><td class="n">' + n(s.early, 'early-v') + '</td>' +
        '<td class="n">' + n(s.zamani) + '</td><td class="n"><b>' + s.period + '</b></td>' +
        '<td class="n" title="' + s.cum + ' دقيقة"><b>' + s.cumDays + '</b> <small class="muted">+' + s.cumRem + ' د</small></td>';
      if (!compact) LEAVES.forEach(function (t) { h += '<td class="n" data-col="' + t + '">' + (s.leaves[t] || '') + '</td>'; });
      h += '<td class="n">' + (s.unjust ? '<span class="chip bad">' + s.unjust + '</span>' : '') + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }

  function filters(view, from, to, emp, withEmp) {
    var h = '<form class="panel filters" id="flt"><div><label for="ff">من تاريخ</label><input id="ff" type="date" value="' + from + '"></div>' +
      '<div><label for="ft">إلى تاريخ</label><input id="ft" type="date" value="' + to + '"></div>';
    if (withEmp) {
      h += '<div><label for="fe">الموظف</label><select id="fe"><option value="">كل الموظفين</option>';
      D.employees.forEach(function (e) { h += '<option value="' + e.id + '"' + (emp === e.id ? ' selected' : '') + '>' + esc(e.name) + '</option>'; });
      h += '</select></div>';
    }
    h += '<div><button type="submit">عرض</button></div><div class="quick" style="flex-basis:100%">' +
      '<button type="button" data-q="month">هذا الشهر</button><button type="button" data-q="prev">الشهر السابق</button><button type="button" data-q="year">هذه السنة</button><button type="button" data-q="all">كل الفترة</button></div></form>';
    return h;
  }
  function bindFilters(view, idFixed) {
    var f = document.getElementById('flt'); if (!f) return;
    function go(from, to) {
      var e = document.getElementById('fe'), id = idFixed != null ? idFixed : (e && e.value ? e.value : '');
      location.hash = (id !== '' && idFixed != null ? '#/emp/' + id : '#/report') + '?from=' + from + '&to=' + to + (idFixed == null && id ? '&emp=' + id : '');
    }
    f.addEventListener('submit', function (ev) { ev.preventDefault(); go(document.getElementById('ff').value, document.getElementById('ft').value); });
    f.querySelectorAll('[data-q]').forEach(function (b) {
      b.addEventListener('click', function () {
        var last = lastDay(), ref = last ? pd(last.date) : new Date(), q = b.getAttribute('data-q'), a, z;
        if (q === 'month') { a = new Date(ref.getFullYear(), ref.getMonth(), 1); z = ref; }
        else if (q === 'prev') { a = new Date(ref.getFullYear(), ref.getMonth() - 1, 1); z = new Date(ref.getFullYear(), ref.getMonth(), 0); }
        else if (q === 'year') { a = new Date(ref.getFullYear(), 0, 1); z = ref; }
        else { a = D.days.length ? pd(D.days[0].date) : ref; z = ref; }
        go(iso(a), iso(z));
      });
    });
  }
  var ISO = /^\d{4}-\d{2}-\d{2}$/;
  function defaultRange(q) {
    var last = lastDay(), ref = last ? pd(last.date) : new Date();
    var from = ISO.test(q.from || '') ? q.from : iso(new Date(ref.getFullYear(), ref.getMonth(), 1));
    var to = ISO.test(q.to || '') ? q.to : iso(ref);
    if (from > to) { var t = from; from = to; to = t; }
    return { from: from, to: to };
  }

  function report(q) {
    var r = defaultRange(q), emp = /^\d+$/.test(q.emp || '') ? +q.emp : null;
    var sum = summarize(r.from, r.to, emp);
    var al = D.alerts.filter(function (a) { return (emp == null || a.id === emp) && a.month >= r.from.slice(0, 7) && a.month <= r.to.slice(0, 7); });
    var h = '<div data-view="report"><div class="head"><div><h1>تقرير فترة</h1><p>من ' + arDate(r.from) + ' إلى ' + arDate(r.to) + '</p></div></div>' + filters('report', r.from, r.to, emp, true);
    if (al.length) h += alertsPanel(al);
    h += '<section class="panel"><header><div><h2>الملخص</h2><p>الدقائق بالدقيقة. العدّاد التراكمي لا يُصفَّر، وكل ' + D.settings.day_minutes + ' دقيقة تساوي يوم إجازة.</p></div></header>' + summaryTable(sum, r.from, r.to, false) + '</section></div>';
    app.innerHTML = h; bindFilters('report', null);
  }

  function alertsPanel(al) {
    var h = '<section class="panel alert"><header><div><h2>تنبيهات</h2><p>تجاوز ' + D.settings.alert_threshold + ' أيام اعتيادية أو مرضية في الشهر الواحد</p></div></header><ul class="list">';
    al.forEach(function (a) {
      h += '<li><span><a href="#/emp/' + esc(a.id) + '"><b>' + esc(a.name) + '</b></a> — ' + esc(a.count) + ' أيام ' + esc(a.type) + ' في ' + esc(monthName(a.month)) + '</span><small class="muted">' + a.dates.map(function (x) { return '<span class="num">' + esc(x) + '</span>'; }).join('، ') + '</small></li>';
    });
    return h + '</ul></section>';
  }

  function emp(id, q) {
    var e = null; D.employees.forEach(function (x) { if (x.id === id) e = x; });
    if (!e) { app.innerHTML = '<p class="empty">الموظف غير موجود.</p>'; return; }
    var r = defaultRange(q), s = summarize(r.from, r.to, id)[0], c = D.cumulative[String(id)] || { minutes: 0, days: 0, remainder: 0 };
    var h = '<div data-view="emp"><div class="head"><div><h1>' + esc(e.name) + '</h1><p>الرقم <span class="num">' + e.id + '</span>' + (e.active ? '' : ' — موقوف') + '</p></div></div>';
    h += '<section class="panel"><div class="big"><div><b>' + c.days + '</b><span>أيام متحولة من الدقائق (منذ البداية)</span></div>' +
      '<div><b>' + c.remainder + '</b><span>دقائق متبقية نحو اليوم التالي من ' + D.settings.day_minutes + '</span></div>' +
      '<div><b>' + s.period + '</b><span>دقائق الفترة المختارة</span></div>' +
      '<div><b>' + (s.leaves['اعتيادية'] + s.leaves['مرضية'] + s.leaves['تعويضية']) + '</b><span>أيام إجازة في الفترة</span></div></div></section>';
    h += filters('emp', r.from, r.to, id, false);
    var al = D.alerts.filter(function (a) { return a.id === id; });
    if (al.length) h += alertsPanel(al);
    h += '<section class="panel"><header><div><h2>يوماً بيوم</h2><p>من ' + arDate(r.from) + ' إلى ' + arDate(r.to) + '</p></div>' + LEGEND + '</header>';
    if (!s.days.length) h += '<p class="empty">لا توجد أيام مسجلة في هذه الفترة.</p>';
    else {
      h += '<div class="table-wrap"><table><thead><tr><th>التاريخ</th><th>الحالة</th><th class="n">الدخول</th><th class="n">الخروج</th><th class="hide-sm" style="min-width:320px">' + scale() + '</th><th class="n">زمنية صباحية</th><th class="n">زمنية نهاية الدوام</th><th class="n">زمنية يدوية</th></tr></thead><tbody>';
      s.days.slice().reverse().forEach(function (x) {
        var d = x.r;
        h += '<tr><td>' + arDate(x.date) + '</td><td>' + chip(d.status) + '</td><td class="n">' + (d['in'] || '—') + '</td><td class="n">' + (d.out || '—') + '</td>' +
          '<td class="hide-sm">' + (d['in'] ? strip(d) : '') + '</td><td class="n">' + n(d.late, 'late-v') + '</td><td class="n">' + n(d.early, 'early-v') + '</td><td class="n">' + n(d.zamani) + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    app.innerHTML = h + '</section></div>'; bindFilters('emp', id);
  }

  function alertsView() {
    var h = '<div data-view="alerts"><div class="head"><div><h1>التنبيهات</h1><p>الموظفون الذين تجاوزوا ' + D.settings.alert_threshold + ' أيام إجازة اعتيادية أو مرضية في شهر واحد</p></div></div>';
    h += D.alerts.length ? alertsPanel(D.alerts.slice().reverse()) : '<section class="panel"><p class="empty">لا توجد تنبيهات.</p></section>';
    app.innerHTML = h + '</div>';
  }

  /* ---------- router ---------- */
  function parse() {
    var h = location.hash.replace(/^#/, '') || '/', parts = h.split('?'), q = {};
    (parts[1] || '').split('&').forEach(function (kv) { if (kv) { var p = kv.split('='); q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); } });
    return { path: parts[0], q: q };
  }
  function route() {
    var r = parse(), m, key = 'overview';
    if (r.path === '/report') { key = 'report'; report(r.q); }
    else if ((m = r.path.match(/^\/emp\/(\d+)$/))) { key = 'report'; emp(+m[1], r.q); }
    else if (r.path === '/alerts') { key = 'alerts'; alertsView(); }
    else overview();
    document.querySelectorAll('#nav a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-nav') === key); });
    window.scrollTo(0, 0);
  }

  // only a plain file name next to this page (used for testing with sample-data.json)
  var src = (location.search.match(/[?&]data=([A-Za-z0-9_-]+\.json)(?:&|$)/) || [])[1] || 'data.json';
  if (/[?&]data=/.test(location.search) && !/[?&]data=[A-Za-z0-9_-]+\.json(?:&|$)/.test(location.search)) src = null;
  (src ? fetch(src + '?v=' + Date.now(), { cache: 'no-store' }) : Promise.reject(new Error('bad source'))).then(function (r) {
    if (!r.ok) throw new Error(r.status); return r.json();
  }).then(function (data) {
    D = data; D.employees.forEach(function (e) { names[e.id] = e.name; });
    document.getElementById('updated').textContent = 'آخر تحديث: ' + D.generated_at;
    window.addEventListener('hashchange', route); route();
  }).catch(function () {
    app.innerHTML = '<section class="panel"><p class="empty">تعذر تحميل البيانات. أعد تحميل الصفحة، وإذا استمرت المشكلة فاطلب من مسؤول القسم نشر التقارير من البرنامج.</p></section>';
  });
})();
