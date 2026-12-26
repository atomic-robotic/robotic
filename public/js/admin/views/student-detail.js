/* views/student-detail.js — پروفایل دانش‌آموز: سوابق، آمار دستی، افتخارات، تاریخچه */
import { get, post, put, del } from "../api.js";
import {
  fa, esc, fmtDate, fmtDateTime, toast, openModal, confirmDialog,
  emptyState, statusBadge, showFieldErrors, clearFieldErrors, toLocalInput,
} from "../ui.js";

const title = "پروفایل دانش‌آموز";
const GRADES = ["اول", "دوم", "سوم", "چهارم", "پنجم", "ششم", "هفتم", "هشتم", "نهم", "دهم", "یازدهم", "دوازدهم", "فارغ‌التحصیل"];
const PARTICIPATION_STATUS = [
  ["registered", "ثبت‌نام‌شده"], ["present", "حاضر"], ["absent", "غایب"], ["disqualified", "رد صلاحیت"],
];
const MEDALS = [
  ["gold", "🥇 رتبه اول"], ["silver", "🥈 رتبه دوم"], ["bronze", "🥉 رتبه سوم"],
  ["honorable", "🏅 شایسته تقدیر"], ["custom", "✨ تقدیر ویژه"],
];

let cache = { studentId: null, contests: null };

async function loadContests() {
  if (cache.contests) return cache.contests;
  const data = await get("/api/admin/contests");
  cache.contests = data.items || [];
  return cache.contests;
}

/* ---------- فرم‌ها ---------- */
function contestOptions(contests, selectedId) {
  return contests
    .map(
      (c) =>
        `<option value="${c.id}" ${Number(selectedId) === c.id ? "selected" : ""}>${esc(c.title)} (${
          { active: "فعال", ended: "پایان‌یافته", draft: "پیش‌نویس", cancelled: "لغوشده" }[c.status] || c.status
        })</option>`
    )
    .join("");
}

function addParticipationForm(contests) {
  return `
    <form id="partForm" class="inline-form" novalidate>
      <label class="field">
        <span>مسابقه *</span>
        <select name="contestId" required>
          <option value="">— انتخاب مسابقه —</option>
          ${contestOptions(contests)}
        </select>
      </label>
      <label class="field">
        <span>وضعیت حضور</span>
        <select name="status">
          ${PARTICIPATION_STATUS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}
        </select>
      </label>
      <label class="field narrow">
        <span>رتبه</span>
        <input type="number" name="rank" min="1" max="1000" placeholder="—">
      </label>
      <label class="field narrow">
        <span>امتیاز</span>
        <input type="number" name="score" min="0" max="1000" placeholder="—">
      </label>
      <label class="field span-all">
        <span>یادداشت</span>
        <input name="note" maxlength="1000" placeholder="توضیح داور یا نکته‌ای درباره عملکرد…">
      </label>
      <div class="form-actions span-all">
        <button class="btn btn-primary btn-sm" type="submit">ثبت سوابق مسابقه</button>
      </div>
    </form>`;
}

function addHonorForm(contests) {
  return `
    <form id="honorForm" class="inline-form" novalidate>
      <label class="field span-all">
        <span>عنوان افتخار *</span>
        <input name="title" required maxlength="200" placeholder="مثال: نفر اول لیگ ربات مسیریاب">
      </label>
      <label class="field">
        <span>نوع مدال</span>
        <select name="medal">${MEDALS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>
      </label>
      <label class="field">
        <span>مرتبط با مسابقه</span>
        <select name="contestId">
          <option value="">— بدون مسابقه —</option>
          ${contestOptions(contests)}
        </select>
      </label>
      <label class="field narrow">
        <span>رتبه</span>
        <input type="number" name="rank" min="1" max="100" placeholder="—">
      </label>
      <label class="field">
        <span>تاریخ (میلادی)</span>
        <input type="date" name="achievedAt">
      </label>
      <label class="field span-all">
        <span>توضیح</span>
        <input name="note" maxlength="1000" placeholder="شرح کوتاه…">
      </label>
      <div class="form-actions span-all">
        <button class="btn btn-primary btn-sm" type="submit">ثبت افتخار</button>
      </div>
    </form>`;
}

function addManualStatForm() {
  return `
    <form id="manualForm" class="inline-form" novalidate>
      <label class="field span-all">
        <span>عنوان آمار *</span>
        <input name="label" required maxlength="120" placeholder="مثال: مسابقات غیررسمی داخل مدرسه">
        <small class="field-hint">این مقدار به سوابق واقعی اضافه می‌شود و در صفحه عمومی «آمار دستی» نامیده می‌شود.</small>
      </label>
      <label class="field narrow">
        <span>تعداد *</span>
        <input type="number" name="count" min="0" max="10000" value="1" required>
      </label>
      <label class="field span-all">
        <span>توضیح</span>
        <input name="note" maxlength="1000" placeholder="منبع یا توضیح این آمار…">
      </label>
      <div class="form-actions span-all">
        <button class="btn btn-primary btn-sm" type="submit">ثبت آمار دستی</button>
      </div>
    </form>`;
}

/* ---------- بخش‌ها ---------- */
function participationsHTML(items) {
  if (!items.length) {
    return emptyState("📝", "سوابقی ثبت نشده است", "از فرم بالا اولین مسابقه را به سوابق اضافه کنید.");
  }
  return `
    <div class="table-wrap"><table class="atable">
      <thead><tr>
        <th>مسابقه</th><th>تاریخ</th><th>وضعیت</th><th>رتبه</th><th>امتیاز</th><th>یادداشت</th><th>عملیات</th>
      </tr></thead>
      <tbody>
      ${items
        .map(
          (p) => `<tr data-pid="${p.id}">
            <td>
              <a class="row-link" href="#/contests/${p.contestId}"><b>${esc(p.contestTitle)}</b></a>
              <small class="sub">${esc(p.category || "")}</small>
            </td>
            <td>${esc(fmtDate(p.startsAt))}</td>
            <td>${statusBadge("participation", p.status)}</td>
            <td>${p.rank ? `<b class="accent">${fa(p.rank)}</b>` : "—"}</td>
            <td>${p.score !== null && p.score !== undefined ? fa(p.score) : "—"}</td>
            <td class="cell-note">${esc(p.note || "—")}</td>
            <td>
              <div class="row-actions">
                <button class="btn btn-ghost btn-xs" data-pedit="${p.id}">ویرایش</button>
                <button class="btn btn-ghost btn-xs danger" data-pdel="${p.id}">حذف</button>
              </div>
            </td>
          </tr>`
        )
        .join("")}
      </tbody>
    </table></div>`;
}

function honorsHTML(items) {
  if (!items.length) return emptyState("🏅", "افتخاری ثبت نشده است", "برگزیدگان مسابقات را اینجا اضافه کنید.");
  return `
    <div class="honor-admin-list">
      ${items
        .map(
          (h) => `<div class="honor-admin-row" data-hid="${h.id}">
            <span class="honor-medal">${statusBadge("medal", h.medal)}</span>
            <div class="honor-admin-body">
              <b>${esc(h.title)}</b>
              <small>
                ${h.contestTitle ? `🏁 ${esc(h.contestTitle)} • ` : ""}
                ${h.rank ? `رتبه ${fa(h.rank)} • ` : ""}
                ${h.achievedAt ? esc(fmtDate(h.achievedAt)) : ""}
                ${h.note ? ` • ${esc(h.note)}` : ""}
              </small>
            </div>
            <time>${esc(fmtDate(h.achievedAt || h.createdAt))}</time>
            <button class="btn btn-ghost btn-xs danger" data-hdel="${h.id}">حذف</button>
          </div>`
        )
        .join("")}
    </div>`;
}

function manualStatsHTML(items, student) {
  const list = items.length
    ? `<div class="honor-admin-list">${items
        .map(
          (m) => `<div class="honor-admin-row" data-mid="${m.id}">
            <span class="count-chip violet big">${fa(m.count)}</span>
            <div class="honor-admin-body">
              <b>${esc(m.label)}</b>
              <small>${esc(m.note || "بدون توضیح")}</small>
            </div>
            <time>${esc(fmtDate(m.createdAt))}</time>
            <div class="row-actions">
              <button class="btn btn-ghost btn-xs" data-medit="${m.id}">ویرایش</button>
              <button class="btn btn-ghost btn-xs danger" data-mdel="${m.id}">حذف</button>
            </div>
          </div>`
        )
        .join("")}</div>`
    : emptyState("🔢", "آمار دستی ثبت نشده است", "اگر دانش‌آموز خارج از سامانه مسابقه‌ای داشته، آن را اینجا ثبت کنید.");

  return `
    <div class="calc-note">
      <div class="calc-item"><b>${fa(student.realCount)}</b><span>سوابق واقعی</span></div>
      <span class="calc-op">+</span>
      <div class="calc-item violet"><b>${fa(student.manualCount)}</b><span>آمار دستی</span></div>
      <span class="calc-op">=</span>
      <div class="calc-item total"><b>${fa(student.totalParticipations)}</b><span>مجموع مسابقات</span></div>
    </div>
    ${list}
    <p class="muted small-note">اطلاعات ساختگی یا متناقض نمایش داده نمی‌شود: مجموع همیشه از جمع «سوابق واقعی + آمار دستی» محاسبه می‌شود.</p>`;
}

function infoHTML(s) {
  return `
    <form id="infoForm" class="inline-form" novalidate>
      <div class="form-grid">
        <label class="field"><span>نام *</span><input name="firstName" value="${esc(s.firstName)}" required></label>
        <label class="field"><span>نام خانوادگی *</span><input name="lastName" value="${esc(s.lastName)}" required></label>
        <label class="field"><span>شناسه اختصاصی</span><input name="code" value="${esc(s.code)}"></label>
        <label class="field">
          <span>پایه تحصیلی</span>
          <select name="grade">
            <option value="">—</option>
            ${GRADES.map((g) => `<option value="${esc(g)}" ${g === s.grade ? "selected" : ""}>${esc(g)}</option>`).join("")}
          </select>
        </label>
        <label class="field span-2"><span>نام مدرسه</span><input name="school" value="${esc(s.school || "")}" maxlength="120"></label>
        <label class="field span-2"><span>شماره تماس</span><input name="phone" value="${esc(s.phone || "")}" maxlength="20"></label>
        <label class="field span-2">
          <span>بیوگرافی عمومی</span>
          <textarea name="publicBio" rows="2" maxlength="2000">${esc(s.publicBio || "")}</textarea>
        </label>
        <label class="field span-2">
          <span>توضیحات مدیر (خصوصی)</span>
          <textarea name="notes" rows="4" maxlength="4000">${esc(s.notes || "")}</textarea>
        </label>
      </div>

      <label class="switch-row">
        <input type="checkbox" name="publicEnabled" ${s.publicEnabled ? "checked" : ""}>
        <span class="switch"></span>
        <div>
          <b>نمایش عمومی پروفایل</b>
          <small>تا زمانی که فعال نشود، هیچ اطلاعاتی از این دانش‌آموز در سایت منتشر نمی‌شود.</small>
        </div>
      </label>

      <div class="form-actions">
        <button class="btn btn-primary btn-sm" type="submit">ذخیره اطلاعات</button>
      </div>
    </form>`;
}

function timelineHTML(items) {
  if (!items.length) return emptyState("🕒", "تاریخچه‌ای ثبت نشده است");
  return `<div class="timeline admin-timeline">${items
    .map(
      (t) => `<div class="timeline-item">
        <span class="timeline-dot ${t.type === "honor" ? "registered" : t.type === "manual" ? "absent" : ""}"></span>
        <div class="timeline-body">
          <div class="timeline-head"><strong>${esc(t.title)}</strong></div>
          <div class="timeline-meta">${esc(fmtDateTime(t.date))}</div>
          ${t.detail ? `<p class="timeline-note">${esc(t.detail)}</p>` : ""}
        </div>
      </div>`
    )
    .join("")}</div>`;
}

/* ---------- رندر اصلی ---------- */
async function render(container, target) {
  const id = target.id;
  cache.studentId = id;
  const data = await get(`/api/admin/students/${id}`);
  const s = data.student;
  const contests = await loadContests();

  container.innerHTML = `
    <div class="page-tools">
      <a class="btn btn-ghost btn-sm" href="#/students">← بازگشت به فهرست</a>
      <div class="row-actions">
        <button class="btn btn-ghost btn-sm" id="editStudent">ویرایش اطلاعات</button>
        <button class="btn btn-ghost btn-sm ${s.publicEnabled ? "on" : ""}" id="togglePublic">
          ${s.publicEnabled ? "🌐 عمومی فعال" : "🔒 عمومی غیرفعال"}
        </button>
        <button class="btn btn-ghost btn-sm danger" id="deleteStudent">حذف دانش‌آموز</button>
      </div>
    </div>

    <section class="profile-admin">
      <div class="pa-head">
        <div class="avatar avatar-xl">${esc(s.firstName.charAt(0))}</div>
        <div class="pa-info">
          <div class="badge-row">
            <span class="chip mono">${esc(s.code)}</span>
            ${s.publicEnabled ? '<span class="abadge s-green">نمایش عمومی فعال</span>' : '<span class="abadge s-gray">عمومی نیست</span>'}
            ${s.school ? `<span class="chip">🏫 ${esc(s.school)}</span>` : ""}
            ${s.grade ? `<span class="chip">📚 ${esc(s.grade)}</span>` : ""}
          </div>
          <h2>${esc(s.fullName)}</h2>
          <p class="muted">ثبت‌شده در ${esc(fmtDateTime(s.createdAt))} • آخرین ویرایش ${esc(fmtRelativeSafe(s.updatedAt))}</p>
        </div>
        <div class="pa-stats">
          <div class="pa-stat"><b>${fa(s.realCount)}</b><span>سوابق واقعی</span></div>
          <div class="pa-stat violet"><b>${fa(s.manualCount)}</b><span>آمار دستی</span></div>
          <div class="pa-stat total"><b>${fa(s.totalParticipations)}</b><span>مجموع مسابقات</span></div>
          <div class="pa-stat amber"><b>${fa(s.honorCount)}</b><span>افتخار</span></div>
        </div>
      </div>

      ${s.notes ? `<div class="admin-note">📌 <b>یادداشت مدیر:</b> ${esc(s.notes)}</div>` : ""}
    </section>

    <div class="tabs" id="tabs">
      <button class="tab is-active" data-tab="parts">📝 سوابق مسابقات (${fa(data.participations.length)})</button>
      <button class="tab" data-tab="honors">🏅 افتخارات (${fa(data.honors.length)})</button>
      <button class="tab" data-tab="manual">🔢 آمار دستی</button>
      <button class="tab" data-tab="info">👤 اطلاعات و توضیحات</button>
      <button class="tab" data-tab="timeline">🕒 تاریخچه فعالیت‌ها</button>
    </div>

    <section class="panel tab-panel is-active" data-panel="parts">
      <header class="panel-head"><div><h3>افزودن سوابق مسابقه</h3><p>بدون نیاز به ثبت‌نام مجدد؛ مسابقه را انتخاب و وضعیت را ثبت کنید</p></div></header>
      <div class="panel-body">${addParticipationForm(contests)}</div>
      <div class="panel-body separated" id="partsList">${participationsHTML(data.participations)}</div>
    </section>

    <section class="panel tab-panel" data-panel="honors">
      <header class="panel-head"><div><h3>ثبت افتخار جدید</h3><p>رتبه‌ها و مدال‌های دانش‌آموز در تالار افتخارات نمایش داده می‌شود</p></div></header>
      <div class="panel-body">${addHonorForm(contests)}</div>
      <div class="panel-body separated" id="honorsList">${honorsHTML(data.honors)}</div>
    </section>

    <section class="panel tab-panel" data-panel="manual">
      <header class="panel-head"><div><h3>آمار دستی شرکت در مسابقات</h3><p>برای مسابقاتی که خارج از این سامانه برگزار شده‌اند</p></div></header>
      <div class="panel-body" id="manualBox">${manualStatsHTML(data.manualStats, s)}</div>
      <div class="panel-body separated">${addManualStatForm()}</div>
    </section>

    <section class="panel tab-panel" data-panel="info">
      <header class="panel-head"><div><h3>اطلاعات دانش‌آموز</h3><p>ویرایش مشخصات و تعیین نمایش عمومی</p></div></header>
      <div class="panel-body">${infoHTML(s)}</div>
    </section>

    <section class="panel tab-panel" data-panel="timeline">
      <header class="panel-head"><div><h3>تاریخچه فعالیت‌ها</h3><p>ترکیب سوابق مسابقات، افتخارات و آمارهای دستی</p></div></header>
      <div class="panel-body">${timelineHTML(data.timeline)}</div>
    </section>`;

  /* ---------- تب‌ها ---------- */
  container.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      container.querySelectorAll(".tab").forEach((t) => t.classList.toggle("is-active", t === tab));
      container.querySelectorAll(".tab-panel").forEach((p) =>
        p.classList.toggle("is-active", p.dataset.panel === tab.dataset.tab)
      );
    });
  });

  /* ---------- رویدادهای سوابق مسابقات ---------- */
  const partForm = container.querySelector("#partForm");
  partForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFieldErrors(partForm);
    const fd = new FormData(partForm);
    const btn = partForm.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      await post(`/api/admin/students/${id}/participations`, {
        contestId: fd.get("contestId"),
        status: fd.get("status"),
        rank: fd.get("rank") || null,
        score: fd.get("score") || null,
        note: fd.get("note"),
      });
      toast("سوابق مسابقه ثبت شد.");
      refresh();
    } catch (err) {
      if (!(err.errors && showFieldErrors(partForm, err.errors))) {
        toast(err.message || "ثبت ناموفق بود", "error");
      }
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- رویدادهای افتخارات ---------- */
  const honorForm = container.querySelector("#honorForm");
  honorForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFieldErrors(honorForm);
    const fd = new FormData(honorForm);
    const btn = honorForm.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      await post(`/api/admin/students/${id}/honors`, {
        title: fd.get("title"),
        medal: fd.get("medal"),
        contestId: fd.get("contestId") || null,
        rank: fd.get("rank") || null,
        note: fd.get("note"),
        achievedAt: fd.get("achievedAt") || null,
      });
      toast("افتخار ثبت شد.");
      honorForm.reset();
      refresh();
    } catch (err) {
      if (!(err.errors && showFieldErrors(honorForm, err.errors))) {
        toast(err.message || "ثبت ناموفق بود", "error");
      }
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- رویدادهای آمار دستی ---------- */
  const manualForm = container.querySelector("#manualForm");
  manualForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFieldErrors(manualForm);
    const fd = new FormData(manualForm);
    try {
      await post(`/api/admin/students/${id}/manual-stats`, {
        label: fd.get("label"),
        count: fd.get("count"),
        note: fd.get("note"),
      });
      toast("آمار دستی ثبت شد.");
      manualForm.reset();
      manualForm.querySelector('[name="count"]').value = 1;
      refresh();
    } catch (err) {
      if (!(err.errors && showFieldErrors(manualForm, err.errors))) {
        toast(err.message || "ثبت ناموفق بود", "error");
      }
    }
  });

  container.querySelectorAll("[data-mdel]").forEach((b) =>
    b.addEventListener("click", async () => {
      const ok = await confirmDialog("این رکورد آمار دستی حذف شود؟ مجموع مسابقات دانش‌آموز کاهش می‌یابد.", {
        danger: true, okText: "حذف شود",
      });
      if (!ok) return;
      try {
        await del(`/api/admin/manual-stats/${b.dataset.mdel}`);
        toast("رکورد حذف شد.");
        refresh();
      } catch (err) { toast(err.message, "error"); }
    })
  );

  container.querySelectorAll("[data-medit]").forEach((b) =>
    b.addEventListener("click", async () => {
      const item = data.manualStats.find((m) => String(m.id) === String(b.dataset.medit));
      if (!item) return;
      openModal({
        title: "ویرایش آمار دستی",
        width: 460,
        body: `
          <form id="editManual">
            <label class="field"><span>عنوان</span><input name="label" value="${esc(item.label)}" required></label>
            <label class="field"><span>تعداد</span><input type="number" name="count" min="0" value="${item.count}" required></label>
            <label class="field"><span>توضیح</span><input name="note" value="${esc(item.note || "")}"></label>
          </form>`,
        footer: `
          <button class="btn btn-ghost" data-act="cancel">انصراف</button>
          <button class="btn btn-primary" data-act="save">ذخیره</button>`,
        onMount: (overlay, close) => {
          overlay.querySelector('[data-act="cancel"]').onclick = close;
          overlay.querySelector('[data-act="save"]').onclick = async () => {
            const fd = new FormData(overlay.querySelector("#editManual"));
            try {
              await put(`/api/admin/manual-stats/${item.id}`, {
                label: fd.get("label"), count: fd.get("count"), note: fd.get("note"),
              });
              close();
              toast("آمار دستی به‌روزرسانی شد.");
              refresh();
            } catch (err) { toast(err.message, "error"); }
          };
        },
      });
    })
  );

  /* ---------- حذف سوابق و افتخارات ---------- */
  container.querySelectorAll("[data-pdel]").forEach((b) =>
    b.addEventListener("click", async () => {
      const ok = await confirmDialog("این سوابق مسابقه حذف شود؟", { danger: true, okText: "حذف شود" });
      if (!ok) return;
      try {
        await del(`/api/admin/participations/${b.dataset.pdel}`);
        toast("سوابق حذف شد.");
        refresh();
      } catch (err) { toast(err.message, "error"); }
    })
  );

  container.querySelectorAll("[data-hdel]").forEach((b) =>
    b.addEventListener("click", async () => {
      const ok = await confirmDialog("این افتخار حذف شود؟", { danger: true, okText: "حذف شود" });
      if (!ok) return;
      try {
        await del(`/api/admin/honors/${b.dataset.hdel}`);
        toast("افتخار حذف شد.");
        refresh();
      } catch (err) { toast(err.message, "error"); }
    })
  );

  /* ---------- ویرایش سوابق (مودال) ---------- */
  container.querySelectorAll("[data-pedit]").forEach((b) =>
    b.addEventListener("click", async () => {
      const item = data.participations.find((p) => String(p.id) === String(b.dataset.pedit));
      if (!item) return;
      openModal({
        title: `ویرایش سوابق «${item.contestTitle}»`,
        width: 520,
        body: `
          <form id="editPart">
            <div class="form-grid">
              <label class="field span-2"><span>مسابقه</span>
                <select name="contestId">${contestOptions(contests, item.contestId)}</select>
              </label>
              <label class="field"><span>وضعیت حضور</span>
                <select name="status">
                  ${PARTICIPATION_STATUS.map(
                    ([v, l]) => `<option value="${v}" ${v === item.status ? "selected" : ""}>${l}</option>`
                  ).join("")}
                </select>
              </label>
              <label class="field"><span>رتبه</span>
                <input type="number" name="rank" min="1" value="${item.rank ?? ""}">
              </label>
              <label class="field"><span>امتیاز</span>
                <input type="number" name="score" min="0" value="${item.score ?? ""}">
              </label>
              <label class="field span-2"><span>یادداشت</span>
                <input name="note" value="${esc(item.note || "")}" maxlength="1000">
              </label>
            </div>
          </form>`,
        footer: `
          <button class="btn btn-ghost" data-act="cancel">انصراف</button>
          <button class="btn btn-primary" data-act="save">ذخیره تغییرات</button>`,
        onMount: (overlay, close) => {
          overlay.querySelector('[data-act="cancel"]').onclick = close;
          overlay.querySelector('[data-act="save"]').onclick = async () => {
            const fd = new FormData(overlay.querySelector("#editPart"));
            try {
              await put(`/api/admin/participations/${item.id}`, {
                contestId: fd.get("contestId"),
                status: fd.get("status"),
                rank: fd.get("rank") || null,
                score: fd.get("score") || null,
                note: fd.get("note"),
              });
              close();
              toast("سوابق به‌روزرسانی شد.");
              refresh();
            } catch (err) { toast(err.message, "error"); }
          };
        },
      });
    })
  );

  /* ---------- اطلاعات ---------- */
  const infoForm = container.querySelector("#infoForm");
  infoForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFieldErrors(infoForm);
    const fd = new FormData(infoForm);
    try {
      await put(`/api/admin/students/${id}`, {
        firstName: fd.get("firstName"),
        lastName: fd.get("lastName"),
        code: fd.get("code"),
        grade: fd.get("grade"),
        school: fd.get("school"),
        phone: fd.get("phone"),
        publicBio: fd.get("publicBio"),
        notes: fd.get("notes"),
        publicEnabled: fd.get("publicEnabled") === "on",
      });
      toast("اطلاعات ذخیره شد.");
      refresh();
    } catch (err) {
      if (!(err.errors && showFieldErrors(infoForm, err.errors))) toast(err.message, "error");
    }
  });

  container.querySelector("#editStudent").addEventListener("click", () => {
    container.querySelector('[data-tab="info"]').click();
    infoForm.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  container.querySelector("#togglePublic").addEventListener("click", async () => {
    try {
      await put(`/api/admin/students/${id}`, {
        firstName: s.firstName,
        lastName: s.lastName,
        code: s.code,
        grade: s.grade,
        school: s.school,
        phone: s.phone,
        publicBio: s.publicBio,
        notes: s.notes,
        publicEnabled: !s.publicEnabled,
      });
      toast(s.publicEnabled ? "نمایش عمومی غیرفعال شد." : "پروفایل عمومی فعال شد.");
      refresh();
    } catch (err) { toast(err.message, "error"); }
  });

  container.querySelector("#deleteStudent").addEventListener("click", async () => {
    const ok = await confirmDialog(
      `«${s.fullName}» و تمام سوابق، افتخارات و آمارهای او حذف شود؟ این عملیات برگشت‌پذیر نیست.`,
      { title: "حذف دانش‌آموز", danger: true, okText: "حذف کامل" }
    );
    if (!ok) return;
    try {
      await del(`/api/admin/students/${id}`);
      toast("دانش‌آموز حذف شد.");
      location.hash = "#/students";
    } catch (err) { toast(err.message, "error"); }
  });

  /* ---------- بازخوانی داده‌ها ---------- */
  async function refresh() {
    const fresh = await get(`/api/admin/students/${id}`);
    container.querySelector("#partsList").innerHTML = participationsHTML(fresh.participations);
    container.querySelector("#honorsList").innerHTML = honorsHTML(fresh.honors);
    container.querySelector("#manualBox").innerHTML = manualStatsHTML(fresh.manualStats, fresh.student);

    // شمارنده‌های تب و آمار سربرگ
    container.querySelector('[data-tab="parts"]').textContent = `📝 سوابق مسابقات (${fa(fresh.participations.length)})`;
    container.querySelector('[data-tab="honors"]').textContent = `🏅 افتخارات (${fa(fresh.honors.length)})`;
    const stats = container.querySelectorAll(".pa-stat b");
    if (stats.length === 4) {
      stats[0].textContent = fa(fresh.student.realCount);
      stats[1].textContent = fa(fresh.student.manualCount);
      stats[2].textContent = fa(fresh.student.totalParticipations);
      stats[3].textContent = fa(fresh.student.honorCount);
    }
    bindListEvents(fresh);
  }

  function bindListEvents(fresh) {
    container.querySelectorAll("[data-pdel]").forEach((b) => {
      b.onclick = async () => {
        const ok = await confirmDialog("این سوابق مسابقه حذف شود؟", { danger: true, okText: "حذف شود" });
        if (!ok) return;
        try { await del(`/api/admin/participations/${b.dataset.pdel}`); toast("سوابق حذف شد."); refresh(); }
        catch (err) { toast(err.message, "error"); }
      };
    });
    container.querySelectorAll("[data-hdel]").forEach((b) => {
      b.onclick = async () => {
        const ok = await confirmDialog("این افتخار حذف شود؟", { danger: true, okText: "حذف شود" });
        if (!ok) return;
        try { await del(`/api/admin/honors/${b.dataset.hdel}`); toast("افتخار حذف شد."); refresh(); }
        catch (err) { toast(err.message, "error"); }
      };
    });
    container.querySelectorAll("[data-mdel]").forEach((b) => {
      b.onclick = async () => {
        const ok = await confirmDialog("این رکورد آمار دستی حذف شود؟", { danger: true, okText: "حذف شود" });
        if (!ok) return;
        try { await del(`/api/admin/manual-stats/${b.dataset.mdel}`); toast("رکورد حذف شد."); refresh(); }
        catch (err) { toast(err.message, "error"); }
      };
    });
  }
}

function fmtRelativeSafe(v) {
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

export default { title, render };
