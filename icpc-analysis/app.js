(function () {
  const DATA = window.ICPC_DATA;
  const C = window.ICPCCharts;

  const FOREIGN_UNIVS = new Set([
    "Shanghai Jiao Tong University",
    "Fudan University",
    "National Taiwan University",
    "Institute of Engineering, Tribhuvan University",
    "Butwal Multiple Campus",
    "Nepathya College",
    "Banaras Hindu University",
    "Jadavpur University, Kolkata",
    "The LNM Institute of Information Technology",
    "University of Central Lancashire",
  ]);

  const UNIV_COLORS = {
    "Bangladesh University of Engineering and Technology": "#60a5fa",
    "University of Dhaka": "#34d399",
    "Shahjalal University of Science and Technology": "#f59e0b",
    "Rajshahi University of Engineering & Technology": "#f87171",
    "Jahangirnagar University": "#a78bfa",
    "Islamic University of Technology": "#ec4899",
    "BRAC University": "#14b8a6",
    "North South University": "#eab308",
    "Chittagong University of Engineering & Technology": "#fb923c",
    "Khulna University of Engineering and Technology": "#38bdf8",
    "Comilla University": "#84cc16",
    "Daffodil International University": "#06b6d4",
  };

  function hashColor(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return `hsl(${h % 360}, 65%, 62%)`;
  }
  const colorOf = (inst) => UNIV_COLORS[inst] || hashColor(inst);
  const shortOf = (inst) => DATA.inst_short[inst] || inst;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  const state = {
    tab: "rankings",
    excludeTesting: true,
    rankBasis: "team", // "team" (default) or "univ"
    univSortKey: "wins",
    univSortDir: "desc",
    univSearch: "",
    univMinYears: 1,
    trajSelected: [
      "Bangladesh University of Engineering and Technology",
      "University of Dhaka",
      "Shahjalal University of Science and Technology",
      "Rajshahi University of Engineering & Technology",
      "Islamic University of Technology",
      "BRAC University",
    ],
    trajScale: "top25",
    h2hA: "Bangladesh University of Engineering and Technology",
    h2hB: "Shahjalal University of Science and Technology",
    stYear: "2026",
    stSearch: "",
    stUniv: "",
    stRankMax: 0,
    stSortKey: "rank",
    stSortDir: "asc",
    stPage: 1,
    stPageSize: 50,
  };

  function getContests() {
    return DATA.contests.map((c) => {
      const rows = c.standings.filter((r) => !r.testing);
      // Compute each university's rank in this contest (by its best team's rank)
      const univOrder = new Map();
      const univTeamIdx = new Map();
      rows.forEach((r) => {
        if (!univOrder.has(r.inst)) univOrder.set(r.inst, univOrder.size + 1);
        const cnt = (univTeamIdx.get(r.inst) || 0) + 1;
        univTeamIdx.set(r.inst, cnt);
        r.univRank = univOrder.get(r.inst);
        r.univTeamNo = cnt;
      });
      const solvedArr = rows.map((r) => r.solved).sort((a, b) => a - b);
      return {
        ...c,
        rows,
        teamCount: rows.length,
        univCount: univOrder.size,
        maxSolved: solvedArr.length ? solvedArr[solvedArr.length - 1] : 0,
        avgSolved: rows.length ? rows.reduce((a, b) => a + b.solved, 0) / rows.length : 0,
      };
    });
  }

  function computeUnivStats(contests) {
    const map = new Map();
    const ensure = (name) => {
      if (!map.has(name)) {
        map.set(name, {
          name, short: shortOf(name),
          wins: 0, top3: 0, top10: 0,
          teams: 0, bestRank: Infinity, bestYear: null,
          years: {}, entries: [], power: 0,
        });
      }
      return map.get(name);
    };

    contests.forEach((c) => {
      const byUniv = new Map();
      c.rows.forEach((r) => {
        if (FOREIGN_UNIVS.has(r.inst)) return;
        const u = ensure(r.inst);
        u.teams++;
        u.entries.push({ year: c.year, ...r, fieldSize: c.teamCount, univCount: c.univCount });
        if (!byUniv.has(r.inst) || r.univRank < byUniv.get(r.inst).univRank) {
          byUniv.set(r.inst, r);
        }
      });

      byUniv.forEach((best, inst) => {
        const u = ensure(inst);
        const ur = state.rankBasis === "univ" ? best.univRank : best.rank;
        if (ur === 1) u.wins++;
        if (ur <= 3) u.top3++;
        if (ur <= 10) u.top10++;
        if (ur < u.bestRank) { u.bestRank = ur; u.bestYear = c.year; }
        u.years[c.year] = { rank: ur, univRank: best.univRank, teamRank: best.rank, team: best.team, solved: best.solved, penalty: best.penalty, fieldSize: c.teamCount, univCount: c.univCount };
        const pts = Math.max(0, 100 - (ur - 1) * 1.4) + (ur === 1 ? 40 : ur <= 3 ? 25 : ur <= 10 ? 12 : ur <= 20 ? 5 : 0);
        u.power += pts;
      });
    });

    const list = Array.from(map.values()).map((u) => {
      const yrVals = Object.values(u.years);
      u.yearsCount = yrVals.length;
      u.avgBestRank = yrVals.length ? yrVals.reduce((a, b) => a + b.rank, 0) / yrVals.length : Infinity;
      u.power = Math.round(u.power);
      return u;
    });

    list.sort((a, b) => b.power - a.power || b.wins - a.wins || b.top3 - a.top3 || b.top10 - a.top10 || a.bestRank - b.bestRank);
    list.forEach((u, i) => { u.powerRank = i + 1; });
    return { map, list };
  }

  function rankBadge(r) {
    if (r === 1) return `<span class="rank-badge rank-1">1</span>`;
    if (r === 2) return `<span class="rank-badge rank-2">2</span>`;
    if (r === 3) return `<span class="rank-badge rank-3">3</span>`;
    if (r <= 10) return `<span class="rank-badge rank-top10">${r}</span>`;
    return `<span class="rank-badge rank-plain">${r}</span>`;
  }

  function univPill(inst, clickable = true) {
    const html = `<span class="univ-pill"><i class="univ-swatch" style="background:${colorOf(inst)}"></i>${esc(shortOf(inst))}</span>`;
    if (!clickable) return html;
    return `<button class="univ-link" data-open-univ="${esc(inst)}" title="${esc(inst)}">${html}</button>`;
  }

  function downloadCsv(headers, rows, filename) {
    const escapeCell = (v) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.join(","), ...rows.map((r) => r.map(escapeCell).join(","))];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  // ---------------- TAB 1: UNIVERSITY RANKINGS ----------------
  function renderRankingsTab(contests, univStats) {
    const totalEntries = contests.reduce((a, c) => a + c.teamCount, 0);
    const latest = contests[contests.length - 1];
    const champLatest = latest.rows[0];
    const topUniv = [...univStats.list].sort((a, b) => b.wins - a.wins || b.top3 - a.top3 || b.top10 - a.top10)[0];

    document.getElementById("kpiGrid").innerHTML = [
      { label: "Universities", value: univStats.list.length, sub: `Across ${contests.length} contests (2014–2026)` },
      { label: "Most Titles", value: `${topUniv.short} (${topUniv.wins})`, sub: `${topUniv.top3} podiums · ${topUniv.top10} top-10s` },
      { label: "2026 Champion", value: champLatest.team, sub: `${shortOf(champLatest.inst)} · ${champLatest.solved} solved (${champLatest.penalty} pen)` },
      { label: "Total Team Entries", value: totalEntries.toLocaleString(), sub: `Latest: ${latest.teamCount} teams (${latest.year})` },
    ].map((k) => `
      <div class="kpi-card">
        <div class="kpi-label">${esc(k.label)}</div>
        <div class="kpi-value" style="${String(k.value).length > 12 ? "font-size:1.25rem;" : ""}">${esc(k.value)}</div>
        <div class="kpi-sub">${esc(k.sub)}</div>
      </div>
    `).join("");

    renderUnivLeaderboard(univStats.list);
    renderTrajectory(contests, univStats);
  }

  function renderUnivLeaderboard(list) {
    const q = state.univSearch.trim().toLowerCase();
    const minY = Number(state.univMinYears);
    let filtered = list.filter((u) => {
      if (u.yearsCount < minY) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.short.toLowerCase().includes(q)) return false;
      return true;
    });

    const k = state.univSortKey;
    const dir = state.univSortDir === "asc" ? 1 : -1;
    filtered.sort((a, b) => {
      const va = a[k], vb = b[k];
      if (k === "name") return dir * va.localeCompare(vb);
      if (va === vb) return a.powerRank - b.powerRank;
      return dir * (va - vb);
    });

    const table = document.getElementById("univLeaderboardTable");
    table.querySelectorAll("th[data-sort]").forEach((th) => {
      th.classList.remove("sort-asc", "sort-desc");
      if (th.dataset.sort === k) th.classList.add(state.univSortDir === "asc" ? "sort-asc" : "sort-desc");
    });

    table.querySelector("tbody").innerHTML = filtered.map((u, idx) => `
      <tr class="clickable" data-open-univ="${esc(u.name)}">
        <td class="num" style="color:var(--text-dim)">${idx + 1}</td>
        <td>
          <strong>${univPill(u.name, false)}</strong>
          <span class="univ-sub">${esc(u.name)}</span>
        </td>
        <td class="num">${u.wins ? `<strong style="color:var(--gold)">${u.wins}</strong>` : "—"}</td>
        <td class="num">${u.top3 || "—"}</td>
        <td class="num">${u.top10 || "—"}</td>
        <td class="num">#${u.bestRank} <span style="color:var(--text-dim);font-size:0.75rem">'${String(u.bestYear).slice(2)}</span></td>
        <td class="num">${u.avgBestRank.toFixed(1)}</td>
        <td class="num">${u.teams}</td>
        <td class="num">${u.yearsCount}</td>
      </tr>
    `).join("") || `<tr><td colspan="9" style="text-align:center;color:var(--text-dim);padding:28px">No universities match your filter.</td></tr>`;
  }

  function renderTrajectory(contests, univStats) {
    const addSel = document.getElementById("trajAddSelect");
    if (addSel.options.length <= 1) {
      [...univStats.list].sort((a, b) => a.short.localeCompare(b.short)).forEach((u) => {
        const o = document.createElement("option");
        o.value = u.name;
        o.textContent = `${u.short} — ${u.name}`;
        addSel.appendChild(o);
      });
    }

    const chipBar = document.getElementById("trajChips");
    chipBar.innerHTML = state.trajSelected.map((inst) => `
      <span class="chip active" style="--chip-color:${colorOf(inst)}">
        <i class="univ-swatch" style="background:${colorOf(inst)}"></i>
        <span>${esc(shortOf(inst))}</span>
        <button data-rm-traj="${esc(inst)}" style="background:none;border:0;color:inherit;cursor:pointer;padding:0;opacity:0.7" aria-label="Remove">✕</button>
      </span>
    `).join("");
    chipBar.querySelectorAll("[data-rm-traj]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.trajSelected = state.trajSelected.filter((x) => x !== btn.dataset.rmTraj);
        renderTrajectory(contests, univStats);
      });
    });

    const years = contests.map((c) => c.year);
    const scaleMax = state.trajScale === "top25" ? 25 : state.trajScale === "top60" ? 60 : Math.max(...contests.map((c) => c.teamCount));
    const series = state.trajSelected.map((inst) => {
      const u = univStats.map.get(inst);
      return {
        name: inst,
        shortName: shortOf(inst),
        color: colorOf(inst),
        values: years.map((yr) => (u && u.years[yr] ? u.years[yr].rank : null)),
      };
    });

    const trajTitle = document.getElementById("trajTitle");
    if (trajTitle) {
      trajTitle.textContent = state.rankBasis === "univ"
        ? "Top Universities Trajectory — Best University Rank"
        : "Top Universities Trajectory — Best Team Rank";
    }
    C.renderMultiLineChart(document.getElementById("chartTrajectory"), {
      width: 960,
      height: 340,
      pad: { top: 20, right: 64, bottom: 38, left: 48 },
      labels: years,
      invertY: true,
      yMin: 1,
      yMax: scaleMax,
      yTicks: 6,
      yAxisLabel: "University Rank",
      yFmt: (v) => `#${Math.round(v)}`,
      endLabels: true,
      series,
      tooltip: (s, i, v, yr) => {
        const info = univStats.map.get(s.name)?.years[yr];
        return `<div class="tt-title">${esc(s.shortName)} · ${yr}</div>
          <div class="tt-row"><span class="tt-k">Univ Rank</span><span class="tt-v">#${info.rank} / ${info.univCount}</span></div>
          <div class="tt-row"><span class="tt-k">Team Rank</span><span class="tt-v">#${info.teamRank} (${esc(info.team)})</span></div>
          <div class="tt-row"><span class="tt-k">Solved</span><span class="tt-v">${info.solved}</span></div>`;
      },
      onPointClick: (s) => openUnivModal(s.name),
    });
  }

  // ---------------- TAB 2: STANDINGS EXPLORER ----------------
  function getFilteredStandings(contests) {
    let rows = [];
    const targetYears = state.stYear === "all" ? contests : contests.filter((c) => String(c.year) === state.stYear);
    targetYears.forEach((c) => {
      c.rows.forEach((r) => {
        rows.push({ ...r, year: c.year, source: c.source, short: shortOf(r.inst) });
      });
    });

    const q = state.stSearch.trim().toLowerCase();
    rows = rows.filter((r) => {
      if (state.stUniv && r.inst !== state.stUniv) return false;
      if (state.stRankMax > 0 && r.rank > state.stRankMax) return false;
      if (q && !`${r.team} ${r.inst} ${r.short} ${r.year}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const k = state.stSortKey;
    const dir = state.stSortDir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      if (k === "team" || k === "inst") return dir * a[k].localeCompare(b[k]);
      const va = a[k] ?? (dir === 1 ? Infinity : -Infinity);
      const vb = b[k] ?? (dir === 1 ? Infinity : -Infinity);
      if (va === vb) return a.year === b.year ? a.pos - b.pos : b.year - a.year;
      return dir * (va - vb);
    });
    return rows;
  }

  function renderProblemCell(p) {
    if (!p) return `<span class="pcell pcell-empty">·</span>`;
    if (p.s) {
      const cls = p.f ? "pcell-fts" : "pcell-ac";
      return `<span class="pcell ${cls}" title="${p.f ? "First to solve · " : ""}Attempt ${p.a} at ${p.t}m"><strong>+${p.a > 1 ? p.a - 1 : ""}</strong><span>${p.t}</span></span>`;
    }
    if (p.a > 0) return `<span class="pcell pcell-wa"><span>−${p.a}</span></span>`;
    return `<span class="pcell pcell-empty">·</span>`;
  }

  function renderStandingsTab(contests, univStats) {
    const yrSel = document.getElementById("stYearSelect");
    if (yrSel.options.length <= 1) {
      contests.slice().reverse().forEach((c) => {
        const o = document.createElement("option");
        o.value = String(c.year);
        o.textContent = `${c.year} (${c.teamCount} teams · ${c.host})`;
        yrSel.appendChild(o);
      });
    }
    yrSel.value = state.stYear;

    const uSel = document.getElementById("stUnivSelect");
    if (uSel.options.length <= 1) {
      [...univStats.list].sort((a, b) => a.short.localeCompare(b.short)).forEach((u) => {
        const o = document.createElement("option");
        o.value = u.name;
        o.textContent = `${u.short} — ${u.name}`;
        uSel.appendChild(o);
      });
    }

    const filtered = getFilteredStandings(contests);
    const is2026 = state.stYear === "2026";
    const contest26 = contests.find((c) => c.year === 2026);
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.stPageSize));
    if (state.stPage > totalPages) state.stPage = totalPages;
    const start = (state.stPage - 1) * state.stPageSize;
    const pageRows = filtered.slice(start, start + state.stPageSize);

    const activeContest = state.stYear !== "all" ? contests.find((c) => String(c.year) === state.stYear) : null;
    document.getElementById("standingsTitle").textContent = activeContest ? activeContest.title : "All Years Combined (2014–2026)";
    document.getElementById("standingsSubtitle").textContent = activeContest
      ? `${activeContest.source} · Host: ${activeContest.host} · ${activeContest.date}`
      : "Filter across all 11 regional contests";

    document.getElementById("stMeta").innerHTML = `Showing <strong>${filtered.length ? start + 1 : 0}–${Math.min(start + state.stPageSize, filtered.length)}</strong> of <strong>${filtered.length.toLocaleString()}</strong> entries`;

    const head = document.getElementById("standingsHead");
    const probHeaders = is2026 && contest26?.problems
      ? contest26.problems.map((p) => `<th class="prob-col" title="${p.solved}/${p.attempts} AC">${p.letter}</th>`).join("")
      : "";

    head.innerHTML = `
      <tr>
        ${state.stYear === "all" ? `<th data-st-sort="year" class="num">Year</th>` : ""}
        <th data-st-sort="rank" class="num">Rank</th>
        <th data-st-sort="univRank" class="num" title="University rank in that contest (by best team)">Univ #</th>
        <th data-st-sort="team">Team</th>
        <th data-st-sort="inst">University</th>
        <th data-st-sort="solved" class="num">Solved</th>
        <th data-st-sort="penalty" class="num">Penalty</th>
        ${probHeaders}
      </tr>
    `;

    head.querySelectorAll("th[data-st-sort]").forEach((th) => {
      th.classList.remove("sort-asc", "sort-desc");
      if (th.dataset.stSort === state.stSortKey) th.classList.add(state.stSortDir === "asc" ? "sort-asc" : "sort-desc");
      th.addEventListener("click", () => {
        const key = th.dataset.stSort;
        if (state.stSortKey === key) state.stSortDir = state.stSortDir === "asc" ? "desc" : "asc";
        else { state.stSortKey = key; state.stSortDir = (key === "solved" || key === "year") ? "desc" : "asc"; }
        state.stPage = 1;
        renderStandingsTab(contests, univStats);
      });
    });

    const table = document.getElementById("standingsTable");
    table.classList.toggle("scoreboard-table", is2026);
    document.getElementById("standingsBody").innerHTML = pageRows.map((r) => `
      <tr class="${r.testing ? "row-testing" : ""}">
        ${state.stYear === "all" ? `<td class="num"><strong>${r.year}</strong></td>` : ""}
        <td class="num">${rankBadge(r.rank)}</td>
        <td class="num">${rankBadge(r.univRank)}</td>
        <td><strong>${esc(r.team)}</strong>${r.testing ? `<span class="tag-testing">test</span>` : ""}</td>
        <td>${univPill(r.inst, true)}<span class="univ-sub">${esc(r.inst)}</span></td>
        <td class="num"><strong style="color:var(--ok)">${r.solved}</strong></td>
        <td class="num">${r.penalty !== null && r.penalty !== undefined ? r.penalty : "—"}</td>
        ${is2026 && r.problems ? r.problems.map((p) => `<td class="prob-col">${renderProblemCell(p)}</td>`).join("") : ""}
      </tr>
    `).join("") || `<tr><td colspan="20" style="text-align:center;color:var(--text-dim);padding:28px">No entries match your filters.</td></tr>`;

    const pag = document.getElementById("stPagination");
    if (totalPages <= 1) { pag.innerHTML = ""; return; }
    let btns = `<button class="page-btn" data-pg="${state.stPage - 1}" ${state.stPage === 1 ? "disabled" : ""}>← Prev</button>`;
    const pages = [];
    for (let p = 1; p <= totalPages; p++) {
      if (p === 1 || p === totalPages || Math.abs(p - state.stPage) <= 1) pages.push(p);
      else if (pages[pages.length - 1] !== "...") pages.push("...");
    }
    pages.forEach((p) => {
      if (p === "...") btns += `<span style="padding:0 4px">…</span>`;
      else btns += `<button class="page-btn ${p === state.stPage ? "active" : ""}" data-pg="${p}">${p}</button>`;
    });
    btns += `<button class="page-btn" data-pg="${state.stPage + 1}" ${state.stPage === totalPages ? "disabled" : ""}>Next →</button>`;
    pag.innerHTML = `<span>Page ${state.stPage} of ${totalPages}</span><div class="page-btns">${btns}</div>`;
    pag.querySelectorAll("[data-pg]").forEach((b) => {
      b.addEventListener("click", () => {
        state.stPage = Number(b.dataset.pg);
        renderStandingsTab(contests, univStats);
      });
    });
  }

  // ---------------- TAB 3: TRENDS & H2H ----------------
  function renderTrendsTab(contests, univStats) {
    const strip = document.getElementById("championsStrip");
    strip.innerHTML = contests.map((c) => {
      const w = c.rows[0];
      return `
        <button class="champ-card" data-jump-year="${c.year}">
          <div class="champ-top">
            <span class="champ-year">${c.year}</span>
            <span class="champ-solved">${w.solved} AC</span>
          </div>
          <div class="champ-team" title="${esc(w.team)}">${esc(w.team)}</div>
          <div class="champ-meta">
            <span>${univPill(w.inst, false)}</span>
            <span>${c.teamCount}t · ${esc(c.host)}</span>
          </div>
        </button>
      `;
    }).join("");
    strip.querySelectorAll("[data-jump-year]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.stYear = btn.dataset.jumpYear;
        state.stPage = 1;
        switchTab("standings");
      });
    });

    const years = contests.map((c) => c.year);
    C.renderMultiLineChart(document.getElementById("chartGrowth"), {
      labels: years, yMin: 0, yMax: 340, yTicks: 5,
      series: [
        { name: "Teams", color: "#60a5fa", area: true, values: contests.map((c) => c.teamCount) },
        { name: "Universities", color: "#a78bfa", area: true, values: contests.map((c) => c.univCount) },
      ],
    });

    C.renderMultiLineChart(document.getElementById("chartDifficulty"), {
      labels: years, yMin: 0, yMax: 11, yTicks: 5,
      series: [
        { name: "Max Solved", color: "#eab308", values: contests.map((c) => c.maxSolved) },
        { name: "Avg Solved", color: "#34d399", area: true, values: contests.map((c) => Number(c.avgSolved.toFixed(2))) },
      ],
    });

    const h2hA = document.getElementById("h2hA");
    const h2hB = document.getElementById("h2hB");
    if (h2hA.options.length === 0) {
      [...univStats.list].sort((a, b) => a.short.localeCompare(b.short)).forEach((u) => {
        const o1 = document.createElement("option");
        o1.value = u.name;
        o1.textContent = `${u.short} — ${u.name}`;
        h2hA.appendChild(o1);
        h2hB.appendChild(o1.cloneNode(true));
      });
      h2hA.value = state.h2hA;
      h2hB.value = state.h2hB;
    }
    renderH2H(contests, univStats);
  }

  function renderH2H(contests, univStats) {
    const selA = document.getElementById("h2hA");
    const selB = document.getElementById("h2hB");
    const keyA = (selA && selA.value) || state.h2hA;
    const keyB = (selB && selB.value) || state.h2hB;
    const a = univStats.map.get(keyA) || univStats.list[0];
    const b = univStats.map.get(keyB) || univStats.list[1];
    if (!a || !b) return;
    state.h2hA = a.name;
    state.h2hB = b.name;
    if (selA && selA.value !== a.name) selA.value = a.name;
    if (selB && selB.value !== b.name) selB.value = b.name;
    const cA = colorOf(a.name), cB = colorOf(b.name);
    let winA = 0, winB = 0, ties = 0;

    const rowsHtml = contests.map((c) => {
      const ya = a.years[c.year], yb = b.years[c.year];
      let winner = "—";
      if (ya && yb) {
        if (ya.rank < yb.rank) { winA++; winner = `<strong style="color:${cA}">${esc(a.short)}</strong> (+${yb.rank - ya.rank})`; }
        else if (yb.rank < ya.rank) { winB++; winner = `<strong style="color:${cB}">${esc(b.short)}</strong> (+${ya.rank - yb.rank})`; }
        else { ties++; winner = "Tie"; }
      } else if (ya) winner = `<span style="color:${cA}">${esc(a.short)} only</span>`;
      else if (yb) winner = `<span style="color:${cB}">${esc(b.short)} only</span>`;

      return `
        <tr>
          <td><strong>${c.year}</strong></td>
          <td>${ya ? `${rankBadge(ya.rank)} <strong>${esc(ya.team)}</strong> <span style="color:var(--text-dim)">(Team #${ya.teamRank} · ${ya.solved} AC)</span>` : `<span style="color:var(--text-dim)">Did not attend</span>`}</td>
          <td>${yb ? `${rankBadge(yb.rank)} <strong>${esc(yb.team)}</strong> <span style="color:var(--text-dim)">(Team #${yb.teamRank} · ${yb.solved} AC)</span>` : `<span style="color:var(--text-dim)">Did not attend</span>`}</td>
          <td>${winner}</td>
        </tr>
      `;
    }).join("");

    document.getElementById("h2hSummary").innerHTML = `
      <div class="h2h-side">
        <h3 style="color:${cA}">${esc(a.short)}</h3>
        <div class="h2h-stats">
          <span>Titles: <strong>${a.wins}</strong></span>
          <span>Top 3: <strong>${a.top3}</strong></span>
          <span>Best: <strong>#${a.bestRank} ('${String(a.bestYear).slice(2)})</strong></span>
          <span>Avg Best: <strong>#${a.avgBestRank.toFixed(1)}</strong></span>
        </div>
      </div>
      <div class="h2h-score">
        <div class="big"><span style="color:${cA}">${winA}</span> – <span style="color:${cB}">${winB}</span></div>
        <div class="lbl">Direct H2H (${winA + winB + ties} yrs)</div>
      </div>
      <div class="h2h-side right">
        <h3 style="color:${cB}">${esc(b.short)}</h3>
        <div class="h2h-stats">
          <span>Titles: <strong>${b.wins}</strong></span>
          <span>Top 3: <strong>${b.top3}</strong></span>
          <span>Best: <strong>#${b.bestRank} ('${String(b.bestYear).slice(2)})</strong></span>
          <span>Avg Best: <strong>#${b.avgBestRank.toFixed(1)}</strong></span>
        </div>
      </div>
    `;
    document.getElementById("h2hColA").textContent = a.short;
    document.getElementById("h2hColB").textContent = b.short;
    document.querySelector("#h2hTable tbody").innerHTML = rowsHtml;
  }

  // ---------------- MODAL ----------------
  function openUnivModal(inst) {
    const contests = getContests();
    const { map } = computeUnivStats(contests);
    const u = map.get(inst);
    if (!u) return;

    const basisLabel = state.rankBasis === "univ" ? "Best Univ Rank" : "Best Team Rank";
    document.getElementById("univModalTitle").textContent = `${u.short} — ${u.name}`;
    document.getElementById("univModalSub").textContent = `${u.yearsCount} contests · ${u.teams} team appearances · Chart showing ${basisLabel}`;
    document.getElementById("univModalKpis").innerHTML = [
      { l: "Titles", v: u.wins },
      { l: "Top 3", v: u.top3 },
      { l: "Top 10", v: u.top10 },
      { l: basisLabel, v: `#${u.bestRank} (${u.bestYear})` },
      { l: "Avg Best", v: `#${u.avgBestRank.toFixed(1)}` },
    ].map((k) => `
      <div class="kpi-card" style="padding:12px 14px">
        <div class="kpi-label">${k.l}</div>
        <div class="kpi-value" style="font-size:1.25rem">${k.v}</div>
      </div>
    `).join("");

    const years = contests.map((c) => c.year);
    const maxR = Math.max(15, ...years.map((y) => u.years[y]?.rank || 0));
    C.renderMultiLineChart(document.getElementById("univModalChart"), {
      width: 780, height: 210, labels: years, invertY: true, yMin: 1, yMax: Math.ceil(maxR / 5) * 5,
      yFmt: (v) => `#${Math.round(v)}`,
      series: [{ name: u.short, color: colorOf(u.name), area: true, values: years.map((y) => u.years[y]?.rank ?? null) }],
    });

    const sortedEntries = [...u.entries].sort((a, b) => b.year - a.year || a.rank - b.rank);
    document.querySelector("#univModalTable tbody").innerHTML = sortedEntries.map((e) => `
      <tr>
        <td><strong>${e.year}</strong></td>
        <td class="num">${rankBadge(e.rank)}</td>
        <td class="num">${rankBadge(e.univRank)}</td>
        <td><strong>${esc(e.team)}</strong></td>
        <td class="num">${e.solved}</td>
        <td class="num">${e.penalty !== null && e.penalty !== undefined ? e.penalty : "—"}</td>
      </tr>
    `).join("");

    document.getElementById("univModal").hidden = false;
  }

  // ---------------- NAVIGATION ----------------
  function renderActiveTab() {
    const contests = getContests();
    const univStats = computeUnivStats(contests);
    if (state.tab === "rankings") renderRankingsTab(contests, univStats);
    else if (state.tab === "standings") renderStandingsTab(contests, univStats);
    else if (state.tab === "trends") renderTrendsTab(contests, univStats);
  }

  function switchTab(tab) {
    state.tab = tab;
    document.querySelectorAll(".tab-btn").forEach((b) => {
      const active = b.dataset.tab === tab;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${tab}`));
    C.hideTip();
    renderActiveTab();
  }

  document.querySelectorAll(".tab-btn").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
  document.getElementById("themeToggle").addEventListener("click", () => {
    document.documentElement.dataset.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    renderActiveTab();
  });

  document.querySelectorAll(".rank-basis-toggle .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.rankBasis = btn.dataset.basis;
      document.querySelectorAll(".rank-basis-toggle .seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.basis === state.rankBasis);
      });
      renderActiveTab();
    });
  });
  document.getElementById("univTableSearch").addEventListener("input", (e) => { state.univSearch = e.target.value; renderUnivLeaderboard(computeUnivStats(getContests()).list); });
  document.getElementById("univMinYears").addEventListener("change", (e) => { state.univMinYears = Number(e.target.value); renderUnivLeaderboard(computeUnivStats(getContests()).list); });
  document.querySelectorAll("#univLeaderboardTable th[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const k = th.dataset.sort;
      if (state.univSortKey === k) state.univSortDir = state.univSortDir === "asc" ? "desc" : "asc";
      else { state.univSortKey = k; state.univSortDir = (k === "powerRank" || k === "bestRank" || k === "avgBestRank" || k === "name") ? "asc" : "desc"; }
      renderUnivLeaderboard(computeUnivStats(getContests()).list);
    });
  });

  document.getElementById("trajAddSelect").addEventListener("change", (e) => {
    if (e.target.value && !state.trajSelected.includes(e.target.value)) {
      state.trajSelected.push(e.target.value);
      renderTrajectory(getContests(), computeUnivStats(getContests()));
    }
    e.target.value = "";
  });
  document.getElementById("trajScaleSelect").addEventListener("change", (e) => { state.trajScale = e.target.value; renderTrajectory(getContests(), computeUnivStats(getContests())); });
  function exportSvgAsPng(svgSelector, title, filename) {
    const svg = document.querySelector(svgSelector);
    if (!svg) return;
    const isLight = document.documentElement.dataset.theme === "light";
    const bg = isLight ? "#ffffff" : "#111419";
    const fg = isLight ? "#111827" : "#e8eaed";
    const muted = isLight ? "#4b5563" : "#9aa0a6";

    const clone = svg.cloneNode(true);
    clone.querySelectorAll(".axis-text").forEach((t) => {
      if (!t.getAttribute("fill")) t.setAttribute("fill", muted);
      t.setAttribute("font-family", "Inter, -apple-system, sans-serif");
      t.setAttribute("font-size", "11px");
    });
    clone.querySelectorAll(".axis-label").forEach((t) => {
      if (!t.getAttribute("fill")) t.setAttribute("fill", muted);
      t.setAttribute("font-family", "Inter, -apple-system, sans-serif");
      t.setAttribute("font-size", "11px");
      t.setAttribute("font-weight", "600");
    });
    clone.querySelectorAll(".grid-line").forEach((l) => {
      l.setAttribute("stroke", isLight ? "#e5e7eb" : "rgba(255,255,255,0.08)");
      l.setAttribute("stroke-width", "1");
    });
    const svgStr = new XMLSerializer().serializeToString(clone)
      .replace(/var\(--text-dim\)/g, muted)
      .replace(/var\(--text-muted\)/g, muted)
      .replace(/var\(--text\)/g, fg)
      .replace(/var\(--grid-line\)/g, isLight ? "#e5e7eb" : "rgba(255,255,255,0.08)")
      .replace(/var\(--card-solid\)/g, bg);

    const vb = svg.viewBox.baseVal;
    const w = vb.width || 960;
    const h = vb.height || 340;
    const padTop = 52;
    const padBot = 28;
    const scale = 2;

    const canvas = document.createElement("canvas");
    canvas.width = w * scale;
    canvas.height = (h + padTop + padBot) * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h + padTop + padBot);

    ctx.fillStyle = fg;
    ctx.font = "bold 16px Inter, -apple-system, sans-serif";
    ctx.fillText(title, 24, 28);

    ctx.fillStyle = muted;
    ctx.font = "11px Inter, -apple-system, sans-serif";
    ctx.fillText("emrul.ch/icpc-analysis · Generated by Md. Emrul Chowdhury", 24, h + padTop + 16);

    const img = new Image();
    const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      ctx.drawImage(img, 0, padTop, w, h);
      URL.revokeObjectURL(url);
      const a = document.createElement("a");
      a.download = filename;
      a.href = canvas.toDataURL("image/png");
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
    img.src = url;
  }

  document.getElementById("downloadTrajBtn").addEventListener("click", () => {
    const basisLabel = state.rankBasis === "univ" ? "Best University Rank" : "Best Team Rank";
    exportSvgAsPng(
      "#chartTrajectory svg",
      `ICPC Asia Dhaka Regional — ${basisLabel} Trajectory (2010–2026)`,
      `icpc-dhaka-${state.rankBasis}-trajectory.png`
    );
  });

  document.getElementById("downloadUnivModalBtn").addEventListener("click", () => {
    const title = document.getElementById("univModalTitle").textContent || "University";
    const basisLabel = state.rankBasis === "univ" ? "Best University Rank" : "Best Team Rank";
    const slug = title.split("—")[0].trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
    exportSvgAsPng(
      "#univModalChart svg",
      `${title} — ${basisLabel} (2010–2026)`,
      `icpc-dhaka-${slug}-${state.rankBasis}.png`
    );
  });
  document.getElementById("h2hA").addEventListener("change", (e) => { state.h2hA = e.target.value; renderH2H(getContests(), computeUnivStats(getContests())); });
  document.getElementById("h2hB").addEventListener("change", (e) => { state.h2hB = e.target.value; renderH2H(getContests(), computeUnivStats(getContests())); });

  const rerenderStandings = () => { state.stPage = 1; renderStandingsTab(getContests(), computeUnivStats(getContests())); };
  document.getElementById("stYearSelect").addEventListener("change", (e) => { state.stYear = e.target.value; rerenderStandings(); });
  document.getElementById("stSearch").addEventListener("input", (e) => { state.stSearch = e.target.value; rerenderStandings(); });
  document.getElementById("stUnivSelect").addEventListener("change", (e) => { state.stUniv = e.target.value; rerenderStandings(); });
  document.getElementById("stRankSelect").addEventListener("change", (e) => { state.stRankMax = Number(e.target.value); rerenderStandings(); });

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-open-univ]");
    if (trigger) { e.preventDefault(); openUnivModal(trigger.dataset.openUniv); }
  });
  document.getElementById("univModalClose").addEventListener("click", () => { document.getElementById("univModal").hidden = true; });
  document.getElementById("univModal").addEventListener("click", (e) => { if (e.target.id === "univModal") document.getElementById("univModal").hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.getElementById("univModal").hidden = true; });

  renderActiveTab();
})();
