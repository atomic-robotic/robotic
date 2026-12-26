/* public/js/admin/app.js — روتر و چیدمان پنل مدیریت */
import { get, post } from "./api.js";
import { esc, toast } from "./ui.js";
import dashboard from "./views/dashboard.js";
import students from "./views/students.js";
import studentDetail from "./views/student-detail.js";
import contests from "./views/contests.js";
import contestDetail from "./views/contest-detail.js";
import announcements from "./views/announcements.js";
import reports from "./views/reports.js";
import settings from "./views/settings.js";

const routes = {
  dashboard,
  students,
  "student-detail": studentDetail,
  contests,
  "contest-detail": contestDetail,
  announcements,
  reports,
  settings,
};

const viewEl = document.getElementById("view");
const titleEl = document.getElementById("pageTitle");
const crumbEl = document.getElementById("crumb");

let session = null;

/* ---------- مسیر فعلی از hash ---------- */
function parseHash() {
  const raw = (location.hash || "#/dashboard").replace(/^#\/?/, "");
  const parts = raw.split("/").filter(Boolean);
  const name = parts[0] || "dashboard";
  const id = parts[1] ? Number(parts[1]) : null;

  if (name === "students" && id) return { route: "student-detail", id, parent: "students" };
  if (name === "contests" && id) return { route: "contest-detail", id, parent: "contests" };
  if (routes[name]) return { route: name, id: null, parent: name };
  return { route: "dashboard", id: null, parent: "dashboard" };
}

/* ---------- رندر مسیر ---------- */
let renderToken = 0;
async function render() {
  const target = parseHash();
  const mod = routes[target.route];
  const token = ++renderToken;

  // فعال‌کردن آیتم منو
  document.querySelectorAll("#sideNav a").forEach((a) => {
    a.classList.toggle("is-active", a.dataset.route === target.parent);
  });

  titleEl.textContent = mod.title || "پنل مدیریت";
  document.title = `${mod.title || "پنل"} | پنل مدیریت انجمن رباتیک`;
  crumbEl.innerHTML = (mod.crumbs ? mod.crumbs(target) : [])
    .map((c) => (c.href ? `<a href="${esc(c.href)}">${esc(c.label)}</a>` : `<span>${esc(c.label)}</span>`))
    .join('<span class="sep">/</span>');

  viewEl.innerHTML = `<div class="skeleton-page">
      <div class="skeleton-row w40"></div>
      <div class="stat-grid"><div class="skeleton-card"></div><div class="skeleton-card"></div>
      <div class="skeleton-card"></div><div class="skeleton-card"></div></div>
      <div class="skeleton-row"></div><div class="skeleton-row"></div>
    </div>`;
  viewEl.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });

  try {
    await mod.render(viewEl, target);
    if (token !== renderToken) return; // مسیر عوض شده، خروجی قدیمی نادیده گرفته می‌شود
  } catch (err) {
    if (token !== renderToken) return;
    viewEl.innerHTML = `
      <div class="admin-alert error">
        <div>
          <b>خطا در بارگذاری اطلاعات</b>
          <p>${esc(err.message || "خطای ناشناخته")}</p>
        </div>
        <button class="btn btn-ghost btn-sm" id="retryRender">تلاش دوباره</button>
      </div>`;
    const retry = document.getElementById("retryRender");
    if (retry) retry.onclick = render;
  }
}

/* ---------- شمارنده‌های سایدبار ---------- */
async function loadCounts() {
  try {
    const data = await get("/api/admin/dashboard");
    const s = document.getElementById("countStudents");
    const c = document.getElementById("countContests");
    if (s && data.totals) s.textContent = String(data.totals.students || "");
    if (c && data.totals) c.textContent = String(data.totals.contests || "");
  } catch (_) {}
}

/* ---------- خروج ---------- */
function bindLogout() {
  const btn = document.getElementById("logoutBtn");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    try {
      await post("/api/admin/logout", {});
    } catch (_) {}
    location.href = "/admin/login";
  });
}

/* ---------- سایدبار موبایل ---------- */
function bindSidebar() {
  const toggle = document.getElementById("sideToggle");
  const side = document.getElementById("sidebar");
  if (!toggle || !side) return;
  toggle.addEventListener("click", () => side.classList.toggle("is-open"));
  document.addEventListener("click", (e) => {
    if (
      side.classList.contains("is-open") &&
      !side.contains(e.target) &&
      e.target !== toggle
    ) {
      side.classList.remove("is-open");
    }
  });
}

/* ---------- شروع ---------- */
async function boot() {
  bindLogout();
  bindSidebar();

  // بررسی نشست مدیر
  try {
    session = await get("/api/admin/me");
    const name = session.admin?.fullName || session.admin?.username || "مدیر";
    const nameEl = document.getElementById("adminName");
    const avatarEl = document.getElementById("adminAvatar");
    if (nameEl) nameEl.textContent = name;
    if (avatarEl) avatarEl.textContent = name.trim().charAt(0);
  } catch (err) {
    if (err.status === 401) return; // به صفحه ورود هدایت شد
    // مشکل شبکه/سرور: پیام بده ولی اجازه تلاش مجدد بده
    viewEl.innerHTML = `
      <div class="admin-alert error">
        <div>
          <b>ارتباط با سرور برقرار نشد</b>
          <p>${esc(err.message || "لطفاً دوباره تلاش کنید.")}</p>
        </div>
        <button class="btn btn-primary btn-sm" onclick="location.reload()">تلاش دوباره</button>
      </div>`;
  } finally {
    // صفحه انتظار در هر دو حالت بسته می‌شود
    if (window.rbBoot) window.rbBoot.hide();
  }

  window.addEventListener("hashchange", render);
  await render();
  loadCounts();
}

boot();
