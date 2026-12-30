/* 문달의 현실밥상 · 메모 레시피 — 화면 동작 */
(function () {
  'use strict';

  var DATA = window.MEMO_DATA;
  if (!DATA || !Array.isArray(DATA.items)) return;

  var ITEMS = DATA.items;
  var BY_ID = new Map(ITEMS.map(function (it) { return [String(it.id), it]; }));

  var FAV_KEY = 'moondal_memo_favs_v1';
  var FS_KEY = 'moondal_memo_fontsize_v1';
  var FS_ORDER = ['md', 'lg', 'sm'];
  var FS_LABEL = { sm: '작게', md: '기본', lg: '크게' };
  var TAB_LABEL = { all: '전체', cook: '요리', ing: '식재료', leftover: '남은음식재활용', fav: '찜' };
  var TYPE_CLASS = { '요리': 't-cook', '식재료': 't-ing', '남은음식재활용': 't-left' };
  function typeClass(t) { return TYPE_CLASS[t] || 't-ing'; }

  var HEART_PATH = 'M12 20.8s-7.6-4.6-9.7-8.7C.6 8.5 2.4 4.6 6.2 4.2c2.2-.2 4.2.9 5.8 3 1.6-2.1 3.6-3.2 5.8-3 3.8.4 5.6 4.3 3.9 7.9-2.1 4.1-9.7 8.7-9.7 8.7z';
  var HEART_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="' + HEART_PATH + '"></path></svg>';
  var ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>';
  var ICON_ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 7v6"></path><circle cx="12" cy="17" r="1.2" fill="currentColor" stroke="none"></circle></svg>';

  /* ---------- DOM ---------- */
  function $(id) { return document.getElementById(id); }
  var listEl = $('listView'), detailEl = $('detailView');
  var gridEl = $('grid'), emptyEl = $('empty'), emptyTitle = $('emptyTitle'), emptyText = $('emptyText'), emptyReset = $('emptyReset');
  var resultCountEl = $('resultCount'), resetBtn = $('resetBtn');
  var searchEl = $('search'), searchClear = $('searchClear');
  var chipsEl = $('chips'), tabsEl = document.querySelector('.tabs');
  var fontBtn = $('fontBtn'), fontLabel = $('fontLabel'), detailFontBtn = $('detailFontBtn');
  var favCountEl = $('favCount');
  var cntAllEl = $('cntAll'), cntCookEl = $('cntCook'), cntIngEl = $('cntIng'), cntLeftoverEl = $('cntLeftover');
  var articleEl = $('article'), dTitleBar = $('dTitleBar'), dbar = $('dbar');
  var backBtn = $('backBtn'), backBottom = $('backBottom');
  var detailFavBtn = $('detailFavBtn');
  var copyBtn = $('copyBtn'), copyBtnBottom = $('copyBtnBottom');
  var toastEl = $('toast');
  var brandEl = document.querySelector('.brand');

  /* ---------- 상태 ---------- */
  var state = {
    tab: 'all',
    folder: null,
    query: '',
    favs: loadFavs(),
    fs: 'md'
  };
  var detailId = null;
  var lastListScroll = 0;
  var cameFromList = false;
  var booted = false;
  var searchTimer = null;
  var toastTimer = null;

  /* ---------- 유틸 ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escAttr(s) { return esc(s); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function debounce(fn, ms) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  /* ---------- 저장 ---------- */
  function loadFavs() {
    try {
      var arr = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      if (!Array.isArray(arr)) return new Set();
      return new Set(arr.map(Number).filter(function (n) { return Number.isFinite(n) && BY_ID.has(String(n)); }));
    } catch (e) { return new Set(); }
  }
  function saveFavs() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(state.favs))); } catch (e) {}
  }
  function loadFs() {
    try {
      var v = localStorage.getItem(FS_KEY);
      return FS_LABEL[v] ? v : 'md';
    } catch (e) { return 'md'; }
  }

  /* ---------- 검색 색인 ---------- */
  ITEMS.forEach(function (it) {
    it._title = String(it.title || '').toLowerCase();
    it._keys = (it.keywords || []).concat(it.ingredients || []).join(' ').toLowerCase();
    it._folder = String(it.folder || '').toLowerCase();
    it._sum = String(it.summary || '').toLowerCase();
    it._sub = String(it.subtype || '').toLowerCase();
    it._body = String(it.text || '').toLowerCase();
    it._hay = [it._title, it._folder, it._sub, it._keys, it._sum, it._body].join('\n');
  });

  function parseQuery(q) {
    return String(q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  }
  function scoreItem(it, tokens) {
    var score = 0;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (it._title.indexOf(t) >= 0) score += 40;
      if (it._keys.indexOf(t) >= 0) score += 14;
      if (it._folder.indexOf(t) >= 0) score += 8;
      if (it._sub.indexOf(t) >= 0) score += 6;
      if (it._sum.indexOf(t) >= 0) score += 5;
      if (it._body.indexOf(t) >= 0) score += 1;
    }
    if (tokens.length && tokens.every(function (t) { return it._title.indexOf(t) >= 0; })) score += 60;
    return score;
  }

  function hl(text, tokens) {
    text = String(text == null ? '' : text);
    if (!tokens || !tokens.length) return esc(text);
    var re = new RegExp('(' + tokens.slice().sort(function (a, b) { return b.length - a.length; }).map(escRe).join('|') + ')', 'gi');
    var out = '', last = 0, m;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      if (m.index > last) out += esc(text.slice(last, m.index));
      out += '<mark>' + esc(m[0]) + '</mark>';
      last = m.index + m[0].length;
    }
    out += esc(text.slice(last));
    return out;
  }

  /* ---------- 목록 거르기 ---------- */
  function cleanServings(s) {
    s = String(s || '').trim();
    if (!s || s === '(원문 미표기)') return '';
    return s;
  }
  function countTab(tab) {
    var c = DATA.meta.counts;
    if (tab === 'cook') return c.cook;
    if (tab === 'ing') return c.ingredient;
    if (tab === 'leftover') return c.leftover;
    return c.total;
  }
  function tabType(tab) {
    if (tab === 'cook') return '요리';
    if (tab === 'ing') return '식재료';
    if (tab === 'leftover') return '남은음식재활용';
    return null;
  }
  function foldersForTab(tab) {
    var t = tabType(tab);
    return (DATA.folders || []).filter(function (f) { return !t || f.type === t; });
  }

  function filterItems() {
    var tab = state.tab;
    var arr = ITEMS.filter(function (it) {
      if (tab === 'cook') return it.type === '요리';
      if (tab === 'ing') return it.type === '식재료';
      if (tab === 'leftover') return it.type === '남은음식재활용';
      if (tab === 'fav') return state.favs.has(it.id);
      return true;
    });
    if (tab !== 'fav' && state.folder) {
      arr = arr.filter(function (it) { return it.folder === state.folder; });
    }
    var tokens = parseQuery(state.query);
    if (tokens.length) {
      var scored = [];
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        var ok = true;
        for (var k = 0; k < tokens.length; k++) {
          if (it._hay.indexOf(tokens[k]) < 0) { ok = false; break; }
        }
        if (ok) scored.push([scoreItem(it, tokens), i, it]);
      }
      scored.sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; });
      arr = scored.map(function (x) { return x[2]; });
    }
    return arr;
  }

  function pickTags(it) {
    var src = (it.type === '요리' && it.ingredients && it.ingredients.length) ? it.ingredients : (it.keywords || []);
    var out = [];
    for (var i = 0; i < src.length && out.length < 3; i++) {
      var t = String(src[i] || '').trim();
      if (t.length < 2 || t.length > 12) continue;
      if (/^\d/.test(t) || /^[(\[]/.test(t)) continue;
      if (t === it.type || t === it.folder || t === it.subtype) continue;
      if (/(문달의 비법|먹어보고|신맛이 강하면)/.test(t)) continue;
      var dup = false;
      for (var j = 0; j < out.length; j++) {
        if (out[j].indexOf(t) >= 0 || t.indexOf(out[j]) >= 0) { dup = true; break; }
      }
      if (dup) continue;
      out.push(t);
    }
    return out;
  }

  function cardHTML(it, tokens) {
    var fav = state.favs.has(it.id);
    var tags = pickTags(it);
    var meta = cleanServings(it.servings) || String(it.subtype || '').trim();
    var html = '<article class="card" data-id="' + it.id + '" data-type="' + escAttr(it.type) + '" data-folder="' + escAttr(it.folder) + '">';
    html += '<div class="chead">';
    html += '<span class="type ' + typeClass(it.type) + '">' + esc(it.type) + '</span>';
    if (it.img) html += '<span class="type t-img">사진</span>';
    html += '<button class="heart' + (fav ? ' is-on' : '') + '" type="button" data-fav="' + it.id + '" data-name="' + escAttr(it.title) + '" aria-label="' + (fav ? '찜 해제' : '찜하기') + ': ' + escAttr(it.title) + '" aria-pressed="' + (fav ? 'true' : 'false') + '">' + HEART_SVG + '</button>';
    html += '</div>';
    html += '<h3 class="ctitle"><a class="clink" href="#item-' + it.id + '">' + hl(it.title, tokens) + '</a></h3>';
    html += '<p class="csum">' + hl(it.summary || '', tokens) + '</p>';
    html += '<div class="ctags">';
    for (var i = 0; i < tags.length; i++) html += '<span class="tag">' + hl(tags[i], tokens) + '</span>';
    html += '</div>';
    html += '<div class="cfoot"><span class="cfolder">' + hl(it.folder, tokens) + '</span>';
    if (meta) html += '<span class="cmeta">' + esc(meta) + '</span>';
    html += '</div>';
    html += '</article>';
    return html;
  }

  /* ---------- 본문 렌더링 (원문 텍스트는 손대지 않고 표시만 정리) ---------- */
  function isBar(s) { return /^━{6,}$/.test(s); }
  function isSep(s) { return /^-?\s*-{5,}$/.test(s) || /^={5,}$/.test(s); }
  function isRowLike(raw) {
    var s = raw.trim();
    if (!s || isBar(s)) return false;
    if (isSep(s)) return true;
    if (raw.indexOf('\t') >= 0) return true;
    if (/[─┼├┤┬┴]/.test(s)) return true;
    if (/^[-·•]\s/.test(s)) return false;
    if (/^\d{1,3}\.\s/.test(s)) return false;
    var c0 = s.charAt(0);
    if (c0 === '[' || c0 === '→' || c0 === '※' || c0 === '◆') return false;
    if (s.indexOf('|') >= 0) return true;
    return /\S {2,}\S/.test(s);
  }
  /* 전각(한글·한자·전각기호) 글자는 고정폭 글꼴에서도 폭이 딱 2칸이 아닐 수 있어서
     (예: 한글 0.92em) 줄을 2칸 폭으로 묶어 원문 표의 칼럼이 어긋나지 않게 한다. */
  var WIDE_RE = /[\u1100-\u115F\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uA960-\uA97F\uAC00-\uD7A3\uD7B0-\uD7FF\uF900-\uFAFF\uFE10-\uFE19\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]|[\uD840-\uD87F][\uDC00-\uDFFF]/g;
  function preLineHTML(line) {
    var l = line.replace(/\s+$/, '');
    if (isSep(l.trim())) return '<span class="td">' + esc(l) + '</span>';
    if (l.indexOf('\t') >= 0) return esc(l);
    var out = '', last = 0, m;
    WIDE_RE.lastIndex = 0;
    while ((m = WIDE_RE.exec(l)) !== null) {
      if (m.index > last) out += esc(l.slice(last, m.index));
      var run = m[0];
      var count = 1, k = m.index + m[0].length;
      while (k < l.length) {
        WIDE_RE.lastIndex = k;
        var m2 = WIDE_RE.exec(l);
        if (!m2 || m2.index !== k) break;
        run += m2[0]; count++; k += m2[0].length;
      }
      out += '<span class="fw" style="width:' + (count * 2) + 'ch">' + esc(run) + '</span>';
      last = k;
      WIDE_RE.lastIndex = k;
    }
    if (last < l.length) out += esc(l.slice(last));
    return out;
  }
  function preBlock(seg) {
    return '<div class="tblwrap"><div class="tblhead"><span class="tblhint">↔ 좌우로 밀어 보기</span></div><pre class="tbl" tabindex="0">' + seg.map(preLineHTML).join('\n') + '</pre></div>';
  }
  function bulletInner(body) {
    var m = /^([^:：]{1,12})[:：]\s+(.+)$/.exec(body);
    if (m && !/\d$/.test(m[1])) {
      return '<span class="lbl">' + esc(m[1]) + ':</span> ' + esc(m[2]);
    }
    return esc(body);
  }

  function renderBody(text, item) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var n = lines.length, i = 0, firstSection = true;
    var out = [], para = [];
    var BULLET_RE = /^(\s*)([-·•])\s+(.*)$/;
    var STEP_RE = /^(\d{1,3})\.\s+(.+)$/;
    var KV_RE = /^([가-힣A-Za-z·()\s]{1,10}):\s+(.+)$/;

    function flushPara() {
      if (!para.length) return;
      out.push('<p class="para">' + para.map(esc).join('<br>') + '</p>');
      para = [];
    }

    while (i < n) {
      var raw = lines[i];
      var s = raw.trim();

      if (!s) { flushPara(); i++; continue; }

      /* 1) ━━━ / 제목 / ━━━ 섹션 머리글 */
      if (isBar(s)) {
        if (i + 2 < n && lines[i + 1].trim() && !isBar(lines[i + 1].trim()) && isBar(lines[i + 2].trim())) {
          var head = lines[i + 1].trim();
          if (firstSection && head === item.title) { firstSection = false; i += 3; continue; }
          firstSection = false;
          flushPara();
          out.push('<h2 class="sec">' + esc(head) + '</h2>');
          i += 3; continue;
        }
        i++; continue;
      }

      /* 2) 표/비교표 블록 → 고정폭 <pre> */
      if (isRowLike(raw)) {
        var start = i, j = i;
        while (j < n) {
          if (isRowLike(lines[j])) { j++; continue; }
          if (!lines[j].trim() && j + 1 < n && isRowLike(lines[j + 1])) { j++; continue; }
          break;
        }
        var e = j;
        while (e > start && !lines[e - 1].trim()) e--;
        var seg = lines.slice(start, e);
        var nonblank = seg.filter(function (x) { return x.trim(); });
        var nSep = nonblank.filter(function (x) { return isSep(x.trim()); }).length;
        var nRow = nonblank.filter(function (x) { return isRowLike(x) && !isSep(x.trim()); }).length;
        var nTab = seg.filter(function (x) { return x.indexOf('\t') >= 0; }).length;
        var isTable = (nSep > 0 && nonblank.length >= 2) || nRow >= 2 || (nTab > 0 && nonblank.length >= 1);
        if (isTable) {
          flushPara();
          out.push(preBlock(seg));
          i = e; continue;
        }
        if (nSep > 0 && nonblank.length === 1 && isSep(nonblank[0].trim())) {
          flushPara();
          out.push('<hr class="rule">');
          i = e; continue;
        }
      }

      /* 3) 홀로 있는 구분선 */
      if (isSep(s)) { flushPara(); out.push('<hr class="rule">'); i++; continue; }

      /* 4) [소제목] */
      if (s.charAt(0) === '[' && raw.indexOf('\t') < 0) {
        var bm = /^\[([^\]]{1,80})\](.*)$/.exec(s);
        if (bm) {
          var tail = bm[2].trim();
          if (!tail || tail.length <= 24) {
            flushPara();
            out.push('<h3 class="sub"><span class="sub-t">' + esc(bm[1]) + '</span>' + (tail ? '<span class="sub-n">' + esc(tail) + '</span>' : '') + '</h3>');
            i++; continue;
          }
        }
      }

      /* 5) 글머리 목록 */
      if (BULLET_RE.test(raw)) {
        flushPara();
        var lis = '';
        while (i < n) {
          var mm = BULLET_RE.exec(lines[i]);
          if (!mm) break;
          var lvl = (mm[1] || '').replace(/\t/g, '    ').length >= 2 ? 1 : 0;
          var body = mm[3].trim();
          if (body) lis += '<li class="' + (lvl ? 'lvl1' : 'lvl0') + '">' + bulletInner(body) + '</li>';
          i++;
        }
        if (lis) out.push('<ul class="blist">' + lis + '</ul>');
        continue;
      }

      /* 6) 번호 단계 */
      if (STEP_RE.test(s)) {
        flushPara();
        var slis = '';
        while (i < n) {
          var sm = STEP_RE.exec(lines[i].trim());
          if (!sm) break;
          slis += '<li><span class="n">' + esc(sm[1]) + '.</span><span class="t">' + esc(sm[2]) + '</span></li>';
          i++;
        }
        out.push('<ol class="steps">' + slis + '</ol>');
        continue;
      }

      /* 7) (1) 소단계 */
      if (/^\(\d+\)\s+/.test(s)) { flushPara(); out.push('<p class="pnum">' + esc(s) + '</p>'); i++; continue; }

      /* 8) 강조 메모 */
      if (s.charAt(0) === '→' || s.charAt(0) === '※') { flushPara(); out.push('<p class="note">' + esc(s) + '</p>'); i++; continue; }

      /* 9) TIP 표식 */
      if (/^(tip|Tip|TIP)$/.test(s)) { flushPara(); out.push('<div class="tiplbl"><span>TIP</span></div>'); i++; continue; }

      /* 10) '항목: 내용' 한 줄 */
      if (KV_RE.test(s)) {
        var km = KV_RE.exec(s);
        flushPara();
        out.push('<div class="kv"><span class="k">' + esc(km[1]) + '</span><span class="v">' + esc(km[2]) + '</span></div>');
        i++; continue;
      }

      /* 11) 일반 문단 */
      para.push(s);
      i++;
    }
    flushPara();
    return out.join('\n');
  }

  /* ---------- 표 가로 스크롤 안내 ---------- */
  function updateTableHints() {
    if (detailEl.hidden) return;
    var wraps = articleEl.querySelectorAll('.tblwrap');
    for (var i = 0; i < wraps.length; i++) {
      var w = wraps[i];
      var pre = w.querySelector('pre.tbl');
      if (!pre) continue;
      var over = pre.scrollWidth - pre.clientWidth;
      w.classList.toggle('is-scroll', over > 2);
      w.classList.toggle('is-end', over > 2 && pre.scrollLeft >= over - 2);
    }
  }
  articleEl.addEventListener('scroll', function (e) {
    var pre = e.target;
    if (!pre || !pre.classList || !pre.classList.contains('tbl')) return;
    var w = pre.closest('.tblwrap');
    if (!w) return;
    var over = pre.scrollWidth - pre.clientWidth;
    w.classList.toggle('is-end', over > 2 && pre.scrollLeft >= over - 2);
  }, true);
  window.addEventListener('resize', debounce(updateTableHints, 120));

  /* ---------- 목록 그리기 ---------- */
  function renderTabs() {
    var tabs = tabsEl.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-tab') === state.tab;
      tabs[i].classList.toggle('is-on', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    favCountEl.textContent = String(state.favs.size);
  }

  function renderChips() {
    if (state.tab === 'fav') { chipsEl.innerHTML = ''; chipsEl.hidden = true; return; }
    chipsEl.hidden = false;
    var list = foldersForTab(state.tab);
    var html = '<button class="chip' + (state.folder === null ? ' is-on' : '') + '" type="button" data-folder="" aria-pressed="' + (state.folder === null ? 'true' : 'false') + '">전체 <span class="n">' + countTab(state.tab) + '</span></button>';
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      var on = state.folder === f.name;
      html += '<button class="chip' + (on ? ' is-on' : '') + '" type="button" data-folder="' + escAttr(f.name) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(f.name) + ' <span class="n">' + f.count + '</span></button>';
    }
    chipsEl.innerHTML = html;
  }

  function renderList(opts) {
    opts = opts || {};
    var arr = filterItems();
    var tokens = parseQuery(state.query);
    gridEl.innerHTML = arr.map(function (it) { return cardHTML(it, tokens); }).join('');
    gridEl.hidden = arr.length === 0;
    emptyEl.hidden = arr.length > 0;

    var parts = [TAB_LABEL[state.tab] || '전체'];
    if (state.tab !== 'fav' && state.folder) parts.push(state.folder);
    var q = state.query.trim();
    if (q) parts.push('‘' + q + '’ 검색');
    resultCountEl.innerHTML = esc(parts.join(' · ')) + ' <b>' + arr.length + '</b>개';
    resetBtn.hidden = !(state.tab !== 'all' || state.folder || q);

    if (!arr.length) {
      if (q) {
        emptyTitle.textContent = '‘' + q + '’에 맞는 레시피가 없어요';
        emptyText.textContent = (state.folder && state.tab !== 'fav')
          ? '이 폴더에서 찾지 못했어요. 다른 폴더나 전체에서 다시 찾아보세요.'
          : '다른 검색어를 입력하거나 필터를 풀어 보세요.';
      } else if (state.tab === 'fav') {
        emptyTitle.textContent = '아직 찜한 레시피가 없어요';
        emptyText.textContent = '레시피 카드나 상세 화면의 ♥를 누르면 여기에 모여요.';
      } else {
        emptyTitle.textContent = '레시피가 없어요';
        emptyText.textContent = '다른 폴더를 골라 보세요.';
      }
    }
    if (opts.scrollTop) window.scrollTo(0, 0);
  }

  function setTab(tab) {
    if (tab !== 'all' && tab !== 'cook' && tab !== 'ing' && tab !== 'leftover' && tab !== 'fav') return;
    state.tab = tab;
    if (tab === 'fav' || state.folder) {
      var ok = tab !== 'fav' && foldersForTab(tab).some(function (f) { return f.name === state.folder; });
      if (!ok) state.folder = null;
    }
    renderTabs();
    renderChips();
    renderList();
    if (window.scrollY > 0) window.scrollTo(0, 0);
  }

  function resetFilters() {
    state.tab = 'all';
    state.folder = null;
    state.query = '';
    searchEl.value = '';
    searchClear.hidden = true;
    renderTabs();
    renderChips();
    renderList();
    window.scrollTo(0, 0);
  }

  /* ---------- 찜 ---------- */
  function syncFavUI(id) {
    var on = state.favs.has(id);
    var btns = document.querySelectorAll('[data-fav="' + id + '"]');
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      var title = btn.getAttribute('data-name') || '';
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('aria-label', (on ? '찜 해제' : '찜하기') + (title ? ': ' + title : ''));
    }
    favCountEl.textContent = String(state.favs.size);
  }

  function toggleFav(id, ev) {
    if (ev) { ev.preventDefault(); ev.stopPropagation(); }
    if (!BY_ID.has(String(id))) return;
    if (state.favs.has(id)) state.favs.delete(id); else state.favs.add(id);
    saveFavs();
    syncFavUI(id);
    /* 목록의 찜 탭에서 해제하면 카드가 빠지도록 다시 그린다 */
    if (state.tab === 'fav' && !listEl.hidden) renderList();
  }

  /* ---------- 글자 크기 ---------- */
  function applyFont(fs, persist) {
    if (!FS_LABEL[fs]) fs = 'md';
    state.fs = fs;
    document.documentElement.setAttribute('data-fs', fs);
    var btns = document.querySelectorAll('.font-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-label', '글자 크기: ' + FS_LABEL[fs] + ' (누르면 바뀜)');
      btns[i].title = '글자 크기: ' + FS_LABEL[fs];
      var lab = btns[i].querySelector('.flab');
      if (lab) lab.textContent = FS_LABEL[fs];
    }
    if (persist) { try { localStorage.setItem(FS_KEY, fs); } catch (e) {} }
    if (!detailEl.hidden) updateTableHints();
  }
  function cycleFont() {
    var idx = FS_ORDER.indexOf(state.fs);
    applyFont(FS_ORDER[(idx + 1) % FS_ORDER.length], true);
  }

  /* ---------- 토스트 · 복사 ---------- */
  function toast(msg, isErr) {
    toastEl.innerHTML = (isErr ? ICON_ALERT : ICON_CHECK) + '<span>' + esc(msg) + '</span>';
    toastEl.classList.toggle('err', !!isErr);
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2100);
  }

  function copyRaw(text) {
    var p;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        p = navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
      }
    } catch (e) { p = null; }
    if (p) {
      return p.then(function (ok) { return ok ? true : copyFallback(text); });
    }
    return Promise.resolve(copyFallback(text));
  }

  function copyFallback(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.style.cssText = 'position:fixed;top:0;left:-9999px;width:1px;height:1px;opacity:0;';
    document.body.appendChild(ta);
    var prev = document.activeElement;
    var ok = false;
    try {
      ta.focus();
      ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e2) {}
      ok = document.execCommand('copy');
    } catch (e) { ok = false; }
    if (ta.parentNode) ta.parentNode.removeChild(ta);
    if (prev && prev.focus) { try { prev.focus(); } catch (e3) {} }
    return ok;
  }

  function onCopy() {
    if (detailId == null) return;
    var it = BY_ID.get(String(detailId));
    if (!it) return;
    copyRaw(it.text).then(function (ok) {
      if (ok) toast('복사됐어요!', false);
      else toast('복사가 안 됐어요. 길게 눌러 전체 선택해 주세요.', true);
    });
  }

  /* ---------- 상세 ---------- */
  function openDetail(id) {
    var it = BY_ID.get(String(id));
    if (!it) { showList({ top: true }); return; }
    if (detailId === it.id && !detailEl.hidden) return;
    if (!listEl.hidden) {
      lastListScroll = window.scrollY || 0;
      cameFromList = booted;
    }
    detailId = it.id;
    document.body.setAttribute('data-view', 'detail');
    listEl.hidden = true;
    detailEl.hidden = false;

    var chips = [];
    chips.push('<span class="type ' + typeClass(it.type) + '">' + esc(it.type) + '</span>');
    chips.push('<span class="mchip"><b>폴더</b>' + esc(it.folder) + '</span>');
    var serv = cleanServings(it.servings);
    if (serv) chips.push('<span class="mchip"><b>분량</b>' + esc(serv) + '</span>');
    if (it.cook_time) chips.push('<span class="mchip"><b>시간</b>' + esc(it.cook_time) + '</span>');
    if (it.subtype) chips.push('<span class="mchip"><b>구분</b>' + esc(it.subtype) + '</span>');

    var fig = it.img
      ? '<figure class="a-figure"><img src="' + escAttr(it.img) + '" alt="' + escAttr(it.title) + ' 관련 사진" decoding="async"><figcaption>첨부 사진</figcaption></figure>'
      : '';

    articleEl.setAttribute('data-id', String(it.id));
    articleEl.innerHTML =
      '<div class="a-meta">' + chips.join('') + '</div>' +
      '<h1 class="a-title">' + esc(it.title) + '</h1>' +
      fig +
      '<div class="a-body">' + renderBody(it.text, it) + '</div>' +
      '<div class="aend"><span>분류: ' + esc(it.folder) + '</span><span class="afile">' + esc(it.filename) + '</span></div>';

    dTitleBar.textContent = it.title;
    detailFavBtn.setAttribute('data-fav', String(it.id));
    detailFavBtn.setAttribute('data-name', it.title);
    var on = state.favs.has(it.id);
    detailFavBtn.classList.toggle('is-on', on);
    detailFavBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    detailFavBtn.setAttribute('aria-label', (on ? '찜 해제' : '찜하기') + ': ' + it.title);

    document.title = it.title + ' · 메모 레시피';
    window.scrollTo(0, 0);
    updateTableHints();
  }

  function showList(opts) {
    opts = opts || {};
    var wasDetail = !detailEl.hidden;
    detailEl.hidden = true;
    listEl.hidden = false;
    detailId = null;
    document.body.setAttribute('data-view', 'list');
    document.title = '메모 레시피 · 문달의 현실밥상';
    if (wasDetail) {
      cameFromList = false;
      if (!opts.top) window.scrollTo(0, lastListScroll);
    }
  }

  function route() {
    var m = /^#item-(\d+)$/.exec(location.hash || '');
    if (m && BY_ID.has(m[1])) openDetail(Number(m[1]));
    else if (!detailEl.hidden || !booted) showList();
  }

  function goBack() {
    if (cameFromList && history.length > 1) {
      history.back();
    } else {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
      showList({ top: true });
    }
  }

  // 안드로이드 시스템 뒤로가기 · 브라우저 뒤로 버튼: 해시 히스토리를 되돌리면
  // popstate/hashchange가 route()를 불러 목록으로 복귀한다(검색·필터·스크롤 유지).
  window.addEventListener('popstate', route);

  /* ---------- 이벤트 ---------- */
  searchEl.addEventListener('input', function () {
    searchClear.hidden = !searchEl.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.query = searchEl.value;
      renderList();
    }, 110);
  });
  searchEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(searchTimer);
      state.query = searchEl.value;
      renderList();
      searchEl.blur();
    } else if (e.key === 'Escape' && searchEl.value) {
      e.preventDefault();
      clearTimeout(searchTimer);
      searchEl.value = '';
      state.query = '';
      searchClear.hidden = true;
      renderList();
    }
  });
  searchClear.addEventListener('click', function () {
    clearTimeout(searchTimer);
    searchEl.value = '';
    state.query = '';
    searchClear.hidden = true;
    renderList();
    searchEl.focus();
  });

  tabsEl.addEventListener('click', function (e) {
    var t = e.target.closest('.tab');
    if (t) setTab(t.getAttribute('data-tab'));
  });

  chipsEl.addEventListener('click', function (e) {
    var c = e.target.closest('.chip');
    if (!c) return;
    var f = c.getAttribute('data-folder');
    state.folder = f ? f : null;
    renderChips();
    renderList();
  });

  gridEl.addEventListener('click', function (e) {
    var hb = e.target.closest('.heart');
    if (hb) toggleFav(Number(hb.getAttribute('data-fav')), e);
  });

  detailFavBtn.addEventListener('click', function (e) {
    var id = detailFavBtn.getAttribute('data-fav');
    if (id) toggleFav(Number(id), e);
  });

  fontBtn.addEventListener('click', cycleFont);
  detailFontBtn.addEventListener('click', cycleFont);

  copyBtn.addEventListener('click', onCopy);
  copyBtnBottom.addEventListener('click', onCopy);

  backBtn.addEventListener('click', goBack);
  backBottom.addEventListener('click', goBack);

  resetBtn.addEventListener('click', resetFilters);
  emptyReset.addEventListener('click', resetFilters);

  brandEl.addEventListener('click', function (e) {
    e.preventDefault();
    if (!listEl.hidden) resetFilters();
    else goBack();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !detailEl.hidden) { goBack(); return; }
    if (e.key === '/' && detailEl.hidden && document.activeElement !== searchEl) {
      e.preventDefault();
      searchEl.focus();
    }
  });

  window.addEventListener('hashchange', route);

  /* ---------- 시작 ---------- */
  function init() {
    var c = DATA.meta.counts;
    cntAllEl.textContent = String(c.total);
    cntCookEl.textContent = String(c.cook);
    cntIngEl.textContent = String(c.ingredient);
    if (cntLeftoverEl) cntLeftoverEl.textContent = String(c.leftover || 0);

    state.favs = loadFavs();
    applyFont(loadFs(), false);
    renderTabs();
    renderChips();
    renderList();
    route();
    booted = true;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
