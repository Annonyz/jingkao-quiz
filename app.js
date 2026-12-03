/* 警考刷题 · 基本级 —— 纯本地 PWA */
(function () {
  'use strict';
  var BANK = window.BANK;
  var QS = BANK.questions, CATS = BANK.cats;
  var BYID = {}; QS.forEach(function (q) { BYID[q.id] = q; });
  var PAPERS = window.PAPERS || [];
  var PAPER_BYID = {}; PAPERS.forEach(function (p) { PAPER_BYID[p.id] = p; });
  var LSKEY = 'jfz_state_v1';

  /* ---------- 状态 ---------- */
  var VIEWS = {};
  var S = load();
  function load() {
    var d = { rec: {}, wrong: {}, fav: {}, daily: {}, goal: 30, fs: 1, theme: 'auto', papers: {} };
    try {
      var raw = localStorage.getItem(LSKEY);
      if (raw) { var o = JSON.parse(raw); for (var k in d) if (o[k] !== undefined) d[k] = o[k]; }
    } catch (e) {}
    return d;
  }
  function save() { try { localStorage.setItem(LSKEY, JSON.stringify(S)); } catch (e) {} }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function daysAgo(n) { var d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  /* ---------- 工具 ---------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function toast(msg) {
    var t = $('#toast'); if (!t) { t = el('div', 'toast'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._tm); t._tm = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function fmtTime(ms) { var s = Math.floor(ms / 1000), m = Math.floor(s / 60); return m + '分' + (s % 60) + '秒'; }

  /* ---------- 主题 / 字号 ---------- */
  function applyTheme() {
    var t = S.theme;
    if (t === 'auto') t = (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', t === 'dark' ? '#0C1420' : '#163E70');
  }
  function applyFs() { document.documentElement.style.setProperty('--fs', (16 * S.fs) + 'px'); }

  /* ---------- 统计 ---------- */
  function answeredCount() { return Object.keys(S.rec).length; }
  function totalDone() { var n = 0; for (var k in S.rec) n += S.rec[k].n; return n; }
  function totalRight() { var n = 0; for (var k in S.rec) n += S.rec[k].r; return n; }
  function accuracy() { var t = totalDone(); return t ? Math.round(totalRight() / t * 100) : 0; }
  function todayCount() { return S.daily[today()] || 0; }
  function streak() {
    var n = 0, d = new Date();
    if (!(S.daily[today()])) d.setDate(d.getDate() - 1);
    for (;;) {
      var k = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      if (S.daily[k]) { n++; d.setDate(d.getDate() - 1); } else break;
    }
    return n;
  }
  function catStats(key) {
    var list = QS.filter(function (q) { return q.cat === key; });
    var done = 0, right = 0;
    list.forEach(function (q) { var r = S.rec[q.id]; if (r) { done++; right += r.r; } });
    return { total: list.length, done: done, right: right, pct: list.length ? Math.round(done / list.length * 100) : 0 };
  }
  function typeName(t) { return t === 'D' ? '单选题' : t === 'M' ? '多选题' : '判断题'; }

  /* ---------- 路由 ---------- */
  var session = null;
  var view = 'home';
  var params = {};

  function render() {
    var scr = $('#screen');
    scr.innerHTML = '';
    $('#back').style.visibility = 'hidden';
    $('#act').innerHTML = '';
    $('#act').style.display = 'none';
    var f = VIEWS[view];
    if (!f) { view = 'home'; f = VIEWS.home; }
    var node = f(params);
    if (typeof node === 'string') { scr.innerHTML = node; bind(scr); }
    else { scr.appendChild(node); bind(node); }
    $('#tabbar').style.display = (view === 'quiz' || view === 'cards' || view === 'summary' ||
      view === 'exam' || view === 'examCards' || view === 'examResult') ? 'none' : 'flex';
    applyFs(); applyTheme();
  }
  function go(v, p) { view = v; params = p || {}; window.scrollTo(0, 0); render(); }
  function back() {
    if (view === 'quiz' || view === 'cards') go('practice');
    else if (view === 'examCards') go('exam');
    else if (view === 'examSetup') go('practice');
    else if (view === 'exam') { if (confirm('退出本次考试？已作答内容将保留在答题卡中。')) go('home'); }
    else go('home');
  }

  /* ---------- 顶部栏 ---------- */
  function setTop(title, opts) {
    opts = opts || {};
    $('#title').textContent = title;
    var b = $('#back'); b.style.visibility = opts.noBack ? 'hidden' : 'visible';
    var a = $('#act');
    if (opts.action) { a.style.display = 'flex'; a.innerHTML = opts.action.icon; a.onclick = opts.action.fn; }
    else a.style.display = 'none';
  }

  /* ================= 首页 ================= */
  VIEWS.home = function () {
    setTop('警考刷题 · 基本级', { noBack: true });
    var done = answeredCount(), tot = QS.length;
    var h = '<div class="hello">' +
      '<div class="h1">今天也要稳稳的</div>' +
      '<div class="sub">距离 2026 年 3 月执法资格考试还有 <b>' + daysLeft() + '</b> 天</div>' +
      '<div class="hello-row">' +
      '<div class="ring" style="background:conic-gradient(var(--gold) ' + (done / tot * 360) + 'deg, rgba(255,255,255,.18) 0)">' +
      '<span style="color:#fff">' + Math.round(done / tot * 100) + '%</span></div>' +
      '<div class="hello-stats">' +
      '<div><b>' + todayCount() + '</b><small>今日已刷</small></div>' +
      '<div><b>' + streak() + '</b><small>连续天数</small></div>' +
      '<div><b>' + accuracy() + '%</b><small>总正确率</small></div>' +
      '</div></div></div>';

    h += '<div class="grid4">' +
      quick('#2E6BB8', '✎', '顺序练习', '按章节顺序闯关', 'seq') +
      quick('#3C7BD1', '⤨', '乱序练习', '随机打乱每题', 'rand') +
      quick('#8A5A2B', '≡', '专项练习', '按知识点分类', 'cat') +
      quick('#B03A34', '✕', '错题重做', '共 ' + Object.keys(S.wrong).length + ' 题待攻克', 'wrong') +
      quick('#1E5AA8', '▣', '模拟考试', '定时定题一次性作答', 'exam') +
      quick('#6B4E9B', '★', '收藏练习', '已收藏 ' + Object.keys(S.fav).length + ' 题', 'fav') +
      '</div>';

    h += '<div class="card"><div class="card-h"><h3>学习概览</h3><span class="muted">已练 ' + done + '/' + tot + ' 题</span></div>';
    CATS.forEach(function (c) {
      var s = catStats(c.key);
      h += '<div class="bar-row"><div class="nm">' + c.name + '</div><div class="bar"><i style="width:' + s.pct + '%"></i></div>' +
        '<div class="pc">' + s.done + '/' + s.total + '</div></div>';
    });
    h += '</div>';

    h += '<div class="card">' +
      '<button class="list-btn" data-go="papers"><span class="lb-i">📜</span><span class="lb-t">历年真题</span><span class="lb-r">按年份整卷模考</span><span class="arw">›</span></button>' +
      '<button class="list-btn" data-go="fav"><span class="lb-i">★</span><span class="lb-t">我的收藏</span><span class="lb-r">' + Object.keys(S.fav).length + ' 题</span><span class="arw">›</span></button>' +
      '<button class="list-btn" data-go="stats"><span class="lb-i">◷</span><span class="lb-t">学习统计</span><span class="lb-r">正确率 / 每日趋势</span><span class="arw">›</span></button>' +
      '<button class="list-btn" data-go="me"><span class="lb-i">⚙</span><span class="lb-t">设置</span><span class="lb-r">字号 / 主题 / 数据</span><span class="arw">›</span></button>' +
      '</div>';
    h += '<div class="muted" style="text-align:center;padding:6px 0 10px;font-size:.7rem">题库共 ' + tot + ' 题 · 全部数据保存在本机</div>';
    return h;
  };
  function daysLeft() {
    var now = new Date(), exam = new Date(now.getFullYear() + 1, 2, 1);
    return Math.max(0, Math.ceil((exam - now) / 86400000));
  }
  function quick(c, i, t, s, k) {
    return '<button class="quick" data-quick="' + k + '"><span class="qi" style="background:' + c + '">' + i + '</span>' +
      '<span><span class="qt">' + t + '</span><span class="qs">' + s + '</span></span></button>';
  }

  /* ================= 刷题（模式选择） ================= */
  VIEWS.practice = function () {
    setTop('刷题');
    var h = '<div class="card"><div class="card-h"><h3>选择练习方式</h3></div>' +
      '<button class="list-btn" data-quick="seq"><span class="lb-i">1</span><span class="lb-t">顺序练习</span><span class="lb-r">单选→多选→判断</span><span class="arw">›</span></button>' +
      '<button class="list-btn" data-quick="rand"><span class="lb-i">2</span><span class="lb-t">乱序练习</span><span class="lb-r">全部题目随机</span><span class="arw">›</span></button>' +
      '<button class="list-btn" data-quick="cat"><span class="lb-i">3</span><span class="lb-t">专项练习</span><span class="lb-r">按知识点分类</span><span class="arw">›</span></button>' +
      '<button class="list-btn" data-quick="wrong"><span class="lb-i">4</span><span class="lb-t">错题重做</span><span class="lb-r">' + Object.keys(S.wrong).length + ' 题</span><span class="arw">›</span></button>' +
      '<button class="list-btn" data-quick="fav"><span class="lb-i">5</span><span class="lb-t">收藏练习</span><span class="lb-r">' + Object.keys(S.fav).length + ' 题</span><span class="arw">›</span></button>' +
      '<button class="list-btn" data-quick="exam"><span class="lb-i">6</span><span class="lb-t">模拟考试</span><span class="lb-r">定时定题·交卷判分</span><span class="arw">›</span></button>' +
      '<button class="list-btn" data-go="papers"><span class="lb-i">7</span><span class="lb-t">历年真题</span><span class="lb-r">按年份整卷模考</span><span class="arw">›</span></button>' +
      '</div>';
    h += '<div class="card"><div class="card-h"><h3>按题型练</h3></div>' +
      '<div class="seg"><button data-type="D">单选题 ' + QS.filter(function (q) { return q.type === 'D'; }).length + '</button>' +
      '<button data-type="M">多选题 ' + QS.filter(function (q) { return q.type === 'M'; }).length + '</button>' +
      '<button data-type="T">判断题 ' + QS.filter(function (q) { return q.type === 'T'; }).length + '</button></div>' +
      '<div class="muted">选择题型后，将按题型顺序出题。</div></div>';
    h += '<div class="card"><div class="card-h"><h3>今日目标</h3><span class="muted">' + todayCount() + '/' + S.goal + ' 题</span></div>' +
      '<div class="bar"><i style="width:' + Math.min(100, todayCount() / S.goal * 100) + '%"></i></div>' +
      '<div class="muted" style="margin-top:8px">在「我的 → 设置」中可调整目标题量。</div></div>';
    return h;
  };

  /* ================= 专项分类 ================= */
  VIEWS.cat = function () {
    setTop('专项练习');
    var h = '<div class="card"><div class="card-h"><h3>按知识点练习</h3><span class="muted">共 ' + QS.length + ' 题</span></div>';
    CATS.forEach(function (c) {
      var s = catStats(c.key);
      h += '<button class="list-btn" data-cat="' + c.key + '"><span class="lb-i">▤</span><span class="lb-t">' + c.name +
        '<span class="pill">已完成 ' + s.pct + '%</span></span><span class="lb-r">' + s.total + ' 题</span><span class="arw">›</span></button>';
    });
    h += '</div>';
    return h;
  };

  /* ================= 答题 ================= */
  function startSession(ids, title) {
    if (!ids.length) { toast('这里还没有题目'); return; }
    session = { list: ids, i: 0, title: title || '练习', res: {}, t0: Date.now(), q0: Date.now() };
    go('quiz');
  }
  VIEWS.quiz = function () {
    if (!session) { go('home'); return ''; }
    var q = BYID[session.list[session.i]];
    var st = session.res[q.id];
    var answered = !!st;
    var picked = answered ? (st.pick || '') : (session.pick ? Object.keys(session.pick).sort().join('') : '');
    setTop(session.title, {
      action: { icon: '⊞', fn: function () { go('cards'); } }
    });
    var h = '<div class="q-head"><span class="q-type">' + typeName(q.type) + '</span>' +
      '<span>' + (session.i + 1) + '/' + session.list.length + '</span>' +
      '<div class="q-progress"><i style="width:' + (session.i / session.list.length * 100) + '%"></i></div>' +
      '<span>' + esc(q.catName) + '</span></div>';
    h += '<div class="q-stem">' + esc(q.stem) + (q.type === 'T' ? '' : '（　）') + '</div>';
    if (q.type === 'T') {
      h += '<button class="opt' + (answered ? (picked === '对' ? ' right' : ' wrong') : '') + '" data-pick="对"><span class="k">对</span><span>正确</span></button>';
      h += '<button class="opt' + (answered ? (picked === '错' ? ' right' : ' wrong') : '') + '" data-pick="错"><span class="k">错</span><span>错误</span></button>';
    } else {
      q.options.forEach(function (o) {
        var cls = '';
        if (answered) {
          cls = ' locked';
          if (q.answer.indexOf(o.k) >= 0) cls += ' right';
          else if (picked.indexOf(o.k) >= 0) cls += ' wrong';
        } else if (picked.indexOf(o.k) >= 0) cls = ' sel';
        h += '<button class="opt' + cls + '" data-pick="' + o.k + '"><span class="k">' + o.k + '</span><span>' + esc(o.t) + '</span></button>';
      });
    }
    if (!answered && q.type === 'M') {
      h += '<div class="q-actions"><button class="btn primary" data-submit>提交答案</button></div>';
    }
    if (answered) {
      h += '<div class="expl"><h4>' + (st.correct ? '✓ 回答正确' : '✕ 回答错误') +
        ' · 正确答案：' + q.answer + '</h4><p>' + esc(q.expl || '本题暂无解析。') + '</p>' +
        '<div class="note">解析为 AI 生成的考点提示，仅供参考，具体以现行法律法规原文和教材表述为准。</div></div>';
    }
    h += '<div class="q-actions">' +
      '<button class="btn ghost" data-nav="-1"' + (session.i === 0 ? ' disabled' : '') + '>上一题</button>' +
      (answered ? '<button class="btn primary" data-nav="1">' + (session.i === session.list.length - 1 ? '查看成绩' : '下一题') + '</button>'
        : '<button class="btn ghost" data-fav>' + (S.fav[q.id] ? '★ 已收藏' : '☆ 收藏') + '</button>') +
      '</div>';
    if (!answered) {
      h += '<div class="q-actions"><button class="btn ghost" data-fav>' + (S.fav[q.id] ? '★ 已收藏本题' : '☆ 收藏本题') + '</button></div>';
    }
    return h;
  };

  function answer(pick) {
    if (!session) return;
    var q = BYID[session.list[session.i]];
    if (session.res[q.id]) return;
    if (q.type === 'M' && !pick) return;
    var correct = (q.type === 'T') ? (pick === q.answer) : (pick === q.answer);
    session.res[q.id] = { pick: pick, correct: correct };
    var r = S.rec[q.id] || { n: 0, r: 0 };
    r.n++; if (correct) r.r++; S.rec[q.id] = r;
    if (!correct) S.wrong[q.id] = Date.now();
    else if (S.wrong[q.id] && r.r >= 2) delete S.wrong[q.id];
    var k = today(); S.daily[k] = (S.daily[k] || 0) + 1;
    save(); render();
  }
  function submitMulti() {
    if (!session) return;
    var q = BYID[session.list[session.i]];
    var st = session.res[q.id];
    if (st) return;
    var sel = session.pick || {};
    var keys = Object.keys(sel).sort();
    if (!keys.length) { toast('请先选择答案'); return; }
    answer(keys.join(''));
    session.pick = {};
  }

  /* ================= 答题卡 ================= */
  VIEWS.cards = function () {
    if (!session) { go('home'); return ''; }
    setTop('答题卡', { action: { icon: '✕', fn: function () { go('quiz'); } } });
    var h = '<div class="card"><div class="card-h"><h3>答题卡</h3><span class="muted">已答 ' + Object.keys(session.res).length + '/' + session.list.length + '</span></div><div class="card-grid">';
    session.list.forEach(function (id, i) {
      var st = session.res[id], q = BYID[id], cls = '';
      if (st) cls = st.correct ? 'ok' : 'bad';
      if (i === session.i) cls += ' cur';
      h += '<button class="' + cls + '" data-jump="' + i + '">' + (i + 1) + '</button>';
    });
    h += '</div></div>';
    h += '<div class="card"><div class="muted">绿色 = 答对，红色 = 答错，未作答为空白。点击题号可跳转。</div></div>';
    h += '<div class="q-actions"><button class="btn ghost" data-end>结束本次练习</button></div>';
    return h;
  };

  /* ================= 成绩小结 ================= */
  VIEWS.summary = function () {
    if (!session) { go('home'); return ''; }
    var ids = session.list, right = 0, done = 0;
    ids.forEach(function (id) { var st = session.res[id]; if (st) { done++; if (st.correct) right++; } });
    var dur = Date.now() - session.t0;
    var acc = done ? Math.round(right / done * 100) : 0;
    setTop('本次成绩', { noBack: true });
    var h = '<div class="card" style="text-align:center;padding:22px">' +
      '<div style="font-size:2.4rem;font-weight:700;color:var(--blue-2)">' + acc + '<span style="font-size:1rem">%</span></div>' +
      '<div class="muted">正确率</div>' +
      '<div class="stat-grid" style="margin-top:16px">' +
      '<div class="stat" style="box-shadow:none;background:var(--bg)"><b>' + done + '</b><span>已作答</span></div>' +
      '<div class="stat" style="box-shadow:none;background:var(--bg)"><b>' + right + '</b><span>答对</span></div>' +
      '<div class="stat" style="box-shadow:none;background:var(--bg)"><b>' + (done - right) + '</b><span>答错</span></div>' +
      '<div class="stat" style="box-shadow:none;background:var(--bg)"><b>' + (ids.length - done) + '</b><span>未作答</span></div>' +
      '</div>' +
      '<div class="muted" style="margin-top:12px">用时 ' + fmtTime(dur) + ' · 共 ' + ids.length + ' 题</div></div>';
    h += '<div class="card"><div class="card-h"><h3>本次错题</h3></div>';
    var wl = ids.filter(function (id) { return session.res[id] && !session.res[id].correct; });
    if (!wl.length) h += '<div class="muted">全部答对，很棒！</div>';
    else wl.forEach(function (id) {
      var q = BYID[id];
      h += '<button class="list-btn" data-rewrong="' + id + '"><span class="lb-i">✕</span><span class="lb-t">' + esc(q.stem.slice(0, 42)) + '…</span><span class="lb-r">正确答案 ' + q.answer + '</span></button>';
    });
    h += '</div>';
    h += '<div class="q-actions"><button class="btn ghost" data-again="0">再练一组</button>' +
      '<button class="btn primary" data-home>回到首页</button></div>';
    return h;
  };

  /* ================= 错题本 / 收藏 ================= */
  VIEWS.wrong = function () {
    setTop('错题本');
    var ids = Object.keys(S.wrong).sort(function (a, b) { return S.wrong[b] - S.wrong[a]; });
    var h = '';
    if (!ids.length) h = '<div class="card"><div class="empty"><div class="e-ico">✓</div>还没有错题<br><span class="muted">继续加油，稳住正确率</span></div></div>';
    else {
      h += '<div class="card"><div class="card-h"><h3>共 ' + ids.length + ' 题待攻克</h3>' +
        '<button class="muted" data-clearwrong>清空</button></div>' +
        '<button class="btn primary" data-quick="wrong">开始重做</button></div>';
      h += '<div class="card">';
      ids.forEach(function (id) {
        var q = BYID[id]; if (!q) return;
        h += '<div class="list-btn" data-show="' + id + '"><span class="lb-i">✕</span><span class="lb-t">' + esc(q.stem.slice(0, 40)) + '…' +
          '<span class="pill bad">' + typeName(q.type) + '</span></span><span class="lb-r">' + esc(q.catName) + '</span></div>';
      });
      h += '</div>';
    }
    return h;
  };
  VIEWS.fav = function () {
    setTop('我的收藏');
    var ids = Object.keys(S.fav);
    var h = '';
    if (!ids.length) h = '<div class="card"><div class="empty"><div class="e-ico">☆</div>还没有收藏<br><span class="muted">答题时点「收藏」把好题存起来</span></div></div>';
    else {
      h += '<div class="card"><button class="btn primary" data-quick="fav">练习收藏题（' + ids.length + '）</button></div><div class="card">';
      ids.forEach(function (id) {
        var q = BYID[id]; if (!q) return;
        h += '<div class="list-btn" data-show="' + id + '"><span class="lb-i">★</span><span class="lb-t">' + esc(q.stem.slice(0, 40)) + '…' +
          '</span><span class="lb-r">' + esc(q.catName) + '</span></div>';
      });
      h += '</div>';
    }
    return h;
  };

  /* ================= 统计 ================= */
  VIEWS.stats = function () {
    setTop('学习统计');
    var h = '<div class="stat-grid">' +
      '<div class="stat"><b>' + answeredCount() + '</b><span>已练题数</span></div>' +
      '<div class="stat"><b>' + totalDone() + '</b><span>累计答题</span></div>' +
      '<div class="stat"><b>' + accuracy() + '%</b><span>总正确率</span></div>' +
      '<div class="stat"><b>' + streak() + '</b><span>连续打卡</span></div></div>';
    h += '<div class="card"><div class="card-h"><h3>近 7 日练习量</h3></div>';
    var maxv = 1, i, k;
    for (i = 0; i < 7; i++) { k = daysAgo(i); maxv = Math.max(maxv, S.daily[k] || 0); }
    for (i = 6; i >= 0; i--) {
      k = daysAgo(i); var v = S.daily[k] || 0;
      var lbl = k.slice(5) + (i === 0 ? ' 今天' : '');
      h += '<div class="bar-row"><div class="nm" style="width:76px">' + lbl + '</div><div class="bar"><i style="width:' + (v / maxv * 100) + '%"></i></div><div class="pc">' + v + ' 题</div></div>';
    }
    h += '</div>';
    h += '<div class="card"><div class="card-h"><h3>打卡日历</h3><button class="muted" data-go="checkin">展开日历 ›</button></div>' +
      '<div class="cal-preview">' + calMini() + '</div></div>';
    h += '<div class="card"><div class="card-h"><h3>各专项掌握度</h3><span class="muted">按已练题数</span></div>';
    CATS.forEach(function (c) {
      var s = catStats(c.key);
      h += '<div class="bar-row"><div class="nm">' + c.name + '</div><div class="bar"><i style="width:' + s.pct + '%"></i></div>' +
        '<div class="pc">' + s.done + '/' + s.total + '</div></div>';
    });
    h += '</div>';
    var weak = CATS.map(function (c) { return { c: c, s: catStats(c.key) }; })
      .filter(function (x) { return x.s.done >= 5; })
      .sort(function (a, b) { return (a.s.right / a.s.done) - (b.s.right / b.s.done); }).slice(0, 3);
    if (weak.length) {
      h += '<div class="card"><div class="card-h"><h3>薄弱专项</h3></div><div class="muted">建议优先加强：</div>';
      weak.forEach(function (x) {
        h += '<button class="list-btn" data-cat="' + x.c.key + '"><span class="lb-i">!</span><span class="lb-t">' + x.c.name +
          '</span><span class="lb-r">正确率 ' + Math.round(x.s.right / x.s.done * 100) + '%</span></button>';
      });
      h += '</div>';
    }
    return h;
  };

  /* ================= 我的 / 设置 ================= */
  VIEWS.me = function () {
    setTop('我的');
    var h = '<div class="card"><div class="card-h"><h3>显示</h3></div>' +
      '<div class="set-row"><div><div class="st">深色模式</div><div class="sd">夜间刷题更护眼</div></div>' +
      '<div class="switch' + (themeCur() === 'dark' ? ' on' : '') + '" data-toggle-theme><i></i></div></div>' +
      '<div class="set-row"><div><div class="st">字体大小</div><div class="sd">适应不同年龄与视力</div></div>' +
      '<div class="stepper"><button data-fs="-1">A-</button><b>' + Math.round(S.fs * 100) + '%</b><button data-fs="1">A+</button></div></div>' +
      '<div class="set-row"><div><div class="st">每日目标</div><div class="sd">计划每天刷题量</div></div>' +
      '<div class="stepper"><button data-goal="-10">-</button><b>' + S.goal + '</b><button data-goal="10">+</button></div></div>' +
      '</div>';
    h += '<div class="card"><div class="card-h"><h3>数据</h3></div>' +
      '<button class="list-btn" data-export><span class="lb-i">↓</span><span class="lb-t">导出学习记录</span><span class="lb-r">备份用</span></button>' +
      '<button class="list-btn" data-import><span class="lb-i">↑</span><span class="lb-t">导入学习记录</span><span class="lb-r">换机恢复</span></button>' +
      '<button class="list-btn" data-export-bank><span class="lb-i">≡</span><span class="lb-t">导出全部题目与解析</span><span class="lb-r">校对用</span></button>' +
      '<button class="list-btn" data-reset><span class="lb-i">✕</span><span class="lb-t">清空学习记录</span><span class="lb-r">不可撤销</span></button>' +
      '</div>';
    h += '<div class="card"><div class="card-h"><h3>关于</h3></div>' +
      '<div class="muted">题库来源：《基本级题库》Word 文档，共 ' + QS.length + ' 题（单选 ' + QS.filter(function (q) { return q.type === 'D'; }).length +
      ' / 多选 ' + QS.filter(function (q) { return q.type === 'M'; }).length + ' / 判断 ' + QS.filter(function (q) { return q.type === 'T'; }).length + '），按公安机关人民警察基本级考试知识点自动分类。</div>' +
      '<div class="muted" style="margin-top:8px">题目解析由 AI 生成，属考点提示，仅供参考，不作为执法依据；请以现行法律法规原文与公安院校教材为准。</div>' +
      '<div class="muted" style="margin-top:8px">本应用完全离线运行，所有学习数据仅保存在本机浏览器中，不上传任何服务器。</div>' +
      '</div>';
    return h;
  };
  function themeCur() {
    if (S.theme !== 'auto') return S.theme;
    return (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }

  /* ================= 模拟考试 ================= */
  var EXAM_PRESETS = [
    { key: 'std',   name: '标准卷', desc: '100 题 · 60 分钟 · 单选 50 / 多选 20 / 判断 30', d: 60, n: 100, mix: { D: 50, M: 20, T: 30 } },
    { key: 'fast',  name: '快速卷', desc: '50 题 · 30 分钟 · 单选 30 / 多选 10 / 判断 10', d: 30, n: 50,  mix: { D: 30, M: 10, T: 10 } },
    { key: 'custom',name: '自定义', desc: '自选题量、时长与抽题范围', d: 45, n: 60,  mix: null }
  ];
  var examCfg = { preset: 'std', minutes: 60, count: 100, scope: 'all', cat: 'anti' };
  function presetCur() {
    for (var i = 0; i < EXAM_PRESETS.length; i++) if (EXAM_PRESETS[i].key === examCfg.preset) return EXAM_PRESETS[i];
    return EXAM_PRESETS[0];
  }
  function fmtClock(ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), ss = s % 60;
    if (m >= 60) return Math.floor(m / 60) + '时' + pad(m % 60) + '分';
    return pad(m) + ':' + pad(ss);
  }
  function buildExamList(cfg) {
    var pool = QS.slice();
    if (cfg.scope && cfg.scope !== 'all') pool = pool.filter(function (q) { return q.cat === cfg.scope; });
    if (!pool.length) return [];
    var mix = cfg.mix, out = [], used = {};
    if (!mix) {
      var tot = pool.length;
      var nD = Math.round(pool.filter(function (q) { return q.type === 'D'; }).length / tot * cfg.count);
      var nM = Math.round(pool.filter(function (q) { return q.type === 'M'; }).length / tot * cfg.count);
      mix = { D: nD, M: nM, T: cfg.count - nD - nM };
    }
    ['D', 'M', 'T'].forEach(function (t) {
      var arr = shuffle(pool.filter(function (q) { return q.type === t; })).slice(0, mix[t] || 0);
      arr.forEach(function (q) { used[q.id] = 1; out.push(q.id); });
    });
    if (out.length < cfg.count) {
      var extra = shuffle(pool.filter(function (q) { return !used[q.id]; })).slice(0, cfg.count - out.length);
      extra.forEach(function (q) { out.push(q.id); });
    }
    return out;
  }

  /* ================= 历年真题（结构仿真卷） ================= */
  VIEWS.papers = function () {
    setTop('历年真题');
    var h = '<div class="card"><div class="card-h"><h3>按年份整卷模考</h3><span class="muted">' + PAPERS.length + ' 卷</span></div>';
    if (!PAPERS.length) h += '<div class="muted">暂无试卷数据</div>';
    PAPERS.forEach(function (p) {
      var st = S.papers[p.id] || { n: 0, best: 0, last: 0 };
      var stat = st.n ? ('已考 ' + st.n + ' 次 · 最高 ' + st.best + ' 分') : '未考过';
      h += '<button class="list-btn" data-paper="' + p.id + '"><span class="lb-i">' + p.year + '</span>' +
        '<span class="lb-t">' + p.title + '<span class="pill">' + p.desc + '</span></span>' +
        '<span class="lb-r">' + stat + '</span><span class="arw">›</span></button>';
    });
    h += '</div>';
    h += '<div class="card"><div class="card-h"><h3>说明</h3></div><div class="muted">' +
      '公安执法资格考试为内部命题，官方历年真题<b>从未公开发布</b>，网上流传的多为题库与模拟卷，' +
      '公开可核验的原卷（完整题目 + 答案 + 解析）几乎不存在。<br><br>' +
      '因此本模块提供的是<b>真题结构仿真卷</b>：严格按该考试公开的卷面结构组卷——' +
      '120 题 / 100 分制 / 60 分及格 / 120 分钟 / 单选 50 + 多选 20 + 判断 50，' +
      '10 个知识点专项均衡分布，题目从本机题库按年份确定性抽取。<br><br>' +
      '用途是<b>全真节奏训练 + 查漏补缺</b>，不等同于官方真题原卷。<br><br>' +
      '若你拿到真题 PDF（购买或下载的电子卷），发给我即可逐题录入为真正的历年真题卷，与仿真卷并存。</div></div>';
    return h;
  };

  function startPaper(pid) {
    var p = null;
    PAPERS.forEach(function (x) { if (x.id === pid) p = x; });
    if (!p) { toast('试卷不存在'); return; }
    session = {
      mode: 'exam', list: p.qids.slice(), i: 0, title: p.title, res: {}, picks: {},
      t0: Date.now(), deadline: Date.now() + p.minutes * 60000, warned: false, paperId: p.id
    };
    go('exam');
  };
  VIEWS.examSetup = function () {
    setTop('模拟考试');
    var h = '<div class="card"><div class="card-h"><h3>选择试卷</h3></div><div class="seg">';
    EXAM_PRESETS.forEach(function (p) {
      h += '<button data-preset="' + p.key + '" class="' + (examCfg.preset === p.key ? 'on' : '') + '">' + p.name + '</button>';
    });
    h += '</div><div class="muted">' + presetCur().desc + '</div>';
    if (examCfg.preset === 'custom') {
      h += '<div class="set-row"><div><div class="st">题量</div><div class="sd">20 - 200 题</div></div>' +
        '<div class="stepper"><button data-ecount="-10">-</button><b>' + examCfg.count + '</b><button data-ecount="10">+</button></div></div>';
      h += '<div class="set-row"><div><div class="st">考试时长</div><div class="sd">10 - 180 分钟</div></div>' +
        '<div class="stepper"><button data-emin="-5">-</button><b>' + examCfg.minutes + '</b><button data-emin="5">+</button></div></div>';
    }
    h += '<div class="set-row"><div><div class="st">抽题范围</div><div class="sd">全题库或指定专项</div></div>' +
      '<select data-scope class="sel"><option value="all"' + (examCfg.scope === 'all' ? ' selected' : '') + '>全题库</option>' +
      CATS.map(function (c) {
        return '<option value="' + c.key + '"' + (examCfg.scope === c.key ? ' selected' : '') + '>' + c.name + '</option>';
      }).join('') + '</select></div>';
    h += '</div>';
    h += '<div class="card"><div class="card-h"><h3>考试须知</h3></div><div class="muted">' +
      '· 全程计时，到时自动交卷。<br>' +
      '· 不即时判分，全部作答后统一判分。<br>' +
      '· 可随时跳题、改答案，交卷前在答题卡查看。<br>' +
      '· 模拟考试计入正确率与错题本，不计入每日打卡题量。<br>' +
      '· 考试过程中请勿刷新页面或关闭浏览器。</div></div>';
    h += '<div class="q-actions"><button class="btn primary" data-exam-start>开始考试</button></div>';
    return h;
  };

  function startExam() {
    var p = presetCur();
    var cfg = { preset: examCfg.preset, minutes: examCfg.minutes, count: examCfg.count, scope: examCfg.scope, mix: p.mix };
    var ids = buildExamList(cfg);
    if (!ids.length) { toast('该范围没有题目'); return; }
    session = {
      mode: 'exam', list: ids, i: 0, title: '模拟考试', res: {}, picks: {},
      t0: Date.now(), deadline: Date.now() + cfg.minutes * 60000, warned: false
    };
    go('exam');
  }

  VIEWS.exam = function () {
    if (!session || session.mode !== 'exam') { go('home'); return ''; }
    var q = BYID[session.list[session.i]];
    var pick = session.picks[q.id] || '';
    setTop(session.title || '模拟考试', { action: { icon: '⊞', fn: function () { go('examCards'); } } });
    var left = Math.max(0, session.deadline - Date.now());
    var h = '<div class="exam-bar"><span>剩余 <b id="exam-timer">' + fmtClock(left) + '</b></span>' +
      '<span class="eb-n">' + (session.i + 1) + '/' + session.list.length + '</span>' +
      '<span class="eb-b" data-exam-submit>交卷</span></div>';
    h += '<div class="q-progress"><i style="width:' + (session.i / session.list.length * 100) + '%"></i></div>';
    h += '<div class="q-stem">' + esc(q.stem) + (q.type === 'T' ? '' : '（　）') + '</div>';
    if (q.type === 'T') {
      h += '<button class="opt' + (pick === '对' ? ' sel' : '') + '" data-expick="对"><span class="k">对</span><span>正确</span></button>';
      h += '<button class="opt' + (pick === '错' ? ' sel' : '') + '" data-expick="错"><span class="k">错</span><span>错误</span></button>';
    } else {
      q.options.forEach(function (o) {
        h += '<button class="opt' + (pick.indexOf(o.k) >= 0 ? ' sel' : '') + '" data-expick="' + o.k + '">' +
          '<span class="k">' + o.k + '</span><span>' + esc(o.t) + '</span></button>';
      });
    }
    if (q.type === 'M') h += '<div class="muted" style="margin-top:4px">多选题：可选择多个选项，答对需全部选对（少选、多选、错选均不得分）。</div>';
    if (pick) h += '<div class="muted" style="margin-top:8px">本题已作答：<b style="color:var(--blue-2)">' + esc(pick) + '</b></div>';
    h += '<div class="q-actions">' +
      '<button class="btn ghost" data-enav="-1"' + (session.i === 0 ? ' disabled' : '') + '>上一题</button>' +
      (session.i === session.list.length - 1
        ? '<button class="btn primary" data-exam-submit>交卷</button>'
        : '<button class="btn primary" data-enav="1">下一题</button>') +
      '</div>';
    return h;
  };

  VIEWS.examCards = function () {
    if (!session || session.mode !== 'exam') { go('home'); return ''; }
    setTop('答题卡', { action: { icon: '✕', fn: function () { go('exam'); } } });
    var answered = 0;
    session.list.forEach(function (id) { if (session.picks[id]) answered++; });
    var left = Math.max(0, session.deadline - Date.now());
    var h = '<div class="exam-bar"><span>剩余 <b id="exam-timer">' + fmtClock(left) + '</b></span>' +
      '<span class="eb-n">已答 ' + answered + '/' + session.list.length + '</span></div>';
    h += '<div class="card"><div class="card-h"><h3>答题卡</h3><span class="muted">已答 ' + answered + '/' + session.list.length + '</span></div><div class="card-grid">';
    session.list.forEach(function (id, i) {
      var cls = session.picks[id] ? 'ok' : '';
      if (i === session.i) cls += ' cur';
      h += '<button class="' + cls + '" data-ejump="' + i + '">' + (i + 1) + '</button>';
    });
    h += '</div></div>';
    h += '<div class="card"><div class="muted">绿色 = 已作答，空白 = 未作答（未答按 0 分计）。点击题号可跳转。</div></div>';
    h += '<div class="q-actions"><button class="btn primary" data-exam-submit>交卷</button></div>';
    return h;
  };

  function submitExam(auto) {
    if (!session || session.mode !== 'exam') return;
    if (!auto && !confirm('确定交卷？未作答的题目按 0 分计。')) return;
    var ids = session.list, res = {}, right = 0, done = 0;
    var byType = { D: { n: 0, r: 0 }, M: { n: 0, r: 0 }, T: { n: 0, r: 0 } };
    ids.forEach(function (id) {
      var q = BYID[id], pick = session.picks[id] || '';
      var correct = pick ? (pick === q.answer) : false;
      byType[q.type].n++;
      if (pick) done++;
      if (correct) { right++; byType[q.type].r++; }
      res[id] = { pick: pick, correct: correct };
      var r = S.rec[id] || { n: 0, r: 0 };
      r.n++; if (correct) r.r++; S.rec[id] = r;
      if (pick && !correct) S.wrong[id] = Date.now();
    });
    var dur = Date.now() - session.t0;
    session.mode = 'examResult';
    session.res = res;
    session.byType = byType;
    session.dur = dur;
    session.answered = done;
    session.score = ids.length ? Math.round(right / ids.length * 100) : 0;
    if (session.paperId) {
      var ps = S.papers[session.paperId] || { n: 0, best: 0, last: 0 };
      ps.n++;
      ps.last = session.score;
      if (session.score > ps.best) ps.best = session.score;
      ps.lastAt = Date.now();
      S.papers[session.paperId] = ps;
    }
    save();
    go('examResult');
    if (auto) toast('考试时间到，已自动交卷');
  }

  VIEWS.examResult = function () {
    if (!session || session.mode !== 'examResult') { go('home'); return ''; }
    var ids = session.list, right = 0, done = 0;
    ids.forEach(function (id) { var st = session.res[id]; if (st && st.pick) done++; if (st && st.correct) right++; });
    var score = ids.length ? Math.round(right / ids.length * 100) : 0;
    var pass = score >= 60;
    setTop(session.title || '成绩报告', { noBack: true });
    var h = '<div class="card" style="text-align:center;padding:22px">' +
      '<div style="font-size:3rem;font-weight:800;color:' + (pass ? 'var(--ok)' : 'var(--bad)') + '">' + score +
      '<span style="font-size:1rem">/100</span></div>' +
      '<div class="muted">' + (pass ? '本次考试合格' : '本次考试未达 60 分') + ' · 用时 ' + fmtTime(session.dur) + '</div>' +
      '<div class="stat-grid" style="margin-top:16px">' +
      '<div class="stat" style="box-shadow:none;background:var(--bg)"><b>' + done + '</b><span>已作答</span></div>' +
      '<div class="stat" style="box-shadow:none;background:var(--bg)"><b>' + right + '</b><span>答对</span></div>' +
      '<div class="stat" style="box-shadow:none;background:var(--bg)"><b>' + (done - right) + '</b><span>答错</span></div>' +
      '<div class="stat" style="box-shadow:none;background:var(--bg)"><b>' + (ids.length - done) + '</b><span>未作答</span></div>' +
      '</div></div>';
    h += '<div class="card"><div class="card-h"><h3>分题型正确率</h3></div>';
    ['D', 'M', 'T'].forEach(function (t) {
      var b = session.byType[t], pct = b.n ? Math.round(b.r / b.n * 100) : 0;
      h += '<div class="bar-row"><div class="nm">' + typeName(t) + '</div><div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="pc">' + b.r + '/' + b.n + '</div></div>';
    });
    h += '</div>';
    var wl = ids.filter(function (id) { return session.res[id] && session.res[id].pick && !session.res[id].correct; });
    h += '<div class="card"><div class="card-h"><h3>本次错题</h3><span class="muted">' + wl.length + ' 题</span></div>';
    if (!wl.length) h += '<div class="muted">全部答对，非常棒！</div>';
    else wl.forEach(function (id) {
      var q = BYID[id];
      h += '<button class="list-btn" data-rewrong="' + id + '"><span class="lb-i">✕</span><span class="lb-t">' +
        esc(q.stem.slice(0, 40)) + '…</span><span class="lb-r">正确答案 ' + q.answer + '</span></button>';
    });
    h += '</div>';
    if (session.paperId) {
      var pp = null; PAPERS.forEach(function (x) { if (x.id === session.paperId) pp = x; });
      var pst = S.papers[session.paperId] || { n: 0, best: 0 };
      h += '<div class="card"><div class="card-h"><h3>' + (pp ? pp.title : '历年真题') + '</h3><span class="muted">已考 ' + pst.n + ' 次</span></div>' +
        '<div class="muted">本卷历史最高分 <b style="color:var(--blue-2)">' + pst.best + '</b> 分 · 本次 ' + score + ' 分</div></div>';
    }
    h += '<div class="q-actions"><button class="btn ghost" data-exam-again>再考一次</button>' +
      '<button class="btn primary" data-home>回到首页</button></div>';
    return h;
  };

  /* ================= 打卡日历 ================= */
  function ymd(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function monthDays(y, m) { return new Date(y, m, 0).getDate(); }
  function calMini() {
    var h = '', i;
    for (i = 13; i >= 0; i--) {
      var k = daysAgo(i), v = S.daily[k] || 0;
      var lv = v === 0 ? '' : v < 10 ? 'h1' : v < 30 ? 'h2' : 'h3';
      h += '<i class="' + lv + '" title="' + k + ' ' + v + ' 题"></i>';
    }
    return h;
  }
  VIEWS.checkin = function () {
    var off = params.off || 0;
    var base = new Date();
    base.setDate(1); base.setMonth(base.getMonth() + off);
    var y = base.getFullYear(), m = base.getMonth() + 1;
    setTop('打卡日历');
    var first = new Date(y, m - 1, 1);
    var offset = (first.getDay() + 6) % 7;   // 周一为一周之始
    var days = monthDays(y, m);
    var h = '<div class="card"><div class="card-h">' +
      '<button class="cal-nav" data-cal="-1">‹</button>' +
      '<h3>' + y + ' 年 ' + m + ' 月</h3>' +
      '<button class="cal-nav" data-cal="1">›</button></div>';
    h += '<div class="cal">';
    ['一', '二', '三', '四', '五', '六', '日'].forEach(function (w) { h += '<div class="cal-h">' + w + '</div>'; });
    var i, cell = 0;
    for (i = 0; i < offset; i++) { h += '<div></div>'; cell++; }
    for (i = 1; i <= days; i++) {
      var k = ymd(y, m, i), v = S.daily[k] || 0;
      var cls = 'cd';
      if (v > 0) cls += ' has';
      if (v >= S.goal) cls += ' ok';
      if (k === today()) cls += ' today';
      h += '<div class="' + cls + '"><span>' + i + '</span>' + (v ? '<span class="n">' + v + '</span>' : '') + '</div>';
    }
    h += '</div>';
    var monthDone = 0, monthTotal = 0;
    for (i = 1; i <= days; i++) {
      var vv = S.daily[ymd(y, m, i)] || 0;
      if (vv) monthDone++;
      monthTotal += vv;
    }
    h += '<div class="muted" style="margin-top:12px">本月刷题 <b>' + monthTotal + '</b> 题 · 打卡 <b>' + monthDone + '</b> 天 · 达标（≥' + S.goal + ' 题）<b>' +
      monthGoalDays(y, m) + '</b> 天</div></div>';
    h += '<div class="card"><div class="card-h"><h3>打卡说明</h3></div><div class="muted">' +
      '· 每天完成 ' + S.goal + ' 题即算达标，在日历上显示为绿色。<br>' +
      '· 连续打卡天数：' + streak() + ' 天。<br>' +
      '· 每日目标可在「我的 → 设置」里调整。</div></div>';
    return h;
  };
  function monthGoalDays(y, m) {
    var n = 0, days = monthDays(y, m), i;
    for (i = 1; i <= days; i++) if ((S.daily[ymd(y, m, i)] || 0) >= S.goal) n++;
    return n;
  }

  /* ================= 事件绑定 ================= */
  function bind(root) {
    $$('[data-go]', root).forEach(function (b) { b.onclick = function () { go(b.getAttribute('data-go')); }; });
    $$('[data-quick]', root).forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-quick');
        if (k === 'seq') {
          var ids = QS.map(function (q) { return q.id; });
          startSession(ids, '顺序练习');
        } else if (k === 'rand') {
          startSession(shuffle(QS.map(function (q) { return q.id; })), '乱序练习');
        } else if (k === 'cat') go('cat');
        else if (k === 'wrong') {
          var ids = Object.keys(S.wrong);
          if (!ids.length) { toast('还没有错题'); return; }
          startSession(ids, '错题重做');
        } else if (k === 'fav') {
          var ids = Object.keys(S.fav);
          if (!ids.length) { toast('还没有收藏'); return; }
          startSession(ids, '收藏练习');
        } else if (k === 'exam') go('examSetup');
      };
    });
    $$('[data-paper]', root).forEach(function (b) {
      b.onclick = function () { startPaper(b.getAttribute('data-paper')); };
    });
    $$('[data-cat]', root).forEach(function (b) {
      b.onclick = function () {
        var key = b.getAttribute('data-cat');
        var c = null; CATS.forEach(function (x) { if (x.key === key) c = x; });
        var ids = QS.filter(function (q) { return q.cat === key; }).map(function (q) { return q.id; });
        startSession(ids, c ? c.name : '专项练习');
      };
    });
    $$('[data-type]', root).forEach(function (b) {
      b.onclick = function () {
        var t = b.getAttribute('data-type');
        var ids = QS.filter(function (q) { return q.type === t; }).map(function (q) { return q.id; });
        startSession(ids, typeName(t) + '练习');
      };
    });
    $$('[data-pick]', root).forEach(function (b) {
      b.onclick = function () {
        if (!session) return;
        var q = BYID[session.list[session.i]];
        var k = b.getAttribute('data-pick');
        if (q.type === 'M') {
          session.pick = session.pick || {};
          if (session.pick[k]) delete session.pick[k]; else session.pick[k] = 1;
          session.pickState = session.pick;
          render();
        } else answer(k);
      };
    });
    var sb = $('[data-submit]', root); if (sb) sb.onclick = submitMulti;
    $$('[data-nav]', root).forEach(function (b) {
      b.onclick = function () {
        if (!session) return;
        var d = parseInt(b.getAttribute('data-nav'), 10);
        if (d < 0) { if (session.i > 0) { session.i--; session.pick = {}; render(); } }
        else {
          if (session.i < session.list.length - 1) { session.i++; session.pick = {}; render(); }
          else go('summary');
        }
      };
    });
    $$('[data-fav]', root).forEach(function (b) {
      b.onclick = function () {
        if (!session) return;
        var q = BYID[session.list[session.i]];
        if (S.fav[q.id]) { delete S.fav[q.id]; toast('已取消收藏'); } else { S.fav[q.id] = 1; toast('已加入收藏'); }
        save(); render();
      };
    });
    $$('[data-jump]', root).forEach(function (b) {
      b.onclick = function () { session.i = parseInt(b.getAttribute('data-jump'), 10); session.pick = {}; go('quiz'); };
    });
    var eb = $('[data-end]', root); if (eb) eb.onclick = function () { go('summary'); };
    var hb = $('[data-home]', root); if (hb) hb.onclick = function () { go('home'); };
    var ab = $('[data-again]', root); if (ab) ab.onclick = function () {
      var ids = shuffle(session.list); session = { list: ids, i: 0, title: session.title, res: {}, t0: Date.now() }; go('quiz');
    };
    $$('[data-rewrong]', root).forEach(function (b) {
      b.onclick = function () { startSession([b.getAttribute('data-rewrong')], '错题回顾'); };
    });
    $$('[data-show]', root).forEach(function (b) {
      b.onclick = function () { startSession([b.getAttribute('data-show')], '题目回顾'); };
    });
    /* --- 模拟考试 --- */
    $$('[data-preset]', root).forEach(function (b) {
      b.onclick = function () {
        examCfg.preset = b.getAttribute('data-preset');
        var p = presetCur();
        examCfg.minutes = p.d; examCfg.count = p.n;
        render();
      };
    });
    $$('[data-ecount]', root).forEach(function (b) {
      b.onclick = function () {
        examCfg.count = Math.max(20, Math.min(200, examCfg.count + parseInt(b.getAttribute('data-ecount'), 10)));
        render();
      };
    });
    $$('[data-emin]', root).forEach(function (b) {
      b.onclick = function () {
        examCfg.minutes = Math.max(10, Math.min(180, examCfg.minutes + parseInt(b.getAttribute('data-emin'), 10)));
        render();
      };
    });
    var sc = $('[data-scope]', root); if (sc) sc.onchange = function () { examCfg.scope = sc.value; render(); };
    var es = $('[data-exam-start]', root); if (es) es.onclick = startExam;
    $$('[data-expick]', root).forEach(function (b) {
      b.onclick = function () {
        if (!session || session.mode !== 'exam') return;
        var q = BYID[session.list[session.i]];
        var k = b.getAttribute('data-expick');
        var cur = session.picks[q.id] || '';
        if (q.type === 'M') {
          var set = {};
          cur.split('').forEach(function (x) { if (x) set[x] = 1; });
          if (set[k]) delete set[k]; else set[k] = 1;
          session.picks[q.id] = Object.keys(set).sort().join('');
        } else {
          session.picks[q.id] = (cur === k) ? '' : k;
        }
        render();
      };
    });
    $$('[data-enav]', root).forEach(function (b) {
      b.onclick = function () {
        if (!session || session.mode !== 'exam') return;
        var d = parseInt(b.getAttribute('data-enav'), 10);
        if (d < 0) { if (session.i > 0) session.i--; }
        else if (session.i < session.list.length - 1) session.i++;
        else { submitExam(); return; }
        render();
      };
    });
    $$('[data-ejump]', root).forEach(function (b) {
      b.onclick = function () { if (session) { session.i = parseInt(b.getAttribute('data-ejump'), 10); go('exam'); } };
    });
    $$('[data-exam-submit]', root).forEach(function (b) { b.onclick = function () { submitExam(); }; });
    var ea = $('[data-exam-again]', root);
    if (ea) ea.onclick = function () {
      if (session && session.paperId) startPaper(session.paperId);
      else startExam();
    };
    /* --- 打卡日历 --- */
    $$('[data-cal]', root).forEach(function (b) {
      b.onclick = function () {
        var off = (params.off || 0) + parseInt(b.getAttribute('data-cal'), 10);
        if (off > 0) off = 0;
        go('checkin', { off: off });
      };
    });

    var cw = $('[data-clearwrong]', root); if (cw) cw.onclick = function () {
      if (confirm('确定清空错题本？此操作不可撤销。')) { S.wrong = {}; save(); render(); toast('错题本已清空'); }
    };
    var tg = $('[data-toggle-theme]', root); if (tg) tg.onclick = function () {
      S.theme = themeCur() === 'dark' ? 'light' : 'dark'; save(); render();
    };
    $$('[data-fs]', root).forEach(function (b) {
      b.onclick = function () {
        S.fs = Math.min(1.5, Math.max(0.85, Math.round((S.fs + parseInt(b.getAttribute('data-fs'), 10) * 0.1) * 100) / 100));
        save(); applyFs(); render();
      };
    });
    $$('[data-goal]', root).forEach(function (b) {
      b.onclick = function () {
        S.goal = Math.max(10, Math.min(300, S.goal + parseInt(b.getAttribute('data-goal'), 10)));
        save(); render();
      };
    });
    var ex = $('[data-export]', root); if (ex) ex.onclick = function () { download('jfz-progress-' + today() + '.json', JSON.stringify(S, null, 1)); };
    var exb2 = $('[data-export-bank]', root); if (exb2) exb2.onclick = function () {
      download('jfz-bank-with-explanations.json', JSON.stringify({ cats: CATS, questions: QS }, null, 1));
    };
    var im = $('[data-import]', root); if (im) im.onclick = function () {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
      inp.onchange = function () {
        var f = inp.files[0]; if (!f) return;
        var rd = new FileReader();
        rd.onload = function () {
          try {
            var o = JSON.parse(rd.result);
            if (!o || !o.rec) throw 0;
            if (confirm('导入将覆盖当前学习记录，确定继续？')) {
              S.rec = o.rec || {}; S.wrong = o.wrong || {}; S.fav = o.fav || {};
              S.daily = o.daily || {}; S.goal = o.goal || 30; save(); render(); toast('导入成功');
            }
          } catch (e) { toast('文件格式不正确'); }
        };
        rd.readAsText(f);
      };
      inp.click();
    };
    var rs = $('[data-reset]', root); if (rs) rs.onclick = function () {
      if (confirm('确定清空全部学习记录？错题本、收藏、统计都会被清除。')) {
        S.rec = {}; S.wrong = {}; S.fav = {}; S.daily = {}; save(); render(); toast('已清空');
      }
    };
  }
  function download(name, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ================= 考试倒计时 ================= */
  setInterval(function () {
    if (!session || session.mode !== 'exam') return;
    if (view !== 'exam' && view !== 'examCards') return;
    var left = session.deadline - Date.now();
    var el = document.getElementById('exam-timer');
    if (el) el.textContent = fmtClock(Math.max(0, left));
    if (!session.warned && left <= 5 * 60000 && left > 0) { session.warned = true; toast('还剩 5 分钟，注意时间'); }
    if (left <= 0) { submitExam(true); }
  }, 1000);

  /* ================= 启动 ================= */
  document.addEventListener('DOMContentLoaded', function () {
    $('#back').onclick = back;
    $$('#tabbar .tab').forEach(function (b) {
      b.onclick = function () {
        $$('#tabbar .tab').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        var t = b.getAttribute('data-tab');
        if (t === 'home') go('home');
        else if (t === 'practice') go('practice');
        else if (t === 'wrong') go('wrong');
        else go('me');
      };
    });
    if (window.matchMedia) {
      var mq = matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', applyTheme);
    }
    go('home');
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  });
})();
