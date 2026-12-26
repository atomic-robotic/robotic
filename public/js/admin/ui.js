/* public/js/admin/ui.js — ابزارهای مشترک رابط پنل مدیریت */

const fa = (n) => String(n ?? 0).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/* ---------- تاریخ شمسی ---------- */
const dtFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});
const dFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric", month: "2-digit", day: "2-digit",
});

function fmtDate(v) {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : dFmt.format(d);
}
function fmtDateTime(v) {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : dtFmt.format(d);
}
function fmtRelative(v) {
  if (!v) return "—";
  const diff = Math.round((Date.now() - new Date(v).getTime()) / 1000);
  const abs = Math.abs(diff);
  const suffix = diff >= 0 ? "پیش" : "دیگر";
  const units = [[31536000, "سال"], [2592000, "ماه"], [86400, "روز"], [3600, "ساعت"], [60, "دقیقه"]];
  for (const [sec, label] of units) {
    if (abs >= sec) return `${fa(Math.floor(abs / sec))} ${label} ${suffix}`;
  }
  return "همین حالا";
}
/** مقدار datetime-local از رشته ISO */
function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ---------- توست ---------- */
let toastBox = null;
function toast(message, type = "success", timeout = 3200) {
  if (!toastBox) {
    toastBox = document.createElement("div");
    toastBox.className = "toast-stack";
    document.body.appendChild(toastBox);
  }
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  const icon = { success: "✓", error: "✕", info: "ℹ", warn: "⚠" }[type] || "ℹ";
  el.innerHTML = `<span class="toast-icon">${icon}</span><span>${esc(message)}</span>`;
  toastBox.appendChild(el);
  requestAnimationFrame(() => el.classList.add("is-in"));
  setTimeout(() => {
    el.classList.remove("is-in");
    setTimeout(() => el.remove(), 350);
  }, timeout);
}

/* ---------- مودال ---------- */
function openModal({ title, body, footer, width = 560, onMount }) {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <div class="modal" style="width:min(${width}px, 94vw)" role="dialog" aria-modal="true">
      <div class="modal-head">
        <h3>${esc(title)}</h3>
        <button class="modal-close" aria-label="بستن">✕</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ""}
    </div>`;
  document.body.appendChild(overlay);
  document.body.classList.add("no-scroll");

  const close = () => {
    overlay.classList.remove("is-open");
    setTimeout(() => {
      overlay.remove();
      if (!document.querySelector(".modal-overlay")) document.body.classList.remove("no-scroll");
    }, 200);
  };

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
  overlay.querySelector(".modal-close").addEventListener("click", close);
  const escHandler = (e) => {
    if (e.key === "Escape") {
      close();
      document.removeEventListener("keydown", escHandler);
    }
  };
  document.addEventListener("keydown", escHandler);

  requestAnimationFrame(() => overlay.classList.add("is-open"));
  if (onMount) onMount(overlay, close);
  return { overlay, close };
}

function confirmDialog(message, { title = "تأیید عملیات", danger = false, okText = "بله" } = {}) {
  return new Promise((resolve) => {
    const { close } = openModal({
      title,
      width: 430,
      body: `<p class="confirm-text">${esc(message)}</p>`,
      footer: `
        <button class="btn btn-ghost" data-act="cancel">انصراف</button>
        <button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-act="ok">${esc(okText)}</button>`,
      onMount: (overlay, closeModal) => {
        overlay.querySelector('[data-act="cancel"]').onclick = () => {
          closeModal();
          resolve(false);
        };
        overlay.querySelector('[data-act="ok"]').onclick = () => {
          closeModal();
          resolve(true);
        };
      },
    });
  });
}

/* ---------- کمک‌کننده‌های رندر ---------- */
function emptyState(icon, title, text = "") {
  return `
    <div class="admin-empty">
      <div class="admin-empty-icon">${icon}</div>
      <h4>${esc(title)}</h4>
      ${text ? `<p>${esc(text)}</p>` : ""}
    </div>`;
}

function skeleton(rows = 6) {
  let out = "";
  for (let i = 0; i < rows; i++) out += `<div class="skeleton-row"></div>`;
  return `<div class="skeleton">${out}</div>`;
}

function badge(text, cls = "") {
  return `<span class="abadge ${cls}">${esc(text)}</span>`;
}

function pagination({ page, pages, total }, attr = "data-page") {
  if (pages <= 1) return total ? `<div class="pager-info">مجموع: ${fa(total)} ردیف</div>` : "";
  let buttons = "";
  const add = (p, label, cls = "") => {
    buttons += `<button class="pg-btn ${cls} ${p === page ? "is-current" : ""}" ${attr}="${p}">${label}</button>`;
  };
  add(1, "۱");
  if (page > 3) buttons += `<span class="pg-dots">…</span>`;
  for (let p = Math.max(2, page - 1); p <= Math.min(pages - 1, page + 1); p++) add(p, fa(p));
  if (page < pages - 2) buttons += `<span class="pg-dots">…</span>`;
  if (pages > 1) add(pages, fa(pages));

  return `
    <div class="pager">
      <div class="pager-info">صفحه ${fa(page)} از ${fa(pages)} • مجموع ${fa(total)}</div>
      <div class="pager-btns">
        <button class="pg-btn" ${attr}="${Math.max(1, page - 1)}" ${page === 1 ? "disabled" : ""}>قبلی</button>
        ${buttons}
        <button class="pg-btn" ${attr}="${Math.min(pages, page + 1)}" ${page === pages ? "disabled" : ""}>بعدی</button>
      </div>
    </div>`;
}

/* ---------- وضعیت‌ها ---------- */
const STATUS = {
  contest: {
    active: { label: "فعال", cls: "s-green" },
    ended: { label: "پایان‌یافته", cls: "s-violet" },
    draft: { label: "پیش‌نویس", cls: "s-gray" },
    cancelled: { label: "لغوشده", cls: "s-red" },
  },
  participation: {
    registered: { label: "ثبت‌نام‌شده", cls: "s-blue" },
    present: { label: "حاضر", cls: "s-green" },
    absent: { label: "غایب", cls: "s-red" },
    disqualified: { label: "رد صلاحیت", cls: "s-amber" },
  },
  medal: {
    gold: { label: "🥇 رتبه اول", cls: "s-gold" },
    silver: { label: "🥈 رتبه دوم", cls: "s-silver" },
    bronze: { label: "🥉 رتبه سوم", cls: "s-bronze" },
    honorable: { label: "🏅 شایسته تقدیر", cls: "s-blue" },
    custom: { label: "✨ تقدیر ویژه", cls: "s-violet" },
  },
};

function statusBadge(kind, value) {
  const item = STATUS[kind]?.[value];
  if (!item) return badge(value || "—");
  return `<span class="abadge ${item.cls}">${item.label}</span>`;
}

/* ---------- مدیریت خطای فرم ---------- */
function showFieldErrors(form, errors) {
  if (!errors) return false;
  let first = null;
  Object.entries(errors).forEach(([field, msg]) => {
    const input = form.querySelector(`[name="${field}"]`);
    if (!input) return;
    input.classList.add("is-invalid");
    const holder = input.closest(".field");
    if (holder) {
      let err = holder.querySelector(".field-error");
      if (!err) {
        err = document.createElement("small");
        err.className = "field-error";
        holder.appendChild(err);
      }
      err.textContent = msg;
    }
    if (!first) first = input;
  });
  if (first) first.focus();
  return true;
}

function clearFieldErrors(form) {
  form.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
  form.querySelectorAll(".field-error").forEach((el) => el.remove());
}

export {
  fa, esc, fmtDate, fmtDateTime, fmtRelative, toLocalInput,
  toast, openModal, confirmDialog, emptyState, skeleton, badge, pagination,
  STATUS, statusBadge, showFieldErrors, clearFieldErrors,
};
