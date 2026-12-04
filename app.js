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
  function dmy(s) { var p = String(s || '').split(' '), d = p[0].split('-'); return d.length === 3 ? d[2] + '/' + d[1] + '/' + d[0] + (p[1] ? ' ' + p[1] : '') : String(s || ''); }
  function arDate(s) { var d = pd(s); return WD[d.getDay()] + ' ' + dmy(s); }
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
  var LEGEND = '<div class="legend"><span><i class="lg-here"></i>وقت الحضور</span><span><i class="lg-miss"></i>زمنية</span></div>';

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
  function summaryTable(sum, from, to) {
    var h = '<div class="table-wrap"><table class="summary"><thead><tr class="grp">' +
      '<th rowspan="2">الموظف</th><th rowspan="2" class="n">أيام الحضور</th>' +
      '<th colspan="4" class="n g-zam">الزمنية في الفترة (دقيقة)</th><th rowspan="2" class="n g-cum">أيام متحولة (تراكمي)</th>' +
      '<th colspan="4" class="n g-leave">الإجازات والغياب (أيام)</th></tr><tr>' +
      '<th class="n g-zam">صباحية</th><th class="n g-zam">نهاية الدوام</th><th class="n g-zam">يدوية</th><th class="n g-zam">المجموع</th>';
    LEAVES.forEach(function (t) { h += '<th class="n g-leave">' + t + '</th>'; });
    h += '<th class="n g-leave">غير مبرر</th></tr></thead><tbody>';
    sum.forEach(function (s) {
      h += '<tr data-emp-row="' + s.id + '"><td class="name"><a href="#/emp/' + s.id + '?from=' + from + '&to=' + to + '">' + esc(s.name) + '</a></td>' +
        '<td class="n">' + s.present + '</td><td class="n g-start" data-col="late">' + n(s.late, 'late-v') + '</td><td class="n">' + n(s.early, 'early-v') + '</td>' +
        '<td class="n">' + n(s.zamani) + '</td><td class="n total">' + s.period + '</td>' +
        '<td class="n g-start" title="' + s.cum + ' دقيقة"><b>' + s.cumDays + '</b> <small class="muted">+' + s.cumRem + ' د</small></td>';
      LEAVES.forEach(function (t, i) { h += '<td class="n' + (i === 0 ? ' g-start' : '') + '" data-col="' + t + '">' + (s.leaves[t] || '<span class="zero">—</span>') + '</td>'; });
      h += '<td class="n">' + (s.unjust ? '<span class="chip bad">' + s.unjust + '</span>' : '<span class="zero">—</span>') + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }

  function filters(view, from, to, emp, withEmp) {
    var h = '<form class="toolbar filters" id="flt" role="search" aria-label="اختيار الفترة"><div><label for="ff">من تاريخ</label><input id="ff" type="date" value="' + from + '"></div>' +
      '<div><label for="ft">إلى تاريخ</label><input id="ft" type="date" value="' + to + '"></div>';
    if (withEmp) {
      h += '<div><label for="fe">الموظف</label><select id="fe"><option value="">كل الموظفين</option>';
      D.employees.forEach(function (e) { h += '<option value="' + e.id + '"' + (emp === e.id ? ' selected' : '') + '>' + esc(e.name) + '</option>'; });
      h += '</select></div>';
    }
    h += '<div><button type="submit" class="btn primary">عرض</button></div><div class="quick" role="group" aria-label="فترات جاهزة">' +
      '<button type="button" class="btn ghost sm" data-q="month">هذا الشهر</button><button type="button" class="btn ghost sm" data-q="prev">الشهر السابق</button><button type="button" class="btn ghost sm" data-q="year">هذه السنة</button><button type="button" class="btn ghost sm" data-q="all">كل الفترة</button></div></form>';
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

  /* Comprehensive report: everything published, from the first recorded day to the last. */
  function allReport(q) {
    var emp = /^\d+$/.test(q.emp || '') ? +q.emp : null;
    if (!D.days.length) { app.innerHTML = '<div data-view="all"><section class="panel"><p class="empty">لا توجد بيانات منشورة بعد.</p></section></div>'; return; }
    var from = D.days[0].date, to = D.days[D.days.length - 1].date;
    var sum = summarize(from, to, emp);
    var al = D.alerts.filter(function (a) { return emp == null || a.id === emp; });
    var h = '<div data-view="all"><div class="head"><div><h1>تقرير شامل</h1><p class="sub">كل الفترة المسجلة: من ' + arDate(from) + ' إلى ' + arDate(to) + '</p></div></div>';
    h += '<form class="toolbar filters" id="flt-all" role="search" aria-label="اختيار الموظف"><div><label for="fe">الموظف</label><select id="fe"><option value="">كل الموظفين</option>';
    D.employees.forEach(function (e) { h += '<option value="' + e.id + '"' + (emp === e.id ? ' selected' : '') + '>' + esc(e.name) + '</option>'; });
    h += '</select></div><div><button type="submit" class="btn primary">عرض</button></div></form>';
    if (al.length) h += alertsPanel(al);
    h += '<section class="panel"><header><div><h2>الملخص الشامل</h2><p>التأخير والخروج المبكر زمنية تلقائياً، وتُضاف إليهما الزمنية اليدوية. كل ' + D.settings.day_minutes + ' دقيقة زمنية تساوي يوم إجازة.</p></div></header>' + summaryTable(sum, from, to) + '</section></div>';
    app.innerHTML = h;
    document.getElementById('flt-all').addEventListener('submit', function (ev) {
      ev.preventDefault(); var v = document.getElementById('fe').value; location.hash = '#/all' + (v ? '?emp=' + v : '');
    });
  }

  function report(q) {
    var r = defaultRange(q), emp = /^\d+$/.test(q.emp || '') ? +q.emp : null;
    var sum = summarize(r.from, r.to, emp);
    var al = D.alerts.filter(function (a) { return (emp == null || a.id === emp) && a.month >= r.from.slice(0, 7) && a.month <= r.to.slice(0, 7); });
    var h = '<div data-view="report"><div class="head"><div><h1>تقرير فترة</h1><p class="sub">من ' + arDate(r.from) + ' إلى ' + arDate(r.to) + '</p></div></div>' + filters('report', r.from, r.to, emp, true);
    if (al.length) h += alertsPanel(al);
    h += '<section class="panel"><header><div><h2>الملخص</h2><p>التأخير والخروج المبكر زمنية تلقائياً، وتُضاف إليهما الزمنية اليدوية. كل ' + D.settings.day_minutes + ' دقيقة زمنية تساوي يوم إجازة.</p></div></header>' + summaryTable(sum, r.from, r.to) + '</section></div>';
    app.innerHTML = h; bindFilters('report', null); if (window.enhanceDates) window.enhanceDates(app);
  }

  var WARN_ICO = '<div class="callout-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg></div>';
  function alertsPanel(al) {
    var h = '<section class="callout alert" aria-labelledby="al-h">' + WARN_ICO + '<div><h2 id="al-h">تنبيهات</h2><p class="sub">تجاوز ' + D.settings.alert_threshold + ' أيام اعتيادية أو مرضية في الشهر الواحد</p><ul class="list">';
    al.forEach(function (a) {
      h += '<li><span><a href="#/emp/' + esc(a.id) + '"><b>' + esc(a.name) + '</b></a>، ' + esc(a.count) + ' أيام ' + esc(a.type) + ' في ' + esc(monthName(a.month)) + '</span><small class="muted">' + a.dates.map(function (x) { return '<span class="num">' + esc(dmy(x)) + '</span>'; }).join('، ') + '</small></li>';
    });
    return h + '</ul></div></section>';
  }

  function emp(id, q) {
    var e = null; D.employees.forEach(function (x) { if (x.id === id) e = x; });
    if (!e) { app.innerHTML = '<p class="empty">الموظف غير موجود.</p>'; return; }
    var r = defaultRange(q), s = summarize(r.from, r.to, id)[0], c = D.cumulative[String(id)] || { minutes: 0, days: 0, remainder: 0 };
    var h = '<div data-view="emp"><div class="head"><div><h1>' + esc(e.name) + '</h1><p class="sub">الرقم <span class="num">' + e.id + '</span>' + (e.active ? '' : '، موقوف') + '</p></div><a class="btn ghost" href="#/report">العودة للتقرير</a></div>';
    h += '<div class="big stat-row"><div class="stat s-teal"><b class="num">' + c.days + '</b><span>أيام متحولة من الدقائق (منذ البداية)</span></div>' +
      '<div class="stat s-sun"><b class="num">' + c.remainder + '</b><span>دقائق متبقية نحو اليوم التالي من ' + D.settings.day_minutes + '</span></div>' +
      '<div class="stat s-coral"><b class="num">' + s.period + '</b><span>دقائق الزمنية في الفترة</span></div>' +
      '<div class="stat s-sky"><b class="num">' + (s.leaves['اعتيادية'] + s.leaves['مرضية'] + s.leaves['تعويضية']) + '</b><span>أيام إجازة في الفترة</span></div></div>';
    h += filters('emp', r.from, r.to, id, false);
    var al = D.alerts.filter(function (a) { return a.id === id; });
    if (al.length) h += alertsPanel(al);
    h += '<section class="panel"><header><div><h2>يوماً بيوم</h2><p>من ' + arDate(r.from) + ' إلى ' + arDate(r.to) + '</p></div>' + LEGEND + '</header>';
    if (!s.days.length) h += '<p class="empty">لا توجد أيام مسجلة في هذه الفترة.</p>';
    else {
      h += '<div class="table-wrap"><table><thead><tr><th>التاريخ</th><th>الحالة</th><th class="n">الدخول</th><th class="n">الخروج</th><th class="hide-sm bar-col">' + scale() + '</th><th class="n">زمنية صباحية</th><th class="n">زمنية نهاية الدوام</th><th class="n">زمنية يدوية</th></tr></thead><tbody>';
      s.days.slice().reverse().forEach(function (x) {
        var d = x.r;
        h += '<tr><td>' + arDate(x.date) + '</td><td>' + chip(d.status) + '</td><td class="n">' + (d['in'] || '—') + '</td><td class="n">' + (d.out || '—') + '</td>' +
          '<td class="hide-sm">' + (d['in'] ? strip(d) : '') + '</td><td class="n">' + n(d.late, 'late-v') + '</td><td class="n">' + n(d.early, 'early-v') + '</td><td class="n">' + n(d.zamani) + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    app.innerHTML = h + '</section></div>'; bindFilters('emp', id); if (window.enhanceDates) window.enhanceDates(app);
  }

  /* ---------- router ---------- */
  function parse() {
    var h = location.hash.replace(/^#/, '') || '/', parts = h.split('?'), q = {};
    (parts[1] || '').split('&').forEach(function (kv) { if (kv) { var p = kv.split('='); q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); } });
    return { path: parts[0], q: q };
  }
  function route() {
    var r = parse(), m, key = 'report';
    if (r.path === '/all') { key = 'all'; allReport(r.q); }
    else if ((m = r.path.match(/^\/emp\/(\d+)$/))) { emp(+m[1], r.q); }
    else report(r.q);
    document.querySelectorAll('#nav a').forEach(function (a) { var on = a.getAttribute('data-nav') === key; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    window.scrollTo(0, 0);
  }

  // only a plain file name next to this page (used for testing with sample-data.json)
  var src = (location.search.match(/[?&]data=([A-Za-z0-9_-]+\.json)(?:&|$)/) || [])[1] || 'data.json';
  if (/[?&]data=/.test(location.search) && !/[?&]data=[A-Za-z0-9_-]+\.json(?:&|$)/.test(location.search)) src = null;
  (src ? fetch(src + '?v=' + Date.now(), { cache: 'no-store' }) : Promise.reject(new Error('bad source'))).then(function (r) {
    if (!r.ok) throw new Error(r.status); return r.json();
  }).then(function (data) {
    D = data; D.employees.forEach(function (e) { names[e.id] = e.name; });
    document.getElementById('updated').textContent = 'آخر تحديث: ' + dmy(D.generated_at);
    window.addEventListener('hashchange', route); route();
  }).catch(function () {
    app.innerHTML = '<section class="panel"><p class="empty">تعذر تحميل البيانات. أعد تحميل الصفحة، وإذا استمرت المشكلة فاطلب من مسؤول القسم نشر التقارير من البرنامج.</p></section>';
  });
})();
