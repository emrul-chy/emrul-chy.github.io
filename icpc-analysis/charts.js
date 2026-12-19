// Zero-dependency crisp SVG chart engine with interactive tooltips
(function () {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const tip = () => document.getElementById("tooltip");

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== null && v !== undefined) node.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function showTip(evt, html) {
    const t = tip();
    if (!t) return;
    t.innerHTML = html;
    t.hidden = false;
    moveTip(evt);
  }

  function moveTip(evt) {
    const t = tip();
    if (!t || t.hidden) return;
    const pad = 14;
    let x = evt.clientX + pad;
    let y = evt.clientY + pad;
    const rect = t.getBoundingClientRect();
    if (x + rect.width > window.innerWidth - 10) x = evt.clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 10) y = evt.clientY - rect.height - pad;
    t.style.left = Math.max(8, x) + "px";
    t.style.top = Math.max(8, y) + "px";
  }

  function hideTip() {
    const t = tip();
    if (t) t.hidden = true;
  }

  function bindTip(node, htmlFn) {
    node.addEventListener("mouseenter", (e) => showTip(e, typeof htmlFn === "function" ? htmlFn() : htmlFn));
    node.addEventListener("mousemove", moveTip);
    node.addEventListener("mouseleave", hideTip);
  }

  function makeSvg(container, width, height) {
    container.innerHTML = "";
    const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, role: "img" }, container);
    return svg;
  }

  function niceMax(v, step = 1) {
    if (v <= 0) return step;
    const raw = Math.ceil(v / step) * step;
    return raw;
  }

  function renderMultiLineChart(container, opts) {
    const W = opts.width || 620;
    const H = opts.height || 265;
    const pad = opts.pad || { top: 20, right: 20, bottom: 38, left: 46 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;
    const svg = makeSvg(container, W, H);

    const labels = opts.labels;
    const n = labels.length;
    const invert = !!opts.invertY;
    const yMin = opts.yMin !== undefined ? opts.yMin : 0;
    const yMax = opts.yMax !== undefined ? opts.yMax : 10;

    const xOf = (i) => pad.left + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
    const yOf = (v) => {
      const clamped = Math.max(yMin, Math.min(yMax, v));
      const frac = (clamped - yMin) / Math.max(1e-6, yMax - yMin);
      return invert ? pad.top + frac * ih : pad.top + (1 - frac) * ih;
    };

    // Grid & y ticks
    const ticks = opts.yTicks || 5;
    for (let i = 0; i <= ticks; i++) {
      const val = yMin + ((yMax - yMin) * i) / ticks;
      const y = yOf(val);
      el("line", { x1: pad.left, x2: W - pad.right, y1: y, y2: y, class: "grid-line" }, svg);
      const lbl = opts.yFmt ? opts.yFmt(val) : (Number.isInteger(val) ? val : val.toFixed(1));
      const t = el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", class: "axis-text" }, svg);
      t.textContent = lbl;
    }

    // X ticks
    labels.forEach((lbl, i) => {
      if (opts.xSkip && i % opts.xSkip !== 0 && i !== n - 1) return;
      const x = xOf(i);
      const t = el("text", { x, y: H - 12, "text-anchor": "middle", class: "axis-text" }, svg);
      t.textContent = lbl;
    });

    if (opts.yAxisLabel) {
      const t = el("text", {
        x: 13, y: pad.top + ih / 2,
        transform: `rotate(-90 13 ${pad.top + ih / 2})`,
        "text-anchor": "middle", class: "axis-label"
      }, svg);
      t.textContent = opts.yAxisLabel;
    }

    // Collect end labels and de-overlap vertically
    const endLabelItems = [];
    opts.series.forEach((s) => {
      const segments = [];
      let cur = [];
      s.values.forEach((v, i) => {
        if (v === null || v === undefined || Number.isNaN(v)) {
          if (cur.length) { segments.push(cur); cur = []; }
        } else {
          cur.push({ x: xOf(i), y: yOf(v), v, i });
        }
      });
      if (cur.length) segments.push(cur);

      // Optional area for single/first series
      if (s.area && segments.length) {
        segments.forEach((seg) => {
          if (seg.length < 2) return;
          const base = invert ? pad.top : pad.top + ih;
          const d = `M ${seg[0].x} ${base} ` + seg.map(p => `L ${p.x} ${p.y}`).join(" ") + ` L ${seg[seg.length-1].x} ${base} Z`;
          el("path", { d, fill: s.color, opacity: 0.13 }, svg);
        });
      }

      segments.forEach((seg) => {
        if (seg.length < 2) return;
        const d = seg.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
        el("path", {
          d, fill: "none", stroke: s.color,
          "stroke-width": s.width || 2.5,
          "stroke-linecap": "round", "stroke-linejoin": "round",
          "stroke-dasharray": s.dash || ""
        }, svg);
      });

      s.values.forEach((v, i) => {
        if (v === null || v === undefined || Number.isNaN(v)) return;
        const c = el("circle", {
          cx: xOf(i), cy: yOf(v), r: s.dotR || 3.8,
          fill: s.color, stroke: "var(--card-solid)", "stroke-width": 1.6,
          class: "hover-point"
        }, svg);
        bindTip(c, () => {
          if (opts.tooltip) return opts.tooltip(s, i, v, labels[i]);
          return `<div class="tt-title">${s.name} · ${labels[i]}</div><div class="tt-row"><span class="tt-k">Value</span><span class="tt-v">${v}</span></div>`;
        });
        if (opts.onPointClick) {
          c.addEventListener("click", () => opts.onPointClick(s, i, v, labels[i]));
        }
      });

      // End label for trajectory charts
      if (opts.endLabels) {
        for (let i = s.values.length - 1; i >= 0; i--) {
          if (s.values[i] !== null && s.values[i] !== undefined) {
            endLabelItems.push({ x: xOf(i) + 8, y: yOf(s.values[i]) + 4, color: s.color, text: s.shortName || s.name });
            break;
          }
        }
      }
    });

    if (endLabelItems.length) {
      endLabelItems.sort((a, b) => a.y - b.y);
      const minGap = 12;
      for (let i = 1; i < endLabelItems.length; i++) {
        if (endLabelItems[i].y - endLabelItems[i - 1].y < minGap) {
          endLabelItems[i].y = endLabelItems[i - 1].y + minGap;
        }
      }
      // Pull up slightly if overflowing bottom
      const maxY = H - 8;
      if (endLabelItems[endLabelItems.length - 1].y > maxY) {
        let shift = endLabelItems[endLabelItems.length - 1].y - maxY;
        endLabelItems[endLabelItems.length - 1].y = maxY;
        for (let i = endLabelItems.length - 2; i >= 0; i--) {
          if (endLabelItems[i + 1].y - endLabelItems[i].y < minGap) {
            endLabelItems[i].y = endLabelItems[i + 1].y - minGap;
          }
        }
      }
      endLabelItems.forEach((it) => {
        const t = el("text", {
          x: it.x, y: it.y,
          fill: it.color, "font-size": 10.5, "font-weight": 700
        }, svg);
        t.textContent = it.text;
      });
    }
  }

  function renderGroupedBarChart(container, opts) {
    const W = opts.width || 720;
    const H = opts.height || 300;
    const pad = opts.pad || { top: 20, right: 18, bottom: 42, left: 46 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;
    const svg = makeSvg(container, W, H);

    const labels = opts.labels;
    const series = opts.series;
    const n = labels.length;
    const m = series.length;
    const yMax = opts.yMax !== undefined ? opts.yMax : niceMax(Math.max(1, ...series.flatMap(s => s.values)), 5);

    const ticks = opts.yTicks || 5;
    for (let i = 0; i <= ticks; i++) {
      const val = (yMax * i) / ticks;
      const y = pad.top + ih - (val / yMax) * ih;
      el("line", { x1: pad.left, x2: W - pad.right, y1: y, y2: y, class: "grid-line" }, svg);
      const t = el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", class: "axis-text" }, svg);
      t.textContent = opts.yFmt ? opts.yFmt(val) : Math.round(val);
    }

    const groupW = iw / Math.max(1, n);
    const barGap = 2;
    const usable = groupW * (opts.stacked ? 0.62 : 0.72);
    const barW = opts.stacked ? usable : Math.max(4, (usable - barGap * (m - 1)) / m);

    labels.forEach((lbl, i) => {
      const gx = pad.left + i * groupW + (groupW - usable) / 2;
      if (opts.stacked) {
        let acc = 0;
        series.forEach((s) => {
          const val = s.values[i] || 0;
          const h = (val / yMax) * ih;
          const y = pad.top + ih - acc - h;
          acc += h;
          const rect = el("rect", {
            x: gx, y, width: barW, height: Math.max(0, h),
            rx: 3, fill: s.color, opacity: 0.92, style: "cursor:pointer"
          }, svg);
          bindTip(rect, () => opts.tooltip ? opts.tooltip(s, i, val, lbl) : `<div class="tt-title">${lbl}</div><div class="tt-row"><span class="tt-k">${s.name}</span><span class="tt-v">${val}</span></div>`);
        });
        if (opts.showStackTotals) {
          const tot = series.reduce((a, s) => a + (s.values[i] || 0), 0);
          if (tot > 0) {
            const tx = el("text", {
              x: gx + barW / 2, y: pad.top + ih - acc - 5,
              "text-anchor": "middle", class: "axis-text", "font-weight": 700
            }, svg);
            tx.textContent = tot;
          }
        }
      } else {
        series.forEach((s, si) => {
          const val = s.values[i] || 0;
          const h = (val / yMax) * ih;
          const x = gx + si * (barW + barGap);
          const y = pad.top + ih - h;
          const rect = el("rect", {
            x, y, width: barW, height: Math.max(0, h),
            rx: 3.5, fill: s.color, opacity: s.opacity !== undefined ? s.opacity : 0.92,
            style: "cursor:pointer"
          }, svg);
          bindTip(rect, () => opts.tooltip ? opts.tooltip(s, i, val, lbl) : `<div class="tt-title">${s.name} · ${lbl}</div><div class="tt-row"><span class="tt-k">Value</span><span class="tt-v">${val}</span></div>`);
        });
      }

      const tx = el("text", {
        x: pad.left + i * groupW + groupW / 2, y: H - 14,
        "text-anchor": "middle", class: "axis-text"
      }, svg);
      tx.textContent = lbl;
    });
  }

  function renderHorizontalBars(container, items, opts = {}) {
    const W = opts.width || 620;
    const rowH = opts.rowH || 26;
    const pad = { top: 10, right: 56, bottom: 10, left: opts.leftPad || 92 };
    const H = Math.max(120, pad.top + pad.bottom + items.length * rowH);
    const iw = W - pad.left - pad.right;
    const maxVal = opts.maxVal || Math.max(1, ...items.map(d => d.value));
    const svg = makeSvg(container, W, H);

    items.forEach((d, i) => {
      const y = pad.top + i * rowH;
      const lbl = el("text", {
        x: pad.left - 8, y: y + rowH * 0.65,
        "text-anchor": "end", class: "axis-text",
        fill: "var(--text)", "font-weight": 600,
        style: d.onClick ? "cursor:pointer" : ""
      }, svg);
      lbl.textContent = d.label;
      if (d.onClick) lbl.addEventListener("click", d.onClick);

      const barW = Math.max(3, (d.value / maxVal) * iw);
      const track = el("rect", {
        x: pad.left, y: y + 5, width: iw, height: rowH - 11,
        rx: 5, fill: "var(--border)", opacity: 0.45
      }, svg);
      const bar = el("rect", {
        x: pad.left, y: y + 5, width: barW, height: rowH - 11,
        rx: 5, fill: d.color || "#38bdf8", opacity: 0.92,
        style: "cursor:pointer"
      }, svg);
      const valTxt = el("text", {
        x: pad.left + iw + 8, y: y + rowH * 0.65,
        class: "axis-text", "font-weight": 700
      }, svg);
      valTxt.textContent = d.valueLabel !== undefined ? d.valueLabel : d.value;

      if (d.tip) {
        bindTip(bar, d.tip);
        bindTip(track, d.tip);
      }
      if (d.onClick) {
        bar.addEventListener("click", d.onClick);
        track.addEventListener("click", d.onClick);
      }
    });
  }

  function renderScatterPlot(container, points, opts = {}) {
    const W = opts.width || 620;
    const H = opts.height || 275;
    const pad = { top: 20, right: 20, bottom: 40, left: 48 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;
    const svg = makeSvg(container, W, H);

    const xMax = niceMax(Math.max(100, ...points.map(p => p.x)), 100);
    const yMin = opts.yMin !== undefined ? opts.yMin : 0;
    const yMax = opts.yMax !== undefined ? opts.yMax : Math.max(1, ...points.map(p => p.y));

    const xOf = (v) => pad.left + (v / xMax) * iw;
    const yOf = (v) => pad.top + ih - ((v - yMin) / Math.max(1, yMax - yMin)) * ih;

    for (let y = yMin; y <= yMax; y++) {
      const py = yOf(y);
      el("line", { x1: pad.left, x2: W - pad.right, y1: py, y2: py, class: "grid-line" }, svg);
      const t = el("text", { x: pad.left - 8, y: py + 4, "text-anchor": "end", class: "axis-text" }, svg);
      t.textContent = y;
    }
    for (let i = 0; i <= 5; i++) {
      const xv = (xMax * i) / 5;
      const px = xOf(xv);
      el("line", { x1: px, x2: px, y1: pad.top, y2: pad.top + ih, class: "grid-line" }, svg);
      const t = el("text", { x: px, y: H - 14, "text-anchor": "middle", class: "axis-text" }, svg);
      t.textContent = Math.round(xv);
    }
    if (opts.xLabel) {
      const t = el("text", { x: pad.left + iw / 2, y: H - 1, "text-anchor": "middle", class: "axis-label" }, svg);
      t.textContent = opts.xLabel;
    }
    if (opts.yLabel) {
      const t = el("text", {
        x: 13, y: pad.top + ih / 2,
        transform: `rotate(-90 13 ${pad.top + ih / 2})`,
        "text-anchor": "middle", class: "axis-label"
      }, svg);
      t.textContent = opts.yLabel;
    }

    points.forEach((p) => {
      const c = el("circle", {
        cx: xOf(p.x), cy: yOf(p.y), r: p.r || 5,
        fill: p.color, opacity: 0.88,
        stroke: "var(--card-solid)", "stroke-width": 1.3,
        class: "hover-point"
      }, svg);
      if (p.tip) bindTip(c, p.tip);
    });
  }

  window.ICPCCharts = {
    renderMultiLineChart,
    renderGroupedBarChart,
    renderHorizontalBars,
    renderScatterPlot,
    bindTip,
    hideTip,
  };
})();
