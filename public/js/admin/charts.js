/* public/js/admin/charts.js — نمودارهای SVG سفارشی (بدون هیچ وابستگی خارجی) */

const FA = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
const NS = "http://www.w3.org/2000/svg";

function el(name, attrs = {}, parent = null) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

/* ---------------------------------------------------------------
   نمودار خطی/سطحی چندسری (فعالیت ماهانه)
   --------------------------------------------------------------- */
export function areaChart(container, { labels, series, height = 240 }) {
  container.innerHTML = "";
  const width = container.clientWidth || 640;
  const pad = { top: 18, right: 34, bottom: 34, left: 12 };
  const innerW = Math.max(80, width - pad.right - pad.left);
  const innerH = height - pad.top - pad.bottom;

  const allValues = series.flatMap((s) => s.data);
  const maxVal = Math.max(4, ...allValues);
  const step = innerW / Math.max(1, labels.length - 1);

  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, class: "chart-svg", role: "img" });

  // گرادیان
  const defs = el("defs", {}, svg);
  series.forEach((s, i) => {
    const grad = el("linearGradient", { id: `ag${i}-${Date.now()}`, x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    el("stop", { offset: "0%", "stop-color": s.color, "stop-opacity": ".38" }, grad);
    el("stop", { offset: "100%", "stop-color": s.color, "stop-opacity": "0" }, grad);
    s._grad = `url(#${grad.id})`;
  });

  // خطوط شبکه افقی + برچسب محور عمودی
  const gridLines = 4;
  for (let i = 0; i <= gridLines; i++) {
    const y = pad.top + (innerH / gridLines) * i;
    el("line", {
      x1: pad.left, y1: y, x2: width - pad.right, y2: y,
      stroke: "rgba(148,163,184,.14)", "stroke-width": "1", "stroke-dasharray": "4 6",
    }, svg);
    const value = Math.round(maxVal - (maxVal / gridLines) * i);
    const t = el("text", {
      x: width - pad.right + 8, y: y + 4, class: "chart-axis",
    }, svg);
    t.textContent = FA(value);
  }

  // برچسب‌های محور افقی (هر چند تا یکی)
  const skip = Math.ceil(labels.length / (width > 700 ? 12 : 6));
  labels.forEach((label, i) => {
    if (i % skip !== 0 && i !== labels.length - 1) return;
    const x = pad.left + i * step;
    const t = el("text", { x, y: height - 10, class: "chart-axis", "text-anchor": "middle" }, svg);
    t.textContent = label;
  });

  // مسیرها
  series.forEach((s) => {
    const pts = s.data.map((v, i) => [pad.left + i * step, pad.top + innerH - (v / maxVal) * innerH]);
    if (!pts.length) return;

    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const cx = (x0 + x1) / 2;
      d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
    }

    // ناحیه زیر منحنی
    const area = `${d} L ${pts[pts.length - 1][0]} ${pad.top + innerH} L ${pts[0][0]} ${pad.top + innerH} Z`;
    el("path", { d: area, fill: s._grad, stroke: "none", class: "chart-area" }, svg);

    const path = el("path", {
      d, fill: "none", stroke: s.color, "stroke-width": "2.6",
      "stroke-linecap": "round", "stroke-linejoin": "round", class: "chart-line",
    }, svg);
    const len = 2400;
    path.style.strokeDasharray = len;
    path.style.strokeDashoffset = len;
    requestAnimationFrame(() => {
      path.style.transition = "stroke-dashoffset 1.3s ease";
      path.style.strokeDashoffset = "0";
    });

    // نقطه‌ها
    pts.forEach(([x, y], i) => {
      const c = el("circle", {
        cx: x, cy: y, r: "3.4", fill: "#0b1220", stroke: s.color, "stroke-width": "2",
        class: "chart-dot",
      }, svg);
      const title = el("title", {}, c);
      title.textContent = `${labels[i]}: ${FA(s.data[i])} ${s.unit || ""}`;
    });
  });

  container.appendChild(svg);
}

/* ---------------------------------------------------------------
   نمودار دایره‌ای (سهم مدال‌ها)
   --------------------------------------------------------------- */
export function donutChart(container, { items, size = 190, unit = "مورد" }) {
  container.innerHTML = "";
  const total = items.reduce((sum, i) => sum + i.value, 0);
  const svg = el("svg", { viewBox: "0 0 200 200", class: "donut-svg" });
  const cx = 100, cy = 100, r = 74, sw = 26;
  const circumference = 2 * Math.PI * r;

  el("circle", { cx, cy, r, fill: "none", stroke: "rgba(148,163,184,.12)", "stroke-width": sw }, svg);

  if (total === 0) {
    const t = el("text", { x: cx, y: cy - 4, "text-anchor": "middle", class: "donut-center-value" }, svg);
    t.textContent = "۰";
    const s = el("text", { x: cx, y: cy + 18, "text-anchor": "middle", class: "donut-center-label" }, svg);
    s.textContent = "داده‌ای ثبت نشده";
    container.appendChild(svg);
    return;
  }

  let offset = 0;
  items.forEach((item, i) => {
    if (item.value <= 0) return;
    const frac = item.value / total;
    const dash = frac * circumference;
    const circle = el("circle", {
      cx, cy, r, fill: "none", stroke: item.color, "stroke-width": sw,
      "stroke-dasharray": `${dash} ${circumference - dash}`,
      "stroke-dashoffset": -offset,
      transform: `rotate(-90 ${cx} ${cy})`,
      class: "donut-seg",
    }, svg);
    circle.style.animationDelay = `${i * 0.12}s`;
    const title = el("title", {}, circle);
    title.textContent = `${item.label}: ${FA(item.value)} ${unit}`;
    offset += dash;
  });

  const v = el("text", { x: cx, y: cy - 2, "text-anchor": "middle", class: "donut-center-value" }, svg);
  v.textContent = FA(total);
  const l = el("text", { x: cx, y: cy + 20, "text-anchor": "middle", class: "donut-center-label" }, svg);
  l.textContent = "کل";

  container.appendChild(svg);

  const legend = document.createElement("div");
  legend.className = "donut-legend";
  legend.innerHTML = items
    .filter((i) => i.value > 0)
    .map(
      (i) => `
      <div class="legend-item">
        <span class="legend-dot" style="background:${i.color}"></span>
        <span class="legend-label">${i.label}</span>
        <b>${FA(i.value)}</b>
      </div>`
    )
    .join("");
  container.appendChild(legend);
}

/* ---------------------------------------------------------------
   نمودار میله‌ای افقی (مدارس برتر)
   --------------------------------------------------------------- */
export function barChart(container, { items, unit = "دانش‌آموز" }) {
  container.innerHTML = "";
  if (!items.length) {
    container.innerHTML = `<p class="chart-empty">داده‌ای برای نمایش وجود ندارد.</p>`;
    return;
  }
  const max = Math.max(...items.map((i) => i.value), 1);
  const wrap = document.createElement("div");
  wrap.className = "bar-chart";
  wrap.innerHTML = items
    .map(
      (item, i) => `
      <div class="bar-row">
        <div class="bar-label" title="${item.name}">${item.name}</div>
        <div class="bar-track">
          <div class="bar-fill" style="width:0%; --target:${(item.value / max) * 100}%; background:${
        item.color || "linear-gradient(90deg,var(--c1),var(--c2))"
      }; animation-delay:${i * 0.07}s"></div>
        </div>
        <div class="bar-value">${FA(item.value)}</div>
      </div>`
    )
    .join("");
  container.appendChild(wrap);
}

/* ---------------------------------------------------------------
   نمودار میله‌ای عمودی (تعداد مسابقات بر اساس وضعیت)
   --------------------------------------------------------------- */
export function columnChart(container, { items, height = 200 }) {
  container.innerHTML = "";
  const max = Math.max(...items.map((i) => i.value), 1);
  const wrap = document.createElement("div");
  wrap.className = "column-chart";
  wrap.style.height = height + "px";
  wrap.innerHTML = items
    .map(
      (item, i) => `
      <div class="col-item" title="${item.label}: ${FA(item.value)}">
        <div class="col-value">${FA(item.value)}</div>
        <div class="col-track">
          <div class="col-fill" style="height:0%; --target:${(item.value / max) * 100}%; background:${
        item.color
      }; animation-delay:${i * 0.09}s"></div>
        </div>
        <div class="col-label">${item.label}</div>
      </div>`
    )
    .join("");
  container.appendChild(wrap);
}
