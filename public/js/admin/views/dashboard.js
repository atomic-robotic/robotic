/* views/dashboard.js — داشبورد آماری */
import { get } from "../api.js";
import { fa, esc, fmtRelative, emptyState, statusBadge } from "../ui.js";
import { areaChart, donutChart, barChart, columnChart } from "../charts.js";

const title = "داشبورد";

function statCard({ label, value, ico, tone = "cyan", sub = "", href = "" }) {
  const inner = `
    <span class="stat-ico ${tone}">${ico}</span>
    <div class="stat-body">
      <b>${fa(value)}</b>
      <span>${esc(label)}</span>
      ${sub ? `<small>${esc(sub)}</small>` : ""}
    </div>`;
  return href
    ? `<a class="stat-card" href="${href}">${inner}<span class="stat-arrow">←</span></a>`
    : `<div class="stat-card">${inner}</div>`;
}

const ACTION_LABELS = {
  login: "ورود به پنل",
  logout: "خروج از پنل",
  create: "ایجاد",
  update: "ویرایش",
  delete: "حذف",
  participation: "ثبت سوابق مسابقه",
  participation_delete: "حذف سوابق مسابقه",
  manual_stat: "ثبت آمار دستی",
  manual_stat_delete: "حذف آمار دستی",
  honor: "ثبت افتخار",
  honor_delete: "حذف افتخار",
  report: "دریافت گزارش",
  settings: "به‌روزرسانی تنصیمات",
  change_password: "تغییر رمز عبور",
};

const ENTITY_ICONS = { student: "🎓", contest: "🏁", announcement: "📢", admin: "🔐", settings: "⚙️", participation: "📝" };

async function render(container) {
  const data = await get("/api/admin/dashboard");
  const t = data.totals;
  const charts = data.charts;

  container.innerHTML = `
    <div class="dash-welcome">
      <div>
        <h2>خوش آمدید 👋</h2>
        <p>نمای کلی از فعالیت انجمن رباتیک انرژی اتمی بندرعباس — به‌روزرسانی لحظه‌ای</p>
      </div>
      <div class="dash-actions">
        <button class="btn btn-primary" data-go="#/students">+ دانش‌آموز جدید</button>
        <button class="btn btn-ghost" data-go="#/contests">+ مسابقه جدید</button>
      </div>
    </div>

    <div class="stat-grid">
      ${statCard({ label: "کل دانش‌آموزان", value: t.students, ico: "🎓", tone: "cyan", href: "#/students" })}
      ${statCard({ label: "کل مسابقات", value: t.contests, ico: "🏁", tone: "violet", href: "#/contests" })}
      ${statCard({ label: "شرکت‌کنندگان", value: t.participants, ico: "👥", tone: "green" })}
      ${statCard({ label: "مسابقات فعال", value: t.active, ico: "🟢", tone: "green", href: "#/contests" })}
      ${statCard({ label: "مسابقات پایان‌یافته", value: t.ended, ico: "✅", tone: "violet", href: "#/contests" })}
      ${statCard({ label: "کل سوابق ثبت‌شده", value: t.participations, ico: "📝", tone: "amber" })}
      ${statCard({ label: "افتخارات", value: t.honors, ico: "🏆", tone: "amber" })}
      ${statCard({ label: "اطلاعیه‌های منتشرشده", value: t.announcements, ico: "📢", tone: "rose", href: "#/announcements" })}
    </div>

    <div class="panel-grid">
      <section class="panel span-2">
        <header class="panel-head">
          <div>
            <h3>نمودار فعالیت انجمن</h3>
            <p>سوابق مسابقات و دانش‌آموزان جدید در ۱۲ ماه گذشته</p>
          </div>
          <div class="legend-inline">
            <span><i style="background:var(--c1)"></i> سوابق مسابقه</span>
            <span><i style="background:var(--c2)"></i> دانش‌آموز جدید</span>
          </div>
        </header>
        <div class="panel-body">
          <div id="chartActivity" class="chart-box"></div>
        </div>
      </section>

      <section class="panel">
        <header class="panel-head"><div><h3>سهم مدال‌ها</h3><p>توزیع افتخارات ثبت‌شده</p></div></header>
        <div class="panel-body">
          <div id="chartMedals" class="donut-box"></div>
        </div>
      </section>

      <section class="panel">
        <header class="panel-head"><div><h3>وضعیت مسابقات</h3><p>فعال، پایان‌یافته و پیش‌نویس</p></div></header>
        <div class="panel-body">
          <div id="chartStatus" class="chart-box"></div>
        </div>
      </section>

      <section class="panel span-2">
        <header class="panel-head">
          <div><h3>دانش‌آموزان برتر</h3><p>بر اساس تعداد مسابقات و افتخارات</p></div>
          <a class="btn btn-ghost btn-sm" href="#/students">مشاهده همه</a>
        </header>
        <div class="panel-body">
          ${
            data.topStudents.length
              ? `<div class="table-wrap"><table class="atable">
                  <thead><tr>
                    <th>#</th><th>نام دانش‌آموز</th><th>شناسه</th><th>مدرسه</th>
                    <th>مسابقات</th><th>افتخارات</th><th></th>
                  </tr></thead>
                  <tbody>
                  ${data.topStudents
                    .map(
                      (s, i) => `<tr>
                        <td><span class="rank-badge ${i < 3 ? "rank-" + (i + 1) : ""}">${fa(i + 1)}</span></td>
                        <td><b>${esc(s.name)}</b><small class="sub">${esc(s.grade || "")}</small></td>
                        <td class="mono">${esc(s.code)}</td>
                        <td>${esc(s.school || "—")}</td>
                        <td><b class="accent">${fa(s.participations)}</b></td>
                        <td><b class="accent-v">${fa(s.honors)}</b></td>
                        <td><a class="btn btn-ghost btn-xs" href="#/students/${s.id}">پروفایل</a></td>
                      </tr>`
                    )
                    .join("")}
                  </tbody></table></div>`
              : emptyState("🎓", "هنوز دانش‌آموزی ثبت نشده است", "از بخش دانش‌آموزان، اولین پروفایل را بسازید.")
          }
        </div>
      </section>

      <section class="panel">
        <header class="panel-head">
          <div><h3>مدارس برتر</h3><p>بر اساس تعداد دانش‌آموزان عضو</p></div>
        </header>
        <div class="panel-body"><div id="chartSchools" class="chart-box"></div></div>
      </section>

      <section class="panel span-2">
        <header class="panel-head">
          <div><h3>آخرین فعالیت‌ها</h3><p>تاریخچه اقدامات مدیران</p></div>
        </header>
        <div class="panel-body">
          ${
            data.recentActivity.length
              ? `<ul class="activity-list">${data.recentActivity
                  .map((a) => {
                    const label = ACTION_LABELS[a.action] || a.action;
                    const ico = ENTITY_ICONS[a.entity_type] || "•";
                    return `<li>
                      <span class="act-ico">${ico}</span>
                      <div class="act-body">
                        <b>${esc(label)}</b>
                        <span>${esc(a.summary || "")}</span>
                      </div>
                      <time>${esc(fmtRelative(a.created_at))}</time>
                    </li>`;
                  })
                  .join("")}</ul>`
              : emptyState("🕒", "هنوز فعالیتی ثبت نشده است")
          }
        </div>
      </section>
    </div>`;

  // دکمه‌های هدایت
  container.querySelectorAll("[data-go]").forEach((b) => {
    b.addEventListener("click", () => (location.hash = b.dataset.go));
  });

  // نمودارها
  const activityBox = container.querySelector("#chartActivity");
  if (activityBox) {
    const draw = () =>
      areaChart(activityBox, {
        labels: charts.months,
        series: [
          { name: "سوابق", data: charts.participations, color: "var(--c1)", unit: "مورد" },
          { name: "دانش‌آموز", data: charts.newStudents, color: "var(--c2)", unit: "نفر" },
        ],
        height: 250,
      });
    draw();
    let t;
    window.addEventListener("resize", () => {
      clearTimeout(t);
      t = setTimeout(draw, 220);
    });
  }

  donutChart(container.querySelector("#chartMedals"), {
    items: [
      { label: "🥇 طلا", value: charts.medals.gold, color: "#fbbf24" },
      { label: "🥈 نقره", value: charts.medals.silver, color: "#cbd5e1" },
      { label: "🥉 برنز", value: charts.medals.bronze, color: "#fb923c" },
      { label: "🏅 تقدیر", value: charts.medals.honorable, color: "var(--c1)" },
      { label: "✨ ویژه", value: charts.medals.custom, color: "var(--c2)" },
    ],
  });

  columnChart(container.querySelector("#chartStatus"), {
    items: [
      { label: "فعال", value: t.active, color: "linear-gradient(180deg,#34d399,#059669)" },
      { label: "پایان‌یافته", value: t.ended, color: "linear-gradient(180deg,var(--c2),#7c3aed)" },
      { label: "پیش‌نویس", value: t.draft, color: "linear-gradient(180deg,#94a3b8,#475569)" },
      { label: "کل", value: t.contests, color: "linear-gradient(180deg,var(--c1),#0891b2)" },
    ],
    height: 190,
  });

  barChart(container.querySelector("#chartSchools"), {
    items: charts.schools.slice(0, 6).map((s) => ({ name: s.name, value: s.count })),
    unit: "دانش‌آموز",
  });
}

export default { title, render };
