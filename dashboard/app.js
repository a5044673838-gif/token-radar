// Token Radar's dashboard. Reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, a filterable table and a
// per-protocol detail view with the model's own inputs and the farm plan.
// No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('board');
  if (!DATA || !app) return;

  var state = { q: '', category: 'all', tab: 'pre', sort: 'implied', dir: -1, selected: null };
  var MODEL = DATA.model;

  var usdFull = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usdFull.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // The model, recomputed here from the row's own figures, so the page and
  // board.json show the same arithmetic. Same constants as lib/model.ts.
  function maturityOf(age) {
    if (age === null || age === undefined) return 0.9;
    if (age < 90) return 0.75;
    if (age < 365) return 0.95;
    if (age < 730) return 1.05;
    return 1.15;
  }
  function multipleOf(row) {
    var growth = Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var raw = MODEL.base_multiple + (growth / 100) * MODEL.growth_weight;
    var clamped = Math.min(MODEL.multiple_max, Math.max(MODEL.multiple_min, raw));
    return { multiple: clamped * maturityOf(row.age_days), growth: growth, maturity: maturityOf(row.age_days) };
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    var parts = {};
    hash.split('&').forEach(function (pair) {
      var kv = pair.split('=');
      if (kv[0]) parts[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
    });
    if (parts.tab === 'live') state.tab = 'live';
    if (parts.cat) state.category = parts.cat;
    if (parts.q !== undefined) state.q = parts.q;
    if (parts.detail) state.selected = parts.detail;
    if (parts.sort) state.sort = parts.sort;
  }
  function writeHash() {
    var bits = [];
    if (state.tab === 'live') bits.push('tab=live');
    if (state.category !== 'all') bits.push('cat=' + encodeURIComponent(state.category));
    if (state.q) bits.push('q=' + encodeURIComponent(state.q));
    if (state.selected) bits.push('detail=' + encodeURIComponent(state.selected));
    if (state.sort !== 'implied') bits.push('sort=' + state.sort);
    var next = bits.length ? '#' + bits.join('&') : window.location.pathname + window.location.search;
    window.history.replaceState(null, '', next);
  }

  function visibleRows() {
    var list = state.tab === 'live' ? DATA.live : DATA.rows;
    var q = state.q.trim().toLowerCase();
    return list.filter(function (r) {
      if (state.tab === 'pre' && state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category || '', (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortValue(r, key) {
    if (key === 'implied') return state.tab === 'live' ? (r.mcap_usd || 0) : r.implied_value_usd;
    if (key === 'tvl') return r.tvl_usd;
    if (key === 'change') return r.change_7d === null || r.change_7d === undefined ? -Infinity : r.change_7d;
    if (key === 'age') return r.age_days === null || r.age_days === undefined ? -1 : r.age_days;
    if (key === 'name') return (r.name || '').toLowerCase();
    if (key === 'category') return (r.category || 'Other').toLowerCase();
    if (key === 'chain') return ((r.chains || [])[0] || '').toLowerCase();
    if (key === 'rank') return r.rank || 0;
    return 0;
  }
  function sortedRows(list) {
    var key = state.sort;
    var dir = state.dir;
    return list.slice().sort(function (a, b) {
      var va = sortValue(a, key);
      var vb = sortValue(b, key);
      if (va < vb) return -dir;
      if (va > vb) return dir;
      return (a.rank || 0) - (b.rank || 0);
    });
  }

  function renderStats() {
    var total = DATA.rows.reduce(function (n, r) { return n + r.implied_value_usd; }, 0);
    var box = document.getElementById('stats');
    box.innerHTML = '';
    var items = [
      ['Ranked', String(DATA.rows.length), 'pre-token protocols'],
      ['Watchlist', String(DATA.meta.watchlist_size), 'all covered'],
      ['Top implied', fmtUsd(DATA.rows[0] ? DATA.rows[0].implied_value_usd : 0), DATA.rows[0] ? DATA.rows[0].name : ''],
      ['Board total', fmtUsd(total), 'implied value'],
      ['Already launched', String(DATA.live.length), 'shown apart'],
    ];
    items.forEach(function (it) {
      box.appendChild(el('div', null, el('dt', { text: it[0] }), el('dd', null, it[1], el('small', { text: ' ' + it[2] }))));
    });
  }

  function renderCategories() {
    var sel = document.getElementById('cat');
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    cats.forEach(function (c) {
      sel.appendChild(el('option', { value: c, text: c }));
    });
    sel.value = state.category;
  }

  function renderDetail() {
    var box = document.getElementById('detail');
    var row = null;
    if (state.selected) {
      row = DATA.rows.filter(function (r) { return r.slug === state.selected; })[0] || null;
    }
    if (!row) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '';
    var m = multipleOf(row);
    var head = el('div', null,
      el('button', { class: 'close', text: 'Close', onclick: function () { state.selected = null; writeHash(); render(); } }),
      el('h2', null, row.name, row.watchlist ? el('span', { class: 'badge', text: 'Watchlist' }) : null),
      el('p', { class: 'meta', text: (row.category || 'Uncategorised') + ' · ' + (row.chains || []).join(', ') + ' · snapshot ' + DATA.meta.as_of })
    );
    var figs = el('dl', { class: 'figures' });
    [
      ['Rank', '#' + row.rank + ' of ' + DATA.rows.length],
      ['Implied value', fmtUsd(row.implied_value_usd)],
      ['Multiple', row.multiple.toFixed(2) + '× TVL'],
      ['TVL', fmtUsd(row.tvl_usd)],
      ['7-day change', fmtPct(row.change_7d)],
      ['Age', fmtAge(row.age_days)],
    ].forEach(function (f) {
      figs.appendChild(el('div', null, el('dt', { text: f[0] }), el('dd', { text: f[1] })));
    });
    var steps = el('ol', null);
    row.farm_steps.forEach(function (s) { steps.appendChild(el('li', { text: s })); });
    box.appendChild(head);
    box.appendChild(figs);
    box.appendChild(el('h3', { text: 'How to farm it' }));
    box.appendChild(steps);
    box.appendChild(el('p', {
      class: 'model-line',
      text: 'Model: TVL ' + fmtUsd(row.tvl_usd) + ' × ' + m.multiple.toFixed(2) + ' = ' + fmtUsd(row.implied_value_usd) +
        ' — base ' + MODEL.base_multiple + ', 7-day change ' + fmtPct(row.change_7d) + ' (clamped ' + MODEL.growth_floor + '% to ' + MODEL.growth_cap + '%, weight ' + MODEL.growth_weight + '), maturity ×' + m.maturity.toFixed(2) + ' at ' + fmtAge(row.age_days) + '.'
    }));
  }

  function renderTable() {
    var list = sortedRows(visibleRows());
    var body = document.getElementById('rows');
    body.innerHTML = '';
    var count = document.getElementById('count');
    count.textContent = list.length + (state.tab === 'live' ? ' launched protocols (tokens already trade — shown apart, not ranked)' : ' pre-token protocols on the board');
    var lastTh = document.querySelector('#board thead th:last-child');
    lastTh.textContent = state.tab === 'live' ? 'Mkt cap' : 'Implied value';
    if (list.length === 0) {
      body.appendChild(el('tr', null, el('td', { colspan: 8, class: 'empty', text: 'No protocol matches this filter.' })));
      return;
    }
    list.forEach(function (r) {
      var tr = el('tr', { onclick: function () {
        if (state.tab === 'live') return;
        state.selected = state.selected === r.slug ? null : r.slug;
        writeHash(); render();
      } });
      if (state.selected === r.slug) tr.className = 'selected';
      var nameCell = el('td', null, el('span', { class: 'name', text: r.name }));
      if (r.watchlist) nameCell.appendChild(el('span', { class: 'badge', text: 'Watchlist' }));
      nameCell.appendChild(el('span', { class: 'sub', text: r.slug }));
      var chg = el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down'), text: fmtPct(r.change_7d) });
      var val = state.tab === 'live' ? fmtUsd(r.mcap_usd) : fmtUsd(r.implied_value_usd);
      var valCell = el('td', { class: 'num', text: val });
      if (state.tab === 'pre' && DATA.rows[0]) {
        var share = r.implied_value_usd / DATA.rows[0].implied_value_usd;
        var bar = el('span', { class: 'valbar' });
        var fill = el('span', { class: 'valbar-fill' });
        fill.style.width = Math.max(2, Math.round(share * 100)) + '%';
        bar.appendChild(fill);
        valCell.appendChild(el('br', null));
        valCell.appendChild(bar);
      }
      tr.appendChild(el('td', { class: 'rank num', text: state.tab === 'live' ? '—' : '#' + r.rank }));
      tr.appendChild(nameCell);
      tr.appendChild(el('td', { text: r.category || '—' }));
      tr.appendChild(el('td', { text: (r.chains || [])[0] || '—' }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(chg);
      tr.appendChild(el('td', { class: 'num', text: fmtAge(r.age_days) }));
      tr.appendChild(valCell);
      body.appendChild(tr);
    });
  }

  function renderModelNote() {
    var box = document.getElementById('model-note');
    var top = DATA.rows[0];
    box.innerHTML = '';
    box.appendChild(el('h2', { text: 'How the value is worked out' }));
    box.appendChild(el('p', { html: 'Implied value = TVL × multiple. The multiple starts at <code>' + MODEL.base_multiple + '</code>, moves with the 7-day change (clamped ' + MODEL.growth_floor + '% to ' + MODEL.growth_cap + '%, weight ' + MODEL.growth_weight + '), is clamped to ' + MODEL.multiple_min + '–' + MODEL.multiple_max + ', then multiplied by a maturity factor (0.75 under 90 days, 0.95 under a year, 1.05 under two years, 1.15 beyond). No name is special-cased: the same arithmetic scores every row.' }));
    if (top) {
      box.appendChild(el('p', { text: 'Top of the board: ' + top.name + ' — TVL ' + fmtUsd(top.tvl_usd) + ' × ' + top.multiple.toFixed(2) + ' = ' + fmtUsd(top.implied_value_usd) + '. It records no token, like every row on this board.' }));
    }
    box.appendChild(el('p', { text: 'The “Already launched” tab lists the ' + DATA.live.length + ' largest protocols whose token already trades, by TVL. They are shown apart and never ranked: a token that trades already has a market price, so there is nothing to imply.' }));
  }

  function renderTabs() {
    document.getElementById('tab-pre').setAttribute('aria-selected', state.tab === 'pre' ? 'true' : 'false');
    document.getElementById('tab-live').setAttribute('aria-selected', state.tab === 'live' ? 'true' : 'false');
  }

  function render() {
    renderTabs();
    renderDetail();
    renderTable();
  }

  function bind() {
    var q = document.getElementById('q');
    var cat = document.getElementById('cat');
    var sort = document.getElementById('sort');
    q.value = state.q;
    cat.value = state.category;
    sort.value = state.sort;
    q.addEventListener('input', function () { state.q = q.value; state.selected = null; writeHash(); renderTable(); renderDetail(); });
    cat.addEventListener('change', function () { state.category = cat.value; state.selected = null; writeHash(); render(); });
    sort.addEventListener('change', function () { state.sort = sort.value; state.dir = -1; writeHash(); renderTable(); });
    document.getElementById('tab-pre').addEventListener('click', function () { state.tab = 'pre'; state.selected = null; writeHash(); render(); });
    document.getElementById('tab-live').addEventListener('click', function () { state.tab = 'live'; state.selected = null; writeHash(); render(); });
    Array.prototype.forEach.call(document.querySelectorAll('#board thead th'), function (th) {
      th.addEventListener('click', function () {
        var key = th.getAttribute('data-sort');
        if (!key) return;
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'name' || key === 'category' || key === 'chain' ? 1 : -1; }
        sort.value = state.sort;
        writeHash();
        renderTable();
      });
    });
  }

  readHash();
  renderStats();
  renderCategories();
  renderModelNote();
  bind();
  render();
})();
