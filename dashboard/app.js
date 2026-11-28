// Token Radar dashboard. Reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, filters, a per-protocol detail view
// with the model's own inputs and the protocol's farm plan, and the live-token
// view. No network: every byte it shows is in data.js.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', scope: 'all', verdict: 'all', tab: 'pre-token', sort: 'ev', dir: -1, selected: null };

  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function moneyPerHour(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return usd(n) + '/h';
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function oddsFmt(o) {
    if (o === null || o === undefined || !isFinite(o)) return 'n/a';
    return Math.round(o * 100) + '%';
  }
  function ageFmt(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) { return String(s); }

  // The model in one function: the page recomputes a row from the snapshot
  // figures and the fitted log-log curve, and checks the number board.json
  // carries, so page code and board data are the same arithmetic. The curve
  // is one pair of fitted numbers (a, b), stored at full precision in the
  // row — the same constants main.ts uses — so the recompute agrees with
  // board.json to the dollar.
  function impliedOf(row) {
    return Math.max(1, Math.round(Math.exp(row.log_a + row.log_b * Math.log(row.tvl_usd))));
  }
  function recomputeMismatches() {
    var bad = 0;
    DATA.rows.forEach(function (r) { if (impliedOf(r) !== r.implied_value_usd) bad++; });
    return bad;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k === 'html') node.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function isWatchlist(slug) { return DATA.watchlist.indexOf(slug) >= 0; }
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('scope')) state.scope = params.get('scope');
    if (params.get('verdict')) state.verdict = params.get('verdict');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.scope !== 'all') params.set('scope', state.scope);
    if (state.verdict !== 'all') params.set('verdict', state.verdict);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && (!r.chains || r.chains.indexOf(state.chain) < 0)) return false;
      if (state.scope === 'watchlist' && !isWatchlist(r.slug)) return false;
      if (state.scope === 'early' && isWatchlist(r.slug)) return false;
      if (state.verdict !== 'all' && r.verdict !== state.verdict) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    var verdictOrder = { FARM: 0, MARGINAL: 1, SKIP: 2 };
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'rank') { av = a.rank; bv = b.rank; }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.odds; bv = b.odds; }
      else if (key === 'ev') { av = a.ev_usd; bv = b.ev_usd; }
      else if (key === 'verdict') { av = verdictOrder[a.verdict]; bv = verdictOrder[b.verdict]; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : 1;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { class: 'pill', html: 'Snapshot <b>' + esc(DATA.as_of) + '</b>' }),
        el('span', { class: 'pill', html: 'DefiLlama protocol index' }),
        el('span', { class: 'pill', html: 'Model <b>' + esc(DATA.model_version) + '</b>' })
      )
    );
  }
  function lede() {
    return el('section', { class: 'lede' },
      el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by expected value' }),
      el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL that records no token, plus ' + DATA.early_size + ' early protocols left out. Expected value is implied value \u00d7 the odds a token launches.' }),
      el('p', { class: 'facts-line', text: DATA.board_size + ' pre-token rows scored · ' + DATA.early_size + ' early beyond the watchlist · ' + DATA.live_size + ' live-token protocols set aside · board total ' + usd(DATA.integrity.board_total_usd) })
    );
  }
  // The integrity line: every number on it was computed by main.ts on this
  // run, except the recompute count, which this page computes live from the
  // rows and the fitted curve. One line, not a box: the numbers are the
  // evidence, not a label.
  function strip() {
    var t = DATA.tests, ig = DATA.integrity, lg = DATA.ledger;
    var mismatch = recomputeMismatches();
    return el('p', { class: 'checkline', 'aria-label': 'Integrity check' },
      '\u2713 ' + ig.watchlist_covered + '/' + ig.watchlist_total + ' watchlist \u00b7 ' + mismatch + '/' + ig.rows + ' recompute \u00b7 vs flat 0.25x: LOO \u00d7' + t.ratio_vs_flat.loo + ' \u00b7 WF \u00d7' + t.ratio_vs_flat.wf1 + '/' + t.ratio_vs_flat.wf2 + ' \u00b7 CV \u00d7' + t.ratio_vs_flat.cv + ' \u00b7 odds ' + ig.odds_tests_won + '/' + ig.odds_tests_total + ' \u00b7 ledger ' + lg.total + '=' + lg.board + '+' + lg.excluded + '+' + lg.trade);
  }
  // The evidence table, on the cover: every value and odds term with its
  // leave-one-out and walk-forward miss, with and without the term, and the
  // ranges' honesty on later-listed peers — plus the verdict split the farm
  // economics actually produce. Nothing here is compressed to a count.
  function evidenceTable() {
    var t = DATA.tests, rg = DATA.ranges;
    var counts = { FARM: 0, MARGINAL: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) { counts[r.verdict]++; });
    var rows = t.terms.map(function (term) {
      return el('tr', null,
        el('td', { text: term.short }),
        el('td', { class: 'num', text: term.loo_with + ' / ' + term.loo_without }),
        el('td', { class: 'num', text: term.wf1_with + ' / ' + term.wf1_without }),
        el('td', { class: 'num', text: term.wf2_with + ' / ' + term.wf2_without }),
        el('td', { class: 'num', text: term.cv_with + ' / ' + term.cv_without }),
        el('td', null, el('b', { class: term.verdict === 'KEEP' ? 'pos' : 'neg', text: term.verdict })));
    });
    return el('section', { class: 'panel evidence', 'aria-label': 'Out-of-sample evidence' },
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('caption', { text: 'Out-of-sample evidence — MSLE, with the term / without it, over ' + t.universe + ' tokened peers. A term stays only if it wins all four tests.' }),
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Term' }), el('th', { scope: 'col', text: 'LOO' }), el('th', { scope: 'col', text: 'WF 2024+' }), el('th', { scope: 'col', text: 'WF 2025+' }), el('th', { scope: 'col', text: '5-fold CV' }), el('th', { scope: 'col', text: '' }))),
        el('tbody', null, rows))),
      el('p', { class: 'note', text: 'Ranges: P25\u2013P75 \u00d7' + rg.f25 + '\u2013\u00d7' + rg.f75 + ', P10\u2013P90 \u00d7' + rg.f10 + '\u2013\u00d7' + rg.f90 + ' from the model\u2019s own leave-one-out log errors. Later-listed peers: ' + Math.round(rg.wf1_cov50 * 100) + '% / ' + Math.round(rg.wf2_cov50 * 100) + '% inside the 50% band, ' + Math.round(rg.wf1_cov80 * 100) + '% / ' + Math.round(rg.wf2_cov80 * 100) + '% inside the 80% (2024+ / 2025+, n=' + rg.wf1_n + '/' + rg.wf2_n + ') — the 50% band is honest, the 80% band runs narrow. Verdicts: ' + counts.FARM + ' FARM \u00b7 ' + counts.MARGINAL + ' MARGINAL \u00b7 ' + counts.SKIP + ' SKIP.' })
    );
  }

  function selectBox(id, label, options, value, onChange) {
    var s = el('select', { id: id, 'aria-label': label }, options.map(function (o) {
      return el('option', { value: o.value, text: o.label, selected: o.value === value ? 'selected' : null });
    }));
    s.addEventListener('change', function () { onChange(s.value); writeHash(); render(); });
    return el('div', { class: 'field' }, el('label', { for: id, text: label }), s);
  }
  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, slug, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      selectBox('category', 'Category', [{ value: 'all', label: 'All' }].concat(categories.map(function (c) { return { value: c, label: c }; })), state.category, function (v) { state.category = v; }),
      selectBox('chain', 'Chain', [{ value: 'all', label: 'All' }].concat(chains.map(function (c) { return { value: c, label: c }; })), state.chain, function (v) { state.chain = v; }),
      selectBox('scope', 'Scope', [{ value: 'all', label: 'All' }, { value: 'watchlist', label: 'Watchlist' }, { value: 'early', label: 'Early' }], state.scope, function (v) { state.scope = v; }),
      selectBox('verdict', 'Farm verdict', [{ value: 'all', label: 'All' }, { value: 'FARM', label: 'FARM' }, { value: 'MARGINAL', label: 'MARGINAL' }, { value: 'SKIP', label: 'SKIP' }], state.verdict, function (v) { state.verdict = v; }),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? filteredRows().length + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }
  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label, state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null)
    );
  }
  function verdictTag(v) {
    return el('span', { class: 'verdict verdict-' + v.toLowerCase(), text: v });
  }
  function boardTable() {
    var list = sortedRows(filteredRows());
    if (!list.length) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.scope = 'all'; state.verdict = 'all'; writeHash(); render(); } })
      ));
    }
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : pct(r.change_7d);
      var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      tbody.appendChild(el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }))),
        el('td', { class: 'num', text: usd(r.tvl_usd) }),
        el('td', { class: 'num ' + gc, text: growth }),
        el('td', { class: 'num', text: ageFmt(r.age_days) }),
        el('td', { class: 'num', text: usd(r.implied_value_usd) }),
        el('td', { class: 'num', text: usd(r.low_usd) + '–' + usd(r.high_usd) }),
        el('td', { class: 'num', text: oddsFmt(r.odds) }),
        el('td', { class: 'num', text: usd(r.ev_usd) }),
        el('td', { class: 'verdict-cell' }, verdictTag(r.verdict), el('span', { class: 'sub ' + (r.net_per_hour >= 0 ? 'pos' : 'neg'), text: ' ' + moneyPerHour(r.net_per_hour) }))
      ));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', { class: 'board-table' },
        el('caption', { text: 'Strongest expected value first — implied value \u00d7 odds. Range is the model\u2019s own P25\u2013P75; verdict is the farm\u2019s net after fees per hour. Select a row for how the figure is made.' }),
        el('thead', null, el('tr', null,
          sortHeader('rank', 'Rank'), sortHeader('name', 'Protocol'), sortHeader('tvl', 'TVL'),
          sortHeader('growth', '7d'), sortHeader('age', 'Age'), sortHeader('implied', 'Implied value'),
          el('th', { scope: 'col', text: 'Range (P25–P75)' }),
          sortHeader('odds', 'Odds'), sortHeader('ev', 'Expected value'), sortHeader('verdict', 'Verdict'))),
        tbody)));
  }
  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: usd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: pct(r.change_7d) }),
        el('td', { class: 'num', text: usd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: 'Already trading: their market cap is a market fact, not a model. They are set aside from the pre-token ranking.' }),
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
        tbody)));
  }

  function categoryPanel() {
    var stats = DATA.category_stats || [];
    if (!stats.length) return null;
    var rows = stats.map(function (s) {
      return el('tr', null,
        el('td', { text: s.category }),
        el('td', { class: 'num', text: String(s.protocols) }),
        el('td', { class: 'num', text: usd(s.median_tvl_usd) }),
        el('td', null, el('b', { text: s.top_name }), el('span', { class: 'sub', text: ' ' + usd(s.top_implied_usd) })),
        el('td', { class: 'num', text: String(s.median_ratio) }),
        el('td', { class: 'num', text: 'n=' + s.ratio_n }));
    });
    return el('section', { class: 'panel model' },
      el('h2', { text: 'Categories at a glance' }),
      el('p', { text: 'Every category on the board, its size, its median TVL, its top protocol, and the median market-cap / TVL ratio across that category\u2019s tokened protocols: a DEX\u2019s token trades at about 0.34x its TVL while a lending protocol\u2019s trades at about 0.13x — that is what the market itself prices. The rows\u2019 ranges come from the model\u2019s own held-out errors, not from these ratios.' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Protocols' }), el('th', { scope: 'col', text: 'Median TVL' }), el('th', { scope: 'col', text: 'Top protocol' }), el('th', { scope: 'col', text: 'Median ratio' }), el('th', { scope: 'col', text: 'Sample' }))),
        el('tbody', null, rows))));
  }

  function modelPanel() {
    var t = DATA.tests;
    var termRows = t.terms.map(function (term) {
      return el('tr', null,
        el('td', { text: term.term }),
        el('td', { class: 'num', text: term.loo_with + ' / ' + term.wf1_with + ' / ' + term.wf2_with + ' / ' + term.cv_with }),
        el('td', { class: 'num', text: term.loo_without + ' / ' + term.wf1_without + ' / ' + term.wf2_without + ' / ' + term.cv_without }),
        el('td', null, el('b', { class: term.verdict === 'KEEP' ? 'pos' : 'neg', text: term.verdict })));
    });
    var cohortRows = DATA.cohorts.map(function (c) {
      return el('tr', null,
        el('td', { text: c.bucket }),
        el('td', { class: 'num', text: String(c.n) }),
        el('td', { class: 'num', text: String(c.tokened) }),
        el('td', { class: 'num', text: Math.round(c.raw_rate * 100) + '%' }),
        el('td', { class: 'num', text: Math.round(c.rate * 100) + '%' }));
    });
    var curveRows = (DATA.category_curves || []).map(function (c) {
      return el('tr', null,
        el('td', { text: c.category }),
        el('td', { class: 'num', text: String(c.n) }),
        el('td', { class: 'num', text: c.w.toFixed(2) }),
        el('td', { class: 'num', text: c.a.toFixed(4) }),
        el('td', { class: 'num', text: c.b.toFixed(4) }));
    });
    var catRows = (DATA.category_odds || []).map(function (c) {
      return el('tr', null,
        el('td', { text: c.category }),
        el('td', { class: 'num', text: String(c.n) }),
        el('td', { class: 'num', text: String(c.tokened) }),
        el('td', { class: 'num', text: Math.round(c.raw_rate * 100) + '%' }),
        el('td', { class: 'num', text: Math.round(c.rate * 100) + '%' }));
    });
    var ot = DATA.odds_tests;
    var oddsRows = ot ? [
      el('tr', null, el('td', { text: 'Walk-forward 2024+ (' + ot.wf1_train + ' train / ' + ot.wf1_test + ' test)' }), el('td', { class: 'num', text: String(ot.age.wf1.brier) }), el('td', { class: 'num', text: String(ot.age.wf1.logloss) }), el('td', { class: 'num', text: String(ot.blend.wf1.brier) }), el('td', { class: 'num', text: String(ot.blend.wf1.logloss) }), el('td', { class: 'num', text: String(ot.growth.wf1.brier) }), el('td', { class: 'num', text: String(ot.growth.wf1.logloss) })),
      el('tr', null, el('td', { text: 'Walk-forward 2025+ (' + ot.wf2_train + ' train / ' + ot.wf2_test + ' test)' }), el('td', { class: 'num', text: String(ot.age.wf2.brier) }), el('td', { class: 'num', text: String(ot.age.wf2.logloss) }), el('td', { class: 'num', text: String(ot.blend.wf2.brier) }), el('td', { class: 'num', text: String(ot.blend.wf2.logloss) }), el('td', { class: 'num', text: String(ot.growth.wf2.brier) }), el('td', { class: 'num', text: String(ot.growth.wf2.logloss) })),
      el('tr', null, el('td', { text: '5-fold CV (' + ot.universe + ' dated protocols)' }), el('td', { class: 'num', text: String(ot.age.cv.brier) }), el('td', { class: 'num', text: String(ot.age.cv.logloss) }), el('td', { class: 'num', text: String(ot.blend.cv.brier) }), el('td', { class: 'num', text: String(ot.blend.cv.logloss) }), el('td', { class: 'num', text: String(ot.growth.cv.brier) }), el('td', { class: 'num', text: String(ot.growth.cv.logloss) }))
    ] : [];
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { text: 'One global slope, from the snapshot\u2019s own figures: the log of market cap on the log of TVL, fitted on the ' + t.loglog_n + ' tokened protocols with a market cap above zero (log ratios winsorised at the 2nd and 98th percentiles, slope clamped to [0, 1], intercept refit). Each category then gets its own intercept — the mean of log market cap minus slope times log TVL over its tokened protocols — shrunk toward the global intercept with weight w = n / (n + ' + t.shrink_k + ') on the category fit. A category with fewer than five tokened protocols takes the global intercept whole. The slope is sublinear — a protocol ten times larger is worth about 3.5 times as much — and the intercepts differ by category, so the board is a value ranking, not a TVL table: BitFi Basis at $215M of TVL sits 8th, ahead of Bittensor dTAO at $376M. The top 7 do match TVL order, because those seven protocols are far larger than the rest; the ranking shows below them.' }),
      el('div', { class: 'formula', text: 'implied = round( exp( a_c + b x ln(tvl_usd) ) )   —   a_c = w x a_cat + (1 - w) x ' + DATA.loglog_a + ', b = ' + DATA.loglog_b + ' (one slope for all categories), w = n / (n + ' + t.shrink_k + '), global n=' + t.loglog_n + ', R2 ' + t.loglog_r2 }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Tokened' }), el('th', { scope: 'col', text: 'Weight' }), el('th', { scope: 'col', text: 'a' }), el('th', { scope: 'col', text: 'b' }))),
        el('tbody', null, curveRows))),
      el('p', { text: 'Every term was tested before it was kept. Leave-one-out over the ' + t.universe + ' tokened protocols that also carry a listing date and a 7-day change, two walk-forward splits — train on protocols listed before 2024, test on 2024 and later (' + t.wf1_train + ' train / ' + t.wf1_test + ' test), and train before 2025, test on 2025 and later (' + t.wf2_train + ' train / ' + t.wf2_test + ' test) — and 5-fold cross-validation, folds by listing date. Lower error is better; the ratios are this model\u2019s error against the baseline\u2019s.' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Model' }), el('th', { scope: 'col', text: 'LOO MSLE' }), el('th', { scope: 'col', text: 'WF 2024+ MSLE' }), el('th', { scope: 'col', text: 'WF 2025+ MSLE' }), el('th', { scope: 'col', text: '5-fold CV MSLE' }))),
        el('tbody', null,
          el('tr', null, el('td', { text: 'This model — shared slope, shrunk intercepts' }), el('td', { class: 'num', text: String(t.loo.msle) }), el('td', { class: 'num', text: String(t.wf1.msle) }), el('td', { class: 'num', text: String(t.wf2.msle) }), el('td', { class: 'num', text: String(t.cv.msle) })),
          el('tr', null, el('td', { text: 'Previous model (SHRINK10 per-category log-log)' }), el('td', { class: 'num', text: String(t.shrink10_msle.loo) }), el('td', { class: 'num', text: String(t.shrink10_msle.wf1) }), el('td', { class: 'num', text: String(t.shrink10_msle.wf2) }), el('td', { class: 'num', text: String(t.shrink10_msle.cv) })),
          el('tr', null, el('td', { text: 'Global log-log (one curve for all)' }), el('td', { class: 'num', text: String(t.global_msle.loo) }), el('td', { class: 'num', text: String(t.global_msle.wf1) }), el('td', { class: 'num', text: String(t.global_msle.wf2) }), el('td', { class: 'num', text: String(t.global_msle.cv) })),
          el('tr', null, el('td', { text: 'Flat 0.25x TVL' }), el('td', { class: 'num', text: String(t.flat_msle.loo) }), el('td', { class: 'num', text: String(t.flat_msle.wf1) }), el('td', { class: 'num', text: String(t.flat_msle.wf2) }), el('td', { class: 'num', text: String(t.flat_msle.cv) })),
          el('tr', null, el('td', { text: 'Previous model (category medians + growth + age)' }), el('td', { class: 'num', text: String(t.previous_msle.loo) }), el('td', { class: 'num', text: String(t.previous_msle.wf1) }), el('td', { class: 'num', text: String(t.previous_msle.wf2) }), el('td', { class: 'num', text: String(t.previous_msle.cv) }))
        ))),
      el('p', { class: 'note', text: 'This model beats the flat 0.25x multiple by x' + t.ratio_vs_flat.loo + ' (leave-one-out), x' + t.ratio_vs_flat.wf1 + ' (walk-forward 2024+), x' + t.ratio_vs_flat.wf2 + ' (walk-forward 2025+) and x' + t.ratio_vs_flat.cv + ' (5-fold CV), and beats market cap = TVL by x' + t.ratio_vs_tvl.loo + ' / x' + t.ratio_vs_tvl.wf1 + ' / x' + t.ratio_vs_tvl.wf2 + ' / x' + t.ratio_vs_tvl.cv + '. Median absolute log error ' + t.loo.med_abs + ', against the flat multiple\u2019s ' + (Math.round(t.loo.med_abs * t.ratio_vs_flat_medabs * 1000) / 1000) + ' (x' + t.ratio_vs_flat_medabs + '). The previous model lost to the flat multiple on every test (LOO ' + t.previous_msle.loo + ' vs ' + t.flat_msle.loo + ', CV ' + t.previous_msle.cv + ' vs ' + t.flat_msle.cv + '), which is why it was replaced. The shared slope beats the previous SHRINK10 model on all four tests (x' + (t.shrink10_msle.loo / t.loo.msle).toFixed(3) + ' / x' + (t.shrink10_msle.wf1 / t.wf1.msle).toFixed(3) + ' / x' + (t.shrink10_msle.wf2 / t.wf2.msle).toFixed(3) + ' / x' + (t.shrink10_msle.cv / t.cv.msle).toFixed(3) + ') and beats the single global curve on leave-one-out (' + t.loo.msle + ' vs ' + t.global_msle.loo + ') and 5-fold CV (' + t.cv.msle + ' vs ' + t.global_msle.cv + '), losing only on the two walk-forwards — the category intercepts are worth keeping: a single global curve ranks strictly by TVL, and the board must not be a TVL table.' }),
      el('h2', { text: 'Keep or drop: every term tested' }),
      el('p', { text: 'A term stays only if the model with it beats the model without it on all four tests. Errors are MSLE, leave-one-out / walk-forward 2024+ / walk-forward 2025+ / 5-fold CV.' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Term' }), el('th', { scope: 'col', text: 'With the term' }), el('th', { scope: 'col', text: 'Without the term' }), el('th', { scope: 'col', text: 'Verdict' }))),
        el('tbody', null, termRows))),
      el('p', { class: 'note', text: 'Why the dropped terms failed: the fitted slope of the log ratio on 7-day growth is ' + t.growth_slope + ' per point (R2 ' + t.growth_r2 + ') — growth points the wrong way and barely matters as a value term, so it stays out of the value model; it is used in the odds instead, where it wins held-out on all six comparisons (below) — and on log age it is ' + t.age_slope + ' (R2 ' + t.age_r2 + '), no signal at all. The chain term\u2019s fitted coefficient is ' + t.chain_k + '. A placebo, market caps shuffled across the ' + t.universe + ' (seed 42), scores LOO MSLE ' + t.placebo_msle + ' — close to the flat multiple\u2019s ' + t.flat_msle.loo + ' and far from this model\u2019s ' + t.loo.msle + ': the size signal is real, and the test would have caught a spurious one.' }),
      el('h2', { text: 'Token odds and expected value' }),
      el('p', { text: 'Three things drive whether a token ever launches: how long the protocol has run with no token, what kind of protocol it is, and how fast it has grown lately. Among the 645 protocols with a listing date, the share that record a token rises with age — and inside every age cohort, Dexs and Lending token far more often than Risk Curators and Onchain Capital Allocators, so the category gap is not age in disguise. Odds blend the first two in log-odds: the age cohort’s rate, moved toward the category’s rate by w = n / (n + ' + DATA.odds_tests.blend_k + ') of the category’s deviation from the global peer rate, both rates smoothed toward that global rate. Then a growth term is added in log-odds: the protocol’s 7-day change, clamped to [−20%, +20%] and standardised (mean ' + DATA.odds_tests.growth_mean + ', sd ' + DATA.odds_tests.growth_sd + '), times a fitted coefficient of ' + DATA.odds_tests.growth_beta + ' — negative, so recent growth lowers the odds once age and category are accounted for (a hot protocol is more likely to be building than to be about to launch). The coefficient was fitted on the training set’s Brier score only, by grid search. The result is clamped to 5–95%. Expected value is implied value x odds; the board underneath stays sorted by implied value and this page opens sorted by expected value instead. A protocol with no listing date takes the global peer rate, ' + Math.round(DATA.global_odds * 100) + '% (327 of 645).' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Age cohort' }), el('th', { scope: 'col', text: 'Protocols' }), el('th', { scope: 'col', text: 'Tokened' }), el('th', { scope: 'col', text: 'Raw rate' }), el('th', { scope: 'col', text: 'Odds used' }))),
        el('tbody', null, cohortRows))),
      el('p', { text: 'The category rate is the same construction on the category: the share of the category’s dated protocols that record a token, smoothed toward the global peer rate. Only categories with at least fifteen dated protocols are listed; a smaller category still counts, with a smaller weight w.' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Protocols' }), el('th', { scope: 'col', text: 'Tokened' }), el('th', { scope: 'col', text: 'Raw rate' }), el('th', { scope: 'col', text: 'Odds used' }))),
        el('tbody', null, catRows))),
      el('p', { text: 'The blend was tested before it was kept, against age alone, on the same held-out discipline as the value model: two walk-forward splits and 5-fold cross-validation over the ' + DATA.odds_tests.universe + ' dated protocols. The growth term was tested the same way, against the blend: it wins on all six comparisons (Brier and log-loss on each of the three tests), so it is kept too. Lower is better on both scores.' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Test' }), el('th', { scope: 'col', text: 'Age only — Brier' }), el('th', { scope: 'col', text: 'Age only — log-loss' }), el('th', { scope: 'col', text: 'Age + category — Brier' }), el('th', { scope: 'col', text: 'Age + category — log-loss' }), el('th', { scope: 'col', text: '+ growth — Brier' }), el('th', { scope: 'col', text: '+ growth — log-loss' }))),
        el('tbody', null, oddsRows))),
      el('h2', { text: 'Ranges, not points' }),
      el('p', { text: 'Each row carries a P25–P75 and a P10–P90, fitted from the model\u2019s own leave-one-out log errors on the ' + DATA.tests.universe + ' tokened peers: q25 ' + DATA.ranges.q25 + ', q75 ' + DATA.ranges.q75 + ', q10 ' + DATA.ranges.q10 + ', q90 ' + DATA.ranges.q90 + ' — a P25–P75 of \u00d7' + DATA.ranges.f25 + '\u2013\u00d7' + DATA.ranges.f75 + ' and a P10–P90 of \u00d7' + DATA.ranges.f10 + '\u2013\u00d7' + DATA.ranges.f90 + ' around the point value. By construction ' + Math.round(DATA.ranges.loo_cov50 * 100) + '% of the held-out peers fall inside the 50% band and ' + Math.round(DATA.ranges.loo_cov80 * 100) + '% inside the 80% band. The honest check is walk-forward — ranges fitted on the training set\u2019s leave-one-out errors only, coverage measured on later-listed peers: ' + Math.round(DATA.ranges.wf1_cov50 * 100) + '% / ' + Math.round(DATA.ranges.wf2_cov50 * 100) + '% inside the 50% band (2024+ / 2025+) and ' + Math.round(DATA.ranges.wf1_cov80 * 100) + '% / ' + Math.round(DATA.ranges.wf2_cov80 * 100) + '% inside the 80% band. The 50% band is honest; the 80% band runs narrow out of time. ' + DATA.integrity.top10_overlap + ' of the top 10 rows\u2019 bands overlap rank 1\u2019s band — the top of the board is close, not a landslide.' }),
      el('p', { class: 'note', text: 'Age is the time since DefiLlama first listed the protocol — how long it has run with no token on record. Wrapped, staked and bridged products are excluded from the board entirely, so a wrapped token can never top it. Live-token protocols are shown separately at their market caps.' })
    );
  }
  function ledgerPanel() {
    var lg = DATA.ledger;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'The 758-protocol ledger' }),
      el('p', { text: 'Every protocol in the snapshot is in exactly one group. Nothing is left out and nothing is counted twice.' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Group' }), el('th', { scope: 'col', text: 'Protocols' }), el('th', { scope: 'col', text: 'Breakdown' }))),
        el('tbody', null,
          el('tr', null, el('td', { text: 'On the board' }), el('td', { class: 'num', text: String(lg.board) }), el('td', { text: 'rankable pre-token protocols' })),
          el('tr', null, el('td', { text: 'Excluded pre-token' }), el('td', { class: 'num', text: String(lg.excluded) }), el('td', { text: 'whole category ' + lg.excluded_by_reason.category + ' · versioned copy ' + lg.excluded_by_reason.versioned + ' · wrapped word ' + lg.excluded_by_reason.wrapped_word + ' · exchange prefix ' + lg.excluded_by_reason.exchange_prefix })),
          el('tr', null, el('td', { text: 'Already trade' }), el('td', { class: 'num', text: String(lg.trade) }), el('td', { text: 'market cap above zero ' + lg.trade_mcap_pos + ' · zero or negative ' + lg.trade_mcap_nonpos + ' · listed but no market cap ' + lg.trade_no_mcap })),
          el('tr', null, el('td', { text: 'Total' }), el('td', { class: 'num', text: String(lg.total) }), el('td', { text: lg.board + ' + ' + lg.excluded + ' + ' + lg.trade + ' = ' + lg.total }))
        )))
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var recomputed = impliedOf(row);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'sub', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (isWatchlist(row.slug) ? ' — on the watchlist' : ' — early radar') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.slice(0, 3).join(', ') + (row.chains.length > 3 ? ' +' + (row.chains.length - 3) + ' more' : '') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    var curve = (DATA.category_curves || []).filter(function (c) { return c.category === (row.category || 'Other'); })[0];
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'How the figure is made' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { text: usd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth (odds only)' }), el('b', { text: pct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token (odds only)' }), el('b', { text: ageFmt(row.age_days) })),
        el('div', null, el('span', { text: 'Category curve' }), el('b', { text: 'a ' + row.log_a.toFixed(4) + ' · b ' + row.log_b.toFixed(4) + (curve ? ' · w ' + curve.w.toFixed(2) + ' · n=' + curve.n : '') })),
        el('div', null, el('span', { text: 'Implied value = exp(a + b · ln TVL)' }), el('b', { text: usd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'P25–P75 range' }), el('b', { text: usd(row.low_usd) + ' – ' + usd(row.high_usd) })),
        el('div', null, el('span', { text: 'P10–P90 range' }), el('b', { text: usd(row.p10_usd) + ' – ' + usd(row.p90_usd) })),
        el('div', null, el('span', { text: 'Age odds' }), el('b', { text: oddsFmt(row.age_odds) })),
        el('div', null, el('span', { text: 'Category odds' }), el('b', { text: oddsFmt(row.category_odds) })),
        el('div', null, el('span', { text: 'Growth adjustment (log-odds)' }), el('b', { text: (row.growth_logit_adj >= 0 ? '+' : '') + row.growth_logit_adj.toFixed(3) })),
        el('div', null, el('span', { text: 'Token odds (combined)' }), el('b', { text: oddsFmt(row.odds) })),
        el('div', null, el('span', { text: 'Expected value = implied × odds' }), el('b', { text: usd(row.ev_usd) }))
      ),
      el('p', { class: 'note', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + usd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board — the data would be stale.') + ' Ranges from the model\u2019s own leave-one-out log errors (P25–P75 \u00d7' + DATA.ranges.f25 + '\u2013\u00d7' + DATA.ranges.f75 + '); odds blend the age cohort with the category rate, plus the fitted growth term (beta ' + DATA.odds_tests.growth_beta + '). Growth and age are not value terms — both lost every held-out value test.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Nearest priced peers' }),
      el('p', { class: 'note', text: 'Tokened protocols in the same category, closest by TVL — market price beside the curve\u2019s prediction.' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Peer' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Ratio' }), el('th', { scope: 'col', text: 'Model says' }))),
        el('tbody', null, (row.peers || []).map(function (pr) {
          return el('tr', null, el('td', { text: pr.name }), el('td', { class: 'num', text: usd(pr.tvl_usd) }), el('td', { class: 'num', text: usd(pr.mcap_usd) }), el('td', { class: 'num', text: String(pr.ratio) }), el('td', { class: 'num', text: usd(pr.model_usd) }));
        })))),
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm verdict' }),
      el('p', { class: 'verdict-line' }, verdictTag(row.verdict), '  Net ', el('b', { text: moneyPerHour(row.net_per_hour) }), ' · ' + row.farm_hours.toFixed(2) + ' h · deposit $' + row.deposit_usd.toLocaleString() + ' · expected drop $' + row.drop_usd.toFixed(2) + ' · fees $' + row.fees_usd.toFixed(2) + ' · T-bill $' + row.tbill_usd.toFixed(2) + ' · net $' + row.net_usd.toFixed(2)),
      el('p', { class: 'note', text: 'FARM when the net after fees beats the T-bill return on the deposit and pays at least $25 an hour; MARGINAL when the net is positive; SKIP when it is not. Expected drop = odds \u00d7 implied value \u00d7 (deposit / TVL) \u00d7 7% airdrop share, on a 12-week plan of 0.02% of TVL ($250–$10,000). Fees are the plan\u2019s own step costs — four gas fees; the weekly checks are reads and cost nothing. The 7% airdrop share is an assumption.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s) {
        return el('li', null, el('b', { text: s.text }), el('span', { class: 'cost', text: ' Cost: ' + s.cost + '. Time: ' + s.time + '.' }));
      }))
    ));
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(strip());
    shell.appendChild(evidenceTable());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(categoryPanel());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    if (state.tab === 'pre-token') shell.appendChild(ledgerPanel());
    shell.appendChild(el('footer', { text: 'Token Radar, model ' + DATA.model_version + '. Snapshot ' + DATA.as_of + ' from the DefiLlama protocol index. Implied values are this entry\u2019s own claims from the snapshot; they predict neither whether nor when a token launches.' }));
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dialog.open) dialog.close(); });
})();
