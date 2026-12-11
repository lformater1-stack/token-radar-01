// Amber Radar dashboard: renders window.RADAR_ROWS written by main.ts.
// Row shape: [rank, slug, name, category, chains, tvl, change7d, listedAt,
// ageDays, implied, multiple, watchlistFlag, farmSteps]
(function () {
  var rows = (window.RADAR_ROWS || []).map(function (r) {
    return { rank: r[0], slug: r[1], name: r[2], category: r[3] || 'Uncategorised', chains: r[4], tvl: r[5], change: r[6], listed: r[7], age: r[8], implied: r[9], multiple: r[10], watch: r[11] === 1, steps: r[12] };
  });
  var meta = window.RADAR_META || {};
  function money(v) { return '$' + Math.round(v).toLocaleString('en-US'); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  document.getElementById('meta').textContent = 'Snapshot as of ' + meta.as_of + ' - ' + meta.total + ' protocols tracked, ' + meta.watchlist + ' on the watchlist, ' + rows.length + ' pre-token protocols ranked here.';
  var cats = {}, chains = {};
  rows.forEach(function (r) { cats[r.category] = 1; r.chains.forEach(function (c) { chains[c] = 1; }); });
  var catSel = document.getElementById('cat'), chainSel = document.getElementById('chain');
  Object.keys(cats).sort().forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; catSel.appendChild(o); });
  Object.keys(chains).sort().forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; chainSel.appendChild(o); });
  var selected = null;
  function showDetail(r) {
    selected = r.slug;
    var d = document.getElementById('detail');
    var steps = r.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    d.innerHTML = '<h2>' + esc(r.name) + (r.watch ? ' <span class="badge">watchlist</span>' : '') + '</h2>' +
      '<div class="kv">' +
      '<span>Rank</span><b>#' + r.rank + ' of ' + rows.length + '</b>' +
      '<span>Category</span><span>' + esc(r.category) + '</span>' +
      '<span>Chains</span><span>' + esc(r.chains.join(', ')) + '</span>' +
      '<span>TVL</span><span>' + money(r.tvl) + '</span>' +
      '<span>7d change</span><span>' + (r.change === null ? 'not reported' : r.change.toFixed(2) + '%') + '</span>' +
      '<span>Tracked since</span><span>' + (r.listed || 'not reported') + (r.age === null ? '' : ' (' + r.age + ' days)') + '</span>' +
      '<span>Peer multiple</span><span>' + r.multiple.toFixed(3) + 'x TVL (category median)</span>' +
      '<span>Implied value</span><b>' + money(r.implied) + '</b></div>' +
      '<h3>Farm plan</h3><ol>' + steps + '</ol>' +
      '<p>The protocol records no token in the snapshot. This plan is a usage plan, not a promise of an airdrop or allocation.</p>';
    render();
  }
  function current() {
    var q = document.getElementById('q').value.trim().toLowerCase();
    var cat = catSel.value, chain = chainSel.value, watchOnly = document.getElementById('watchOnly').checked;
    var sort = document.getElementById('sort').value;
    var list = rows.filter(function (r) {
      if (watchOnly && !r.watch) return false;
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) < 0) return false;
      if (q && (r.name + ' ' + r.slug).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    if (sort === 'tvl') list.sort(function (a, b) { return b.tvl - a.tvl; });
    else if (sort === 'growth') list.sort(function (a, b) { return (b.change || -999) - (a.change || -999); });
    else if (sort === 'age') list.sort(function (a, b) { return (b.age || -1) - (a.age || -1); });
    else list.sort(function (a, b) { return a.rank - b.rank; });
    return list;
  }
  function render() {
    var list = current();
    document.getElementById('count').textContent = list.length + ' shown';
    var html = '';
    list.forEach(function (r) {
      html += '<tr class="row' + (selected === r.slug ? ' sel' : '') + '" data-slug="' + esc(r.slug) + '"><td>' + r.rank + '</td><td><b>' + esc(r.name) + '</b>' + (r.watch ? ' <span class="badge">WL</span>' : '') + '<br><small>' + esc(r.slug) + '</small></td><td>' + esc(r.category) + '</td><td>' + esc(r.chains.slice(0, 3).join(', ')) + '</td><td class="num">' + money(r.tvl) + '</td><td class="num ' + (r.change === null ? '' : r.change >= 0 ? 'pos' : 'neg') + '">' + (r.change === null ? '-' : r.change.toFixed(1) + '%') + '</td><td class="num">' + (r.age === null ? '-' : r.age + 'd') + '</td><td class="num">' + r.multiple.toFixed(2) + 'x</td><td class="num"><b>' + money(r.implied) + '</b></td><td>View</td></tr>';
    });
    var body = document.getElementById('body');
    body.innerHTML = html;
    Array.prototype.forEach.call(body.querySelectorAll('tr.row'), function (tr) {
      tr.addEventListener('click', function () {
        var slug = tr.getAttribute('data-slug');
        rows.forEach(function (r) { if (r.slug === slug) showDetail(r); });
      });
    });
  }
  ['q', 'cat', 'chain', 'watchOnly', 'sort'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', render);
    document.getElementById(id).addEventListener('change', render);
  });
  // Deep links: ?cat=<category>&chain=<chain>&q=<text>&detail=<slug> opens
  // the dashboard already filtered, which is also how the screenshots were taken.
  var params = new URLSearchParams(window.location.search);
  if (params.get('cat')) catSel.value = params.get('cat');
  if (params.get('chain')) chainSel.value = params.get('chain');
  if (params.get('q')) document.getElementById('q').value = params.get('q');
  if (params.get('watch') === '1') document.getElementById('watchOnly').checked = true;
  render();
  var wanted = params.get('detail');
  var initial = rows[0];
  if (wanted) rows.forEach(function (r) { if (r.slug === wanted) initial = r; });
  if (initial) showDetail(initial);
})();
