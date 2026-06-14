import type { JobsFile } from "../types/job.js";

/** Escape so embedding inside HTML `<script>` tags is safe. */
export function escapeForHtmlScriptJson(json: string): string {
  return json.replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export function buildStandaloneDashboardHtml(jobsFile: JobsFile): string {
  const payloadJson = escapeForHtmlScriptJson(JSON.stringify(jobsFile));
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Career Intel — Jobs</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0b0f14;
      --panel: #121922;
      --muted: #8aa0b6;
      --text: #e7eef7;
      --accent: #5bc0de;
      --danger: #ff6b6b;
      --border: #223042;
      --row: #0f141b;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, "Apple Color Emoji", "Segoe UI Emoji";
      background: var(--bg);
      color: var(--text);
    }
    header {
      padding: 16px 20px;
      border-bottom: 1px solid var(--border);
      background: linear-gradient(180deg, #0e1520, var(--bg));
      position: sticky;
      top: 0;
      z-index: 2;
    }
    h1 { margin: 0 0 6px; font-size: 18px; letter-spacing: 0.02em; }
    .meta { color: var(--muted); font-size: 12px; }
    .toolbar {
      display: grid;
      grid-template-columns: 1fr 160px 160px 140px;
      gap: 10px;
      margin-top: 12px;
    }
    @media (max-width: 900px) {
      .toolbar { grid-template-columns: 1fr; }
    }
    input, select, button {
      background: var(--panel);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 10px;
      font-size: 13px;
    }
    button { cursor: pointer; }
    button:hover { border-color: #2c3d55; }
    main { padding: 12px 12px 40px; }
    table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      font-size: 13px;
    }
    thead th {
      text-align: left;
      padding: 10px 8px;
      border-bottom: 1px solid var(--border);
      color: var(--muted);
      font-weight: 600;
      position: sticky;
      top: 112px;
      background: #0b0f14;
      z-index: 1;
      user-select: none;
      cursor: pointer;
    }
    tbody td {
      padding: 10px 8px;
      border-bottom: 1px solid #151c27;
      vertical-align: top;
      background: var(--row);
    }
    tbody tr:hover td { background: #111823; }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid var(--border);
      font-size: 12px;
      color: var(--muted);
    }
    .pill.hot {
      border-color: #5a2a2a;
      color: #ffb4b4;
      background: rgba(255, 80, 80, 0.08);
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #3ad29f;
    }
    .pill.hot .dot { background: var(--danger); }
    .snippet { color: var(--muted); max-width: 520px; }
    .right { text-align: right; }
    .nowrap { white-space: nowrap; }
  </style>
</head>
<body>
  <header>
    <h1>Career Intel</h1>
    <div class="meta" id="meta"></div>
    <div class="toolbar">
      <input id="q" type="search" placeholder="Search title, company, location, description…" autocomplete="off" />
      <select id="source">
        <option value="">All sources</option>
      </select>
      <select id="seniority">
        <option value="">All seniority</option>
      </select>
      <button id="reset" type="button">Reset filters</button>
    </div>
  </header>
  <main>
    <table>
      <thead>
        <tr>
          <th data-sort="title">Title</th>
          <th data-sort="company">Company</th>
          <th data-sort="location">Location</th>
          <th data-sort="postedDate">Posted</th>
          <th data-sort="employmentType">Type</th>
          <th data-sort="seniority">Seniority</th>
          <th class="right" data-sort="applicantsCount">Applicants</th>
          <th class="right" data-sort="match.score">Match</th>
          <th>Snippet</th>
        </tr>
      </thead>
      <tbody id="rows"></tbody>
    </table>
  </main>
  <script type="application/json" id="jobs-data">${payloadJson}</script>
  <script>
    const HOT_APPLICANTS = 200;
    const data = JSON.parse(document.getElementById('jobs-data').textContent);
    const meta = document.getElementById('meta');
    meta.textContent = 'Generated: ' + (data.generatedAt || '') + ' · Profiles: ' + (data.profiles || []).join(', ') + ' · Jobs: ' + (data.jobs || []).length;

    const state = {
      q: '',
      source: '',
      seniority: '',
      sortKey: 'postedDate',
      sortDir: 'desc',
    };

    function uniq(arr) {
      return Array.from(new Set(arr.filter(Boolean))).sort();
    }

    function fillSelect(sel, values) {
      const cur = sel.value;
      sel.querySelectorAll('option:not([value=""])').forEach(o => o.remove());
      for (const v of values) {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = v;
        sel.appendChild(o);
      }
      sel.value = values.includes(cur) ? cur : '';
    }

    function scorePath(job, path) {
      const parts = path.split('.');
      let cur = job;
      for (const p of parts) {
        if (cur == null) return null;
        cur = cur[p];
      }
      return cur;
    }

    function cmp(a, b, key) {
      const av = scorePath(a, key);
      const bv = scorePath(b, key);
      const aNull = av === null || av === undefined || av === '';
      const bNull = bv === null || bv === undefined || bv === '';
      if (aNull && bNull) return 0;
      if (aNull) return 1;
      if (bNull) return -1;
      if (typeof av === 'number' && typeof bv === 'number') return av - bv;
      return String(av).localeCompare(String(bv), undefined, { sensitivity: 'base' });
    }

    function render() {
      const jobs = data.jobs || [];
      fillSelect(document.getElementById('source'), uniq(jobs.map(j => j.source)));
      fillSelect(document.getElementById('seniority'), uniq(jobs.map(j => j.seniority)));

      const q = state.q.trim().toLowerCase();
      let rows = jobs.filter(j => {
        if (state.source && j.source !== state.source) return false;
        if (state.seniority && (j.seniority || '') !== state.seniority) return false;
        if (!q) return true;
        const hay = (j.title + ' ' + j.company + ' ' + j.location + ' ' + j.descriptionSnippet).toLowerCase();
        return hay.includes(q);
      });

      rows.sort((a, b) => {
        const d = cmp(a, b, state.sortKey);
        return state.sortDir === 'asc' ? d : -d;
      });

      const tbody = document.getElementById('rows');
      tbody.innerHTML = '';
      for (const j of rows) {
        const tr = document.createElement('tr');
        const applicants = j.applicantsCount;
        const hot = typeof applicants === 'number' && applicants >= HOT_APPLICANTS;
        const match = j.match && typeof j.match.score === 'number' ? String(j.match.score) : '—';
        tr.innerHTML = [
          '<td><a href="' + (j.applyUrl || '#') + '" target="_blank" rel="noopener">' + escapeHtml(j.title) + '</a></td>',
          '<td>' + escapeHtml(j.company) + '</td>',
          '<td class="nowrap">' + escapeHtml(j.location || '') + '</td>',
          '<td class="nowrap">' + escapeHtml(j.postedDate || '') + '</td>',
          '<td class="nowrap">' + escapeHtml(j.employmentType || '') + '</td>',
          '<td class="nowrap">' + escapeHtml(j.seniority || '') + '</td>',
          '<td class="right nowrap">' + applicantsPill(applicants, hot) + '</td>',
          '<td class="right nowrap">' + escapeHtml(match) + '</td>',
          '<td class="snippet">' + escapeHtml((j.descriptionSnippet || '').slice(0, 220)) + '</td>',
        ].join('');
        tbody.appendChild(tr);
      }
    }

    function applicantsPill(n, hot) {
      if (n === null || n === undefined) {
        return '<span class="pill"><span class="dot"></span>n/a</span>';
      }
      const cls = hot ? 'pill hot' : 'pill';
      return '<span class="' + cls + '"><span class="dot"></span>' + escapeHtml(String(n)) + '</span>';
    }

    function escapeHtml(s) {
      return String(s)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
    }

    document.getElementById('q').addEventListener('input', (e) => {
      state.q = e.target.value;
      render();
    });
    document.getElementById('source').addEventListener('change', (e) => {
      state.source = e.target.value;
      render();
    });
    document.getElementById('seniority').addEventListener('change', (e) => {
      state.seniority = e.target.value;
      render();
    });
    document.getElementById('reset').addEventListener('click', () => {
      state.q = '';
      state.source = '';
      state.seniority = '';
      state.sortKey = 'postedDate';
      state.sortDir = 'desc';
      document.getElementById('q').value = '';
      document.getElementById('source').value = '';
      document.getElementById('seniority').value = '';
      render();
    });

    document.querySelectorAll('thead th[data-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.getAttribute('data-sort');
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortKey = key;
          state.sortDir = key === 'title' || key === 'company' || key === 'location' ? 'asc' : 'desc';
        }
        render();
      });
    });

    render();
  </script>
</body>
</html>
`;
}
