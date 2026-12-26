/* views/reports.js — گزارش‌ها و خروجی اکسل (CSV) */
import { get } from "../api.js";
import { fa, esc, statusBadge } from "../ui.js";
import { barChart, columnChart } from "../charts.js";

const title = "گزارش‌ها";

const EXPORTS = [
  {
    key: "students",
    ico: "🎓",
    tone: "cyan",
    name: "گزارش عملکرد دانش‌آموزان",
    desc: "شناسه، نام، مدرسه، تعداد مسابقات واقعی و دستی، مجموع و افتخارات",
    href: "/api/admin/reports/students.csv",
  },
  {
    key: "contests",
    ico: "🏁",
    tone: "violet",
    name: "گزارش مسابقات",
    desc: "عنوان، دسته، وضعیت، زمان‌ها، تعداد شرکت‌کنندگان و مکان",
    href: "/api/admin/reports/contests.csv",
  },
  {
    key: "participations",
    ico: "📝",
    tone: "green",
    name: "گزارش سوابق شرکت در مسابقات",
    desc: "هر ردیف: یک دانش‌آموز در یک مسابقه به‌همراه وضعیت، رتبه و امتیاز",
    href: "/api/admin/reports/participations.csv",
  },
  {
    key: "top",
    ico: "🏆",
    tone: "amber",
    name: "گزارش افراد برتر",
    desc: "رتبه‌بندی دانش‌آموزان بر اساس تعداد مسابقات و افتخارات",
    href: "/api/admin/reports/top-students.csv",
  },
];

async function render(container) {
  const dash = await get("/api/admin/dashboard");
  const t = dash.totals;

  container.innerHTML = `
    <div class="page-tools">
      <div>
        <h2>گزارش‌ها و خروجی‌ها</h2>
        <p class="muted">خروجی اکسل (CSV با کدگذاری UTF-8) از اطلاعات واقعی دیتابیس — مستقیماً در Excel و Google Sheets باز می‌شود</p>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat-card"><span class="stat-ico cyan">🎓</span>
        <div class="stat-body"><b>${fa(t.students)}</b><span>کل دانش‌آموزان</span></div></div>
      <div class="stat-card"><span class="stat-ico green">👥</span>
        <div class="stat-body"><b>${fa(t.participants)}</b><span>شرکت‌کننده یکتا</span></div></div>
      <div class="stat-card"><span class="stat-ico violet">📝</span>
        <div class="stat-body"><b>${fa(t.participations)}</b><span>کل سوابق ثبت‌شده</span></div></div>
      <div class="stat-card"><span class="stat-ico amber">🏆</span>
        <div class="stat-body"><b>${fa(t.honors)}</b><span>افتخارات</span></div></div>
    </div>

    <section class="panel">
      <header class="panel-head"><div><h3>خروجی اکسل</h3><p>یکی از فایل‌های زیر را دانلود کنید</p></div></header>
      <div class="panel-body">
        <div class="export-grid">
          ${EXPORTS.map(
            (e) => `<a class="export-card" href="${e.href}" download>
              <span class="export-ico ${e.tone}">${e.ico}</span>
              <div>
                <b>${esc(e.name)}</b>
                <p>${esc(e.desc)}</p>
              </div>
              <span class="export-btn">⬇ دانلود CSV</span>
            </a>`
          ).join("")}
        </div>
      </div>
    </section>

    <div class="panel-grid">
      <section class="panel span-2">
        <header class="panel-head"><div><h3>توزیع مسابقات بر اساس وضعیت</h3></div></header>
        <div class="panel-body"><div id="rStatus" class="chart-box"></div></div>
      </section>

      <section class="panel">
        <header class="panel-head"><div><h3>پراکندگی مدارس</h3><p>تعداد دانش‌آموزان عضو</p></div></header>
        <div class="panel-body"><div id="rSchools" class="chart-box"></div></div>
      </section>

      <section class="panel span-2">
        <header class="panel-head"><div><h3>۱۰ دانش‌آموز پرحضور</h3></div></header>
        <div class="panel-body">
          <div class="table-wrap"><table class="atable">
            <thead><tr><th>#</th><th>نام</th><th>شناسه</th><th>مدرسه</th><th>مسابقات</th><th>افتخارات</th></tr></thead>
            <tbody>
              ${dash.topStudents
                .map(
                  (s, i) => `<tr>
                    <td><span class="rank-badge ${i < 3 ? "rank-" + (i + 1) : ""}">${fa(i + 1)}</span></td>
                    <td><b>${esc(s.name)}</b></td>
                    <td class="mono">${esc(s.code)}</td>
                    <td>${esc(s.school || "—")}</td>
                    <td><b class="accent">${fa(s.participations)}</b></td>
                    <td><b class="accent-v">${fa(s.honors)}</b></td>
                  </tr>`
                )
                .join("") || `<tr><td colspan="6" class="muted">داده‌ای ثبت نشده است.</td></tr>`}
            </tbody>
          </table></div>
        </div>
      </section>

      <section class="panel">
        <header class="panel-head"><div><h3>سهم مدال‌ها</h3></div></header>
        <div class="panel-body"><div id="rMedals" class="chart-box"></div></div>
      </section>
    </div>`;

  columnChart(container.querySelector("#rStatus"), {
    items: [
      { label: "فعال", value: t.active, color: "linear-gradient(180deg,#34d399,#059669)" },
      { label: "پایان‌یافته", value: t.ended, color: "linear-gradient(180deg,var(--c2),#7c3aed)" },
      { label: "پیش‌نویس", value: t.draft, color: "linear-gradient(180deg,#94a3b8,#475569)" },
      { label: "لغوشده", value: Math.max(0, t.contests - t.active - t.ended - t.draft), color: "linear-gradient(180deg,#fb7185,#e11d48)" },
    ],
    height: 190,
  });

  barChart(container.querySelector("#rSchools"), {
    items: dash.charts.schools.slice(0, 7).map((s) => ({ name: s.name, value: s.count })),
  });

  // نمودار دایره‌ای مدال‌ها از charts
  import("../charts.js").then(({ donutChart }) => {
    donutChart(container.querySelector("#rMedals"), {
      items: [
        { label: "🥇 طلا", value: dash.charts.medals.gold, color: "#fbbf24" },
        { label: "🥈 نقره", value: dash.charts.medals.silver, color: "#cbd5e1" },
        { label: "🥉 برنز", value: dash.charts.medals.bronze, color: "#fb923c" },
        { label: "🏅 تقدیر", value: dash.charts.medals.honorable, color: "var(--c1)" },
        { label: "✨ ویژه", value: dash.charts.medals.custom, color: "var(--c2)" },
      ],
    });
  });
}

export default { title, render };
