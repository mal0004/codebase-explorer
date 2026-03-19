/* ================================================================
   Codebase Explorer — app.js
   ================================================================ */

// ── Extension → colour map ────────────────────────────────────
const EXT_COLOR = {
  js:     '#f1e05a', jsx:    '#f1e05a', mjs:    '#f1e05a', cjs: '#f1e05a',
  ts:     '#3178c6', tsx:    '#3178c6', mts:    '#3178c6',
  py:     '#3572A5', pyw:    '#3572A5', pyi:    '#3572A5',
  rb:     '#701516', erb:    '#701516',
  go:     '#00ADD8',
  rs:     '#dea584',
  java:   '#b07219', kt:     '#A97BFF', scala:  '#DC322F',
  php:    '#4F5D95',
  cs:     '#178600', fs:     '#b845fc',
  cpp:    '#f34b7d', cc:     '#f34b7d', cxx:    '#f34b7d',
  c:      '#555555', h:      '#555555', hpp:    '#f34b7d',
  html:   '#e34c26', htm:    '#e34c26',
  css:    '#563d7c', scss:   '#c6538c', sass:   '#c6538c', less: '#1d365d',
  json:   '#cbcb41', json5:  '#cbcb41', jsonc:  '#cbcb41',
  md:     '#083fa1', mdx:    '#083fa1', rst:    '#083fa1',
  sh:     '#89e051', bash:   '#89e051', zsh:    '#89e051', fish: '#89e051',
  yml:    '#cb171e', yaml:   '#cb171e',
  toml:   '#9c4221', ini:    '#9c4221', cfg:    '#9c4221',
  svg:    '#ff9900', png:    '#a68bf9', jpg:    '#a68bf9', gif:  '#a68bf9',
  vue:    '#41b883',
  svelte: '#ff3e00',
  dart:   '#00B4AB',
  swift:  '#F05138',
  r:      '#198CE7',
  lua:    '#000080',
  ex:     '#6e4a7e', exs:    '#6e4a7e',
  clj:    '#db5855', cljs:   '#db5855',
  hs:     '#5e5086',
  ml:     '#3be133', mli:    '#3be133',
  tf:     '#844FBA',
  sql:    '#e38c00',
  graphql:'#e10098',
  proto:  '#46b5e6',
  lock:   '#6e7681', env:    '#6e7681', gitignore: '#6e7681',
};

const LANG_TO_EXT = {
  JavaScript: 'js', TypeScript: 'ts', Python: 'py', Ruby: 'rb',
  Go: 'go', Rust: 'rs', Java: 'java', PHP: 'php', 'C#': 'cs',
  'C++': 'cpp', C: 'c', HTML: 'html', CSS: 'css', SCSS: 'scss',
  Vue: 'vue', Svelte: 'svelte', Dart: 'dart', Kotlin: 'kt',
  Swift: 'swift', R: 'r', Shell: 'sh', Lua: 'lua', Elixir: 'ex',
  Haskell: 'hs', 'F#': 'fs', Scala: 'scala',
};

function extColor(filename) {
  const parts = filename.split('.');
  if (parts.length > 1) {
    const ext = parts[parts.length - 1].toLowerCase();
    if (EXT_COLOR[ext]) return EXT_COLOR[ext];
    // double extensions e.g. .test.js
    if (parts.length > 2) {
      const ext2 = parts[parts.length - 2].toLowerCase();
      if (EXT_COLOR[ext2]) return EXT_COLOR[ext2];
    }
  }
  return '#6e7681';
}

function langColor(lang) {
  const ext = LANG_TO_EXT[lang];
  return ext ? (EXT_COLOR[ext] || '#6e7681') : '#6e7681';
}

// ── Utilities ─────────────────────────────────────────────────
function parseGitHubURL(raw) {
  const m = raw.trim().match(/github\.com[/:]([^/\s]+)\/([^/\s#?]+)/);
  if (!m) return null;
  return { owner: m[1], repo: m[2].replace(/\.git$/, '') };
}

function formatBytes(b) {
  if (b == null || b === 0) return '0 B';
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 ** 2).toFixed(2)} MB`;
}

function formatNum(n) {
  if (n == null) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// ── State ─────────────────────────────────────────────────────
const state = {
  repo: null,        // { owner, repo }
  repoInfo: null,
  flatTree: null,    // array of { path, type, size }
  languages: null,   // { JavaScript: 1234, … }
  contributors: null,
  pkg: null,         // parsed package.json or null
  currentPath: '',   // '' = root
  search: '',
  activeTab: 'treemap',
};

// ── API helper ────────────────────────────────────────────────
async function api(url) {
  const res = await fetch(url);
  const remaining = res.headers.get('x-ratelimit-remaining');
  const limit     = res.headers.get('x-ratelimit-limit');
  if (remaining !== null) {
    document.getElementById('rate-limit-display').textContent =
      `API ${remaining}/${limit} req remaining`;
  }
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error || `HTTP ${res.status}`);
  }
  return res.json();
}

// ── UI helpers ────────────────────────────────────────────────
function showError(msg) {
  const el = document.getElementById('error-banner');
  el.textContent = `Error: ${msg}`;
  el.classList.remove('hidden');
}
function hideError() {
  document.getElementById('error-banner').classList.add('hidden');
}
function setLoading(on, msg = 'Fetching repository…') {
  document.getElementById('loading').classList.toggle('hidden', !on);
  document.getElementById('loading-msg').textContent = msg;
}

const tooltip = document.getElementById('tooltip');
function showTip(event, html) {
  tooltip.innerHTML = html;
  tooltip.style.display = 'block';
  moveTip(event);
}
function moveTip(event) {
  const x = clamp(event.clientX + 14, 0, window.innerWidth  - tooltip.offsetWidth  - 8);
  const y = clamp(event.clientY + 14, 0, window.innerHeight - tooltip.offsetHeight - 8);
  tooltip.style.left = x + 'px';
  tooltip.style.top  = y + 'px';
}
function hideTip() { tooltip.style.display = 'none'; }

document.addEventListener('mousemove', (e) => {
  if (tooltip.style.display !== 'none') moveTip(e);
});

// ── Explore ───────────────────────────────────────────────────
async function explore(urlOverride) {
  const raw = urlOverride || document.getElementById('repo-url').value.trim();
  if (!raw) return;

  const parsed = parseGitHubURL(raw);
  if (!parsed) { showError('Invalid GitHub URL — expected https://github.com/owner/repo'); return; }

  if (urlOverride) document.getElementById('repo-url').value = raw;

  state.repo        = parsed;
  state.currentPath = '';
  state.search      = '';
  document.getElementById('file-search').value = '';
  hideError();

  const { owner, repo } = parsed;

  try {
    setLoading(true, 'Fetching repository info…');
    const [repoInfo, treeRes, languages] = await Promise.all([
      api(`/api/repo/${owner}/${repo}`),
      api(`/api/repo/${owner}/${repo}/tree`),
      api(`/api/repo/${owner}/${repo}/languages`),
    ]);

    state.repoInfo  = repoInfo;
    state.flatTree  = treeRes.tree;
    state.languages = languages;

    // Show main layout, hide landing
    document.getElementById('landing').classList.add('hidden');
    document.getElementById('main').classList.remove('hidden');

    renderStats();
    renderLanguageChart();
    updateBreadcrumb();
    switchTab('treemap', /* skipRender= */ false);

    // Background: contributors
    setLoading(true, 'Loading contributor stats…');
    api(`/api/repo/${owner}/${repo}/contributors`)
      .then((data) => {
        state.contributors = Array.isArray(data) ? data : [];
        if (state.activeTab === 'heatmap') renderHeatmap();
      })
      .catch((e) => { console.warn('Contributors:', e.message); state.contributors = []; });

    // Background: package.json
    api(`/api/repo/${owner}/${repo}/deps`)
      .then((data) => {
        try { state.pkg = JSON.parse(atob(data.content.replace(/\n/g, ''))); }
        catch { state.pkg = null; }
        if (state.activeTab === 'deps') renderDepGraph();
      })
      .catch(() => { state.pkg = null; });

  } catch (err) {
    showError(err.message);
    document.getElementById('landing').classList.remove('hidden');
    document.getElementById('main').classList.add('hidden');
  } finally {
    setLoading(false);
  }
}

// ── Stats sidebar ─────────────────────────────────────────────
function renderStats() {
  const r = state.repoInfo;
  document.getElementById('meta-name').textContent = r.full_name;
  document.getElementById('meta-link').href = r.html_url;
  document.getElementById('meta-desc').textContent = r.description || '';
  document.getElementById('stat-stars').textContent   = formatNum(r.stargazers_count);
  document.getElementById('stat-forks').textContent   = formatNum(r.forks_count);
  document.getElementById('stat-issues').textContent  = formatNum(r.open_issues_count);
  document.getElementById('stat-size').textContent    = formatBytes(r.size * 1024);
  document.getElementById('stat-license').textContent = r.license?.spdx_id || '—';
  document.getElementById('stat-updated').textContent = timeAgo(r.pushed_at);
  document.getElementById('stat-branch').textContent  = r.default_branch;
}

// ── Language donut ────────────────────────────────────────────
function renderLanguageChart() {
  const langs = state.languages;
  const chartEl  = document.getElementById('language-chart');
  const legendEl = document.getElementById('language-legend');
  chartEl.innerHTML = '';
  legendEl.innerHTML = '';

  const entries = Object.entries(langs).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return;

  const total = entries.reduce((s, [, v]) => s + v, 0);
  const top   = entries.slice(0, 7);
  const rest  = entries.slice(7).reduce((s, [, v]) => s + v, 0);
  if (rest > 0) top.push(['Other', rest]);

  const W = 216, H = 110, R = 48;
  const color = (lang) => langColor(lang) || '#6e7681';

  const svg = d3.select(chartEl)
    .append('svg').attr('width', W).attr('height', H);

  const pie  = d3.pie().value((d) => d[1]).sort(null).padAngle(0.02);
  const arc  = d3.arc().innerRadius(R * 0.55).outerRadius(R);
  const arcH = d3.arc().innerRadius(R * 0.55).outerRadius(R + 4);

  const g = svg.append('g').attr('transform', `translate(${R + 8},${H / 2})`);

  g.selectAll('path')
    .data(pie(top))
    .join('path')
    .attr('d', arc)
    .attr('fill', (d) => color(d.data[0]))
    .attr('stroke', '#0d1117')
    .attr('stroke-width', 1.5)
    .style('cursor', 'pointer')
    .on('mouseover', function (ev, d) {
      d3.select(this).attr('d', arcH);
      showTip(ev, `<b>${d.data[0]}</b>\n${(d.data[1] / total * 100).toFixed(1)}% · ${formatBytes(d.data[1])}`);
    })
    .on('mouseout', function () { d3.select(this).attr('d', arc); hideTip(); });

  // Legend
  top.forEach(([lang, bytes]) => {
    const row = document.createElement('div');
    row.className = 'lang-row';
    const pct = (bytes / total * 100).toFixed(1);
    row.innerHTML = `
      <span class="lang-swatch" style="background:${color(lang)}"></span>
      <span class="lang-name">${lang}</span>
      <span class="lang-pct">${pct}%</span>`;
    legendEl.appendChild(row);
  });
}

// ── Breadcrumb ────────────────────────────────────────────────
function updateBreadcrumb() {
  const el = document.getElementById('breadcrumb');
  el.innerHTML = '';

  const repoName = state.repoInfo?.name || 'root';
  const path     = state.currentPath;
  const parts    = path ? path.split('/') : [];

  const makecrumb = (label, targetPath) => {
    const span = document.createElement('span');
    span.className = 'crumb';
    span.textContent = label;
    span.addEventListener('click', () => {
      state.currentPath = targetPath;
      updateBreadcrumb();
      renderTreemap();
    });
    return span;
  };

  el.appendChild(makecrumb(repoName, ''));

  parts.forEach((part, i) => {
    const sep = document.createElement('span');
    sep.className = 'crumb-sep';
    sep.textContent = ' / ';
    el.appendChild(sep);

    const target = parts.slice(0, i + 1).join('/');
    if (i === parts.length - 1) {
      const cur = document.createElement('span');
      cur.className = 'crumb-cur';
      cur.textContent = part;
      el.appendChild(cur);
    } else {
      el.appendChild(makecrumb(part, target));
    }
  });
}

// ── Treemap ───────────────────────────────────────────────────
function buildFlatLevel(flatTree, basePath, searchQuery) {
  const prefix = basePath ? basePath + '/' : '';
  const seen   = new Map(); // firstPart → node

  let items = flatTree;
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    items = flatTree.filter((f) => f.path.toLowerCase().includes(q));
  }

  items.forEach((item) => {
    if (basePath && !item.path.startsWith(prefix)) return;
    const rel = basePath ? item.path.slice(prefix.length) : item.path;
    if (!rel) return;

    const slash = rel.indexOf('/');
    if (slash === -1) {
      // Direct file at this level
      if (!seen.has(rel)) {
        seen.set(rel, {
          name: rel,
          path: item.path,
          size: item.size || 1,
          type: 'blob',
        });
      }
    } else {
      // Folder
      const folderName = rel.slice(0, slash);
      const folderPath = prefix + folderName;
      if (!seen.has(folderName)) {
        seen.set(folderName, {
          name: folderName,
          path: folderPath,
          size: 0,
          type: 'tree',
        });
      }
      // Accumulate size
      if (item.type === 'blob') {
        seen.get(folderName).size += item.size || 0;
      }
    }
  });

  const children = [...seen.values()];
  children.forEach((c) => { if (c.size < 1) c.size = 1; });
  return { name: basePath || state.repoInfo?.name || 'root', children, path: basePath };
}

function renderTreemap() {
  const container = document.getElementById('treemap-panel');
  container.innerHTML = '';
  hideTip();

  if (!state.flatTree) return;

  const root = buildFlatLevel(state.flatTree, state.currentPath, state.search);

  // Update search count
  const countEl = document.getElementById('search-count');
  if (state.search) {
    const matchCount = state.flatTree.filter((f) =>
      f.path.toLowerCase().includes(state.search.toLowerCase())
    ).length;
    countEl.textContent = `${matchCount} file${matchCount !== 1 ? 's' : ''} matched`;
  } else {
    countEl.textContent = '';
  }

  if (!root.children.length) {
    container.innerHTML = '<div class="empty-state">No files found</div>';
    return;
  }

  const W = container.clientWidth  || 800;
  const H = container.clientHeight || 500;

  const hierarchy = d3.hierarchy(root)
    .sum((d) => d.children ? 0 : d.size)
    .sort((a, b) => b.value - a.value);

  d3.treemap()
    .size([W, H])
    .paddingOuter(3)
    .paddingInner(2)
    .round(true)(hierarchy);

  const svg = d3.select(container)
    .append('svg')
    .attr('width', W)
    .attr('height', H)
    .style('display', 'block');

  const defs = svg.append('defs');
  // clip-path factory
  let clipId = 0;
  function addClip(x0, y0, x1, y1) {
    const id = `clip-${clipId++}`;
    defs.append('clipPath').attr('id', id)
      .append('rect')
      .attr('x', 0).attr('y', 0)
      .attr('width', Math.max(0, x1 - x0))
      .attr('height', Math.max(0, y1 - y0));
    return id;
  }

  const leaves = hierarchy.leaves();

  const cell = svg.selectAll('g.treemap-cell')
    .data(leaves)
    .join('g')
    .attr('class', 'treemap-cell')
    .attr('transform', (d) => `translate(${d.x0},${d.y0})`);

  cell.each(function (d) {
    const w = d.x1 - d.x0, h = d.y1 - d.y0;
    const isFolder = d.data.type === 'tree';
    const fill     = isFolder ? '#1c2128' : extColor(d.data.name);
    const clipID   = addClip(d.x0, d.y0, d.x1, d.y1);

    const g = d3.select(this);

    g.append('rect')
      .attr('width', Math.max(0, w))
      .attr('height', Math.max(0, h))
      .attr('fill', fill)
      .attr('fill-opacity', isFolder ? 1 : 0.75)
      .attr('stroke', '#0d1117')
      .attr('stroke-width', 1)
      .attr('rx', 3)
      .style('cursor', isFolder ? 'pointer' : 'default')
      .on('mouseover', function (ev) {
        d3.select(this).attr('fill-opacity', 1);
        showTip(ev,
          `<b>${d.data.path || d.data.name}</b>\n` +
          (isFolder ? `📁 folder · ${formatBytes(d.data.size)}` : formatBytes(d.data.size))
        );
      })
      .on('mouseout', function () {
        d3.select(this).attr('fill-opacity', isFolder ? 1 : 0.75);
        hideTip();
      })
      .on('click', () => {
        if (isFolder) {
          state.currentPath = d.data.path;
          updateBreadcrumb();
          renderTreemap();
        }
      });

    if (w > 28 && h > 14) {
      const label = isFolder ? `▶ ${d.data.name}` : d.data.name;
      const maxChars = Math.floor(w / 7);
      const truncated = label.length > maxChars ? label.slice(0, maxChars - 1) + '…' : label;

      g.append('text')
        .attr('clip-path', `url(#${clipID})`)
        .attr('x', 4).attr('y', 4)
        .attr('fill', isFolder ? '#8b949e' : 'rgba(255,255,255,0.85)')
        .attr('font-size', Math.min(11, h - 2))
        .attr('font-family', 'monospace')
        .text(truncated);

      if (!isFolder && h > 28) {
        g.append('text')
          .attr('clip-path', `url(#${clipID})`)
          .attr('x', 4).attr('y', 18)
          .attr('fill', 'rgba(255,255,255,0.45)')
          .attr('font-size', 9)
          .attr('font-family', 'monospace')
          .text(formatBytes(d.data.size));
      }
    }
  });
}

// ── Contributor Heatmap ───────────────────────────────────────
function renderHeatmap() {
  const container = document.getElementById('heatmap-panel');
  container.innerHTML = '';

  const contributors = state.contributors;
  if (!contributors || !contributors.length) {
    container.innerHTML = '<div class="empty-state">No contributor data available</div>';
    return;
  }

  const WEEKS = 52;
  const CELL  = 11;
  const GAP   = 2;
  const W     = (CELL + GAP) * WEEKS;

  // Sort by total commits desc, take top 12
  const top = [...contributors]
    .sort((a, b) => b.total - a.total)
    .slice(0, 12);

  const title = document.createElement('div');
  title.className = 'heatmap-title';
  title.textContent = `Top contributors — last 52 weeks`;
  container.appendChild(title);

  // Color scale: 0 → surface; max → accent
  const maxCommits = d3.max(top, (c) => d3.max(c.weeks, (w) => w.c)) || 1;
  const colorScale = d3.scaleSequential()
    .domain([0, maxCommits])
    .interpolator(d3.interpolate('#161b22', '#388bfd'));

  top.forEach((contributor) => {
    const wrap = document.createElement('div');
    wrap.className = 'heatmap-contributor';

    const author = document.createElement('div');
    author.className = 'heatmap-author';
    author.innerHTML = `
      <img class="heatmap-avatar"
           src="${contributor.author?.avatar_url || ''}"
           alt="${contributor.author?.login}"
           loading="lazy" />
      <span class="heatmap-login">${contributor.author?.login || 'unknown'}</span>
      <span class="heatmap-total">${formatNum(contributor.total)} commits</span>`;
    wrap.appendChild(author);

    // Take last WEEKS weeks
    const weeks = contributor.weeks.slice(-WEEKS);
    const H     = CELL;

    const gridWrap = document.createElement('div');
    gridWrap.className = 'heatmap-grid';

    const svg = d3.select(gridWrap)
      .append('svg')
      .attr('width', W)
      .attr('height', H + 4);

    svg.selectAll('rect')
      .data(weeks)
      .join('rect')
      .attr('x', (_, i) => i * (CELL + GAP))
      .attr('y', 0)
      .attr('width', CELL)
      .attr('height', CELL)
      .attr('rx', 2)
      .attr('fill', (d) => colorScale(d.c))
      .attr('stroke', '#0d1117')
      .attr('stroke-width', 0.5)
      .on('mouseover', function (ev, d) {
        const date = new Date(d.w * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        showTip(ev, `Week of ${date}\n${d.c} commit${d.c !== 1 ? 's' : ''}`);
      })
      .on('mouseout', hideTip);

    wrap.appendChild(gridWrap);
    container.appendChild(wrap);
  });
}

// ── Dependency Graph ──────────────────────────────────────────
function renderDepGraph() {
  const container = document.getElementById('deps-panel');
  container.innerHTML = '';

  if (!state.pkg) {
    container.innerHTML = '<div class="deps-empty">No package.json found in this repository</div>';
    return;
  }

  const deps    = Object.keys(state.pkg.dependencies    || {});
  const devDeps = Object.keys(state.pkg.devDependencies || {});

  if (!deps.length && !devDeps.length) {
    container.innerHTML = '<div class="deps-empty">package.json has no dependencies</div>';
    return;
  }

  const pkgName = state.pkg.name || state.repoInfo?.name || 'package';

  // Nodes: root + deps + devDeps
  const nodes = [
    { id: pkgName, kind: 'root' },
    ...deps.map((d) => ({ id: d, kind: 'dep' })),
    ...devDeps.map((d) => ({ id: d, kind: 'devdep' })),
  ];
  const links = [
    ...deps.map((d) => ({ source: pkgName, target: d })),
    ...devDeps.map((d) => ({ source: pkgName, target: d })),
  ];

  const W = container.clientWidth  || 800;
  const H = container.clientHeight || 500;

  const COLOR = { root: '#388bfd', dep: '#3fb950', devdep: '#d29922' };
  const R     = { root: 20,        dep: 9,         devdep: 9 };

  const svg = d3.select(container)
    .append('svg')
    .attr('width', W)
    .attr('height', H)
    .style('display', 'block')
    .call(d3.zoom().scaleExtent([0.3, 3]).on('zoom', (ev) => {
      gAll.attr('transform', ev.transform);
    }));

  const gAll = svg.append('g');

  svg.append('defs').append('marker')
    .attr('id', 'arrow')
    .attr('viewBox', '0 -4 8 8')
    .attr('refX', 14).attr('refY', 0)
    .attr('markerWidth', 6).attr('markerHeight', 6)
    .attr('orient', 'auto')
    .append('path')
    .attr('d', 'M0,-4L8,0L0,4')
    .attr('fill', '#30363d');

  const link = gAll.append('g')
    .selectAll('line')
    .data(links)
    .join('line')
    .attr('stroke', '#30363d')
    .attr('stroke-width', 1)
    .attr('marker-end', 'url(#arrow)');

  const node = gAll.append('g')
    .selectAll('g')
    .data(nodes)
    .join('g')
    .style('cursor', 'pointer')
    .call(
      d3.drag()
        .on('start', (ev, d) => { if (!ev.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
        .on('drag',  (ev, d) => { d.fx = ev.x; d.fy = ev.y; })
        .on('end',   (ev, d) => { if (!ev.active) sim.alphaTarget(0); d.fx = null; d.fy = null; })
    );

  node.append('circle')
    .attr('r', (d) => R[d.kind])
    .attr('fill', (d) => COLOR[d.kind])
    .attr('fill-opacity', (d) => d.kind === 'root' ? 1 : 0.8)
    .attr('stroke', '#0d1117')
    .attr('stroke-width', 1.5)
    .on('mouseover', function (ev, d) {
      d3.select(this).attr('fill-opacity', 1).attr('r', R[d.kind] + 3);
      showTip(ev, d.id + (d.kind === 'devdep' ? '\ndevDependency' : d.kind === 'dep' ? '\ndependency' : '\npackage'));
    })
    .on('mouseout', function (_, d) {
      d3.select(this).attr('fill-opacity', d.kind === 'root' ? 1 : 0.8).attr('r', R[d.kind]);
      hideTip();
    });

  node.append('text')
    .attr('class', 'node-label')
    .attr('x', (d) => d.kind === 'root' ? 0 : R[d.kind] + 3)
    .attr('y', (d) => d.kind === 'root' ? R[d.kind] + 12 : 3)
    .attr('text-anchor', (d) => d.kind === 'root' ? 'middle' : 'start')
    .attr('fill', (d) => d.kind === 'root' ? '#e6edf3' : '#8b949e')
    .attr('font-size', (d) => d.kind === 'root' ? 12 : 10)
    .text((d) => d.id);

  const sim = d3.forceSimulation(nodes)
    .force('link', d3.forceLink(links).id((d) => d.id).distance(120))
    .force('charge', d3.forceManyBody().strength(-200))
    .force('center', d3.forceCenter(W / 2, H / 2))
    .force('collision', d3.forceCollide().radius((d) => R[d.kind] + 16))
    .on('tick', () => {
      link
        .attr('x1', (d) => d.source.x).attr('y1', (d) => d.source.y)
        .attr('x2', (d) => d.target.x).attr('y2', (d) => d.target.y);
      node.attr('transform', (d) => `translate(${d.x},${d.y})`);
    });

  // Legend
  const legend = document.createElement('div');
  legend.className = 'dep-legend';
  [['root', 'Package'], ['dep', 'Dependency'], ['devdep', 'devDependency']].forEach(([kind, label]) => {
    const row = document.createElement('div');
    row.className = 'dep-legend-row';
    row.innerHTML = `<span class="dep-legend-dot" style="background:${COLOR[kind]}"></span><span style="color:#8b949e;font-size:11px">${label}</span>`;
    legend.appendChild(row);
  });
  container.appendChild(legend);
}

// ── Tab switching ─────────────────────────────────────────────
function switchTab(name, skipRender = false) {
  state.activeTab = name;

  document.querySelectorAll('.tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === name);
  });

  document.querySelectorAll('.panel').forEach((p) => {
    p.classList.toggle('hidden', p.id !== `${name}-panel`);
  });

  // Show/hide breadcrumb (only for treemap)
  document.getElementById('breadcrumb').style.display = name === 'treemap' ? '' : 'none';

  if (skipRender) return;
  if (name === 'treemap')  renderTreemap();
  if (name === 'heatmap')  renderHeatmap();
  if (name === 'deps')     renderDepGraph();
}

// ── Events ────────────────────────────────────────────────────
document.getElementById('explore-btn').addEventListener('click', () => explore());

document.getElementById('repo-url').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') explore();
});

document.querySelectorAll('.example-btn').forEach((btn) => {
  btn.addEventListener('click', () => explore(btn.dataset.url));
});

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.getElementById('file-search').addEventListener('input', (e) => {
  state.search = e.target.value.trim();
  if (state.activeTab === 'treemap') {
    state.currentPath = '';
    updateBreadcrumb();
    renderTreemap();
  }
});

// Re-render treemap on window resize
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.activeTab === 'treemap' && state.flatTree) renderTreemap();
    if (state.activeTab === 'deps'    && state.pkg)      renderDepGraph();
  }, 200);
});
