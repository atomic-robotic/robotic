/* views/contest-detail.js — جزئیات مسابقه، شرکت‌کنندگان و ثبت نتایج */
import { get, post, put, del } from "../api.js";
import {
  fa, esc, fmtDateTime, toast, openModal, confirmDialog, emptyState,
  statusBadge, showFieldErrors, clearFieldErrors, toLocalInput,
} from "../ui.js";

const title = "جزئیات مسابقه";
const PARTICIPATION_STATUS = [
  ["registered", "ثبت‌نام‌شده"], ["present", "حاضر"], ["absent", "غایب"], ["disqualified", "رد صلاحیت"],
];

async function render(container, target) {
  const id = target.id;
  let data = await get(`/api/admin/contests/${id}`);
  let contest = data.contest;

  container.innerHTML = `
    <div class="page-tools">
      <a class="btn btn-ghost btn-sm" href="#/contests">← بازگشت به فهرست</a>
      <div class="row-actions">
        ${contest.slug ? `<a class="btn btn-ghost btn-sm" href="/contests/${encodeURIComponent(contest.slug)}" target="_blank">🌐 مشاهده صفحه عمومی</a>` : ""}
        <button class="btn btn-ghost btn-sm" id="editContest">ویرایش مسابقه</button>
        <button class="btn btn-ghost btn-sm danger" id="delContest">حذف مسابقه</button>
      </div>
    </div>

    <section class="profile-admin">
      <div class="pa-head">
        <div class="contest-big-ico">🏁</div>
        <div class="pa-info">
          <div class="badge-row">
            <span id="cStatusBadge">${statusBadge("contest", contest.status)}</span>
            <span class="chip">${esc(contest.category)}</span>
            <span class="chip">سطح: ${esc(contest.difficulty)}</span>
            ${contest.location ? `<span class="chip">📍 ${esc(contest.location)}</span>` : ""}
          </div>
          <h2>${esc(contest.title)}</h2>
          <p class="muted">
            شروع: ${esc(fmtDateTime(contest.startsAt))} • پایان: ${esc(fmtDateTime(contest.endsAt))}
          </p>
        </div>
        <div class="pa-stats">
          <div class="pa-stat"><b>${fa(contest.participantCount)}</b><span>شرکت‌کننده</span></div>
          <div class="pa-stat violet"><b>${fa(contest.presentCount)}</b><span>حاضر</span></div>
        </div>
      </div>
      ${contest.summary ? `<div class="admin-note">📝 <b>خلاصه:</b> ${esc(contest.summary)}</div>` : ""}
    </section>

    <div class="tabs" id="tabs">
      <button class="tab is-active" data-tab="info">⚙️ اطلاعات مسابقه</button>
      <button class="tab" data-tab="parts">👥 شرکت‌کنندگان و نتایج (${fa(contest.participantCount)})</button>
    </div>

    <section class="panel tab-panel is-active" data-panel="info">
      <header class="panel-head"><div><h3>ویرایش اطلاعات</h3><p>توضیحات، قوانین، زمان‌بندی و وضعیت مسابقه</p></div></header>
      <div class="panel-body">
        <form id="cForm" novalidate>
          <div class="form-grid">
            <label class="field span-2"><span>عنوان *</span><input name="title" value="${esc(contest.title)}" required></label>
            <label class="field"><span>دسته‌بندی</span><input name="category" value="${esc(contest.category)}"></label>
            <label class="field"><span>سطح دشواری</span><input name="difficulty" value="${esc(contest.difficulty)}"></label>
            <label class="field">
              <span>وضعیت</span>
              <select name="status">
                ${[["active", "فعال"], ["ended", "پایان‌یافته"], ["draft", "پیش‌نویس"], ["cancelled", "لغوشده"]]
                  .map(([v, l]) => `<option value="${v}" ${v === contest.status ? "selected" : ""}>${l}</option>`).join("")}
              </select>
            </label>
            <label class="field"><span>مکان</span><input name="location" value="${esc(contest.location || "")}"></label>
            <label class="field"><span>زمان شروع</span><input type="datetime-local" name="startsAt" value="${toLocalInput(contest.startsAt)}"></label>
            <label class="field"><span>زمان پایان</span><input type="datetime-local" name="endsAt" value="${toLocalInput(contest.endsAt)}"></label>
            <label class="field span-2"><span>خلاصه</span><input name="summary" value="${esc(contest.summary || "")}" maxlength="400"></label>
            <label class="field span-2"><span>توضیحات</span><textarea name="description" rows="5">${esc(contest.description || "")}</textarea></label>
            <label class="field span-2"><span>قوانین</span><textarea name="rules" rows="5">${esc(contest.rules || "")}</textarea></label>
            <label class="field span-2"><span>زمان‌بندی</span><textarea name="schedule" rows="4">${esc(contest.schedule || "")}</textarea></label>
          </div>
          <div class="form-actions">
            <button class="btn btn-primary btn-sm" type="submit">ذخیره تغییرات</button>
          </div>
        </form>
      </div>
    </section>

    <section class="panel tab-panel" data-panel="parts">
      <header class="panel-head">
        <div><h3>افزودن شرکت‌کننده</h3><p>جست‌وجوی دانش‌آموز و ثبت حضور، امتیاز و رتبه</p></div>
      </header>
      <div class="panel-body">
        <div class="student-picker">
          <div class="search-box big">
            <input type="search" id="pickSearch" placeholder="نام، نام خانوادگی یا شناسه دانش‌آموز را تایپ کنید…" autocomplete="off">
          </div>
          <div class="picker-results" id="pickResults" hidden></div>
        </div>
        <div id="partsList" class="separated-top"></div>
      </div>
    </section>`;

  /* ---------- تب‌ها ---------- */
  container.querySelectorAll(".tab").forEach((tab) =>
    tab.addEventListener("click", () => {
      container.querySelectorAll(".tab").forEach((t) => t.classList.toggle("is-active", t === tab));
      container.querySelectorAll(".tab-panel").forEach((p) =>
        p.classList.toggle("is-active", p.dataset.panel === tab.dataset.tab)
      );
    })
  );

  /* ---------- ویرایش مسابقه ---------- */
  const cForm = container.querySelector("#cForm");
  cForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFieldErrors(cForm);
    const fd = new FormData(cForm);
    try {
      const res = await put(`/api/admin/contests/${id}`, {
        title: fd.get("title"),
        category: fd.get("category"),
        difficulty: fd.get("difficulty"),
        status: fd.get("status"),
        location: fd.get("location"),
        startsAt: fd.get("startsAt") || null,
        endsAt: fd.get("endsAt") || null,
        summary: fd.get("summary"),
        description: fd.get("description"),
        rules: fd.get("rules"),
        schedule: fd.get("schedule"),
      });
      toast("اطلاعات مسابقه ذخیره شد.");
      if (res.slug) {
        const link = container.querySelector('a[href^="/contests/"]');
        if (link) link.href = `/contests/${encodeURIComponent(res.slug)}`;
      }
      data = await get(`/api/admin/contests/${id}`);
      contest = data.contest;
      container.querySelector("#cStatusBadge").innerHTML = statusBadge("contest", contest.status);
    } catch (err) {
      if (!(err.errors && showFieldErrors(cForm, err.errors))) toast(err.message, "error");
    }
  });

  container.querySelector("#editContest").addEventListener("click", () => {
    container.querySelector('[data-tab="info"]').click();
    cForm.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  container.querySelector("#delContest").addEventListener("click", async () => {
    const ok = await confirmDialog(
      `مسابقه «${contest.title}» و تمام سوابق شرکت‌کنندگان آن حذف شود؟`,
      { title: "حذف مسابقه", danger: true, okText: "حذف شود" }
    );
    if (!ok) return;
    try {
      await del(`/api/admin/contests/${id}`);
      toast("مسابقه حذف شد.");
      location.hash = "#/contests";
    } catch (err) { toast(err.message, "error"); }
  });

  /* ---------- فهرست شرکت‌کنندگان ---------- */
  function participantRows(items) {
    if (!items.length) {
      return emptyState("👥", "شرکت‌کننده‌ای ثبت نشده است", "با جست‌وجوی نام دانش‌آموز، او را به مسابقه اضافه کنید.");
    }
    return `
      <div class="table-wrap"><table class="atable">
        <thead><tr>
          <th>دانش‌آموز</th><th>مدرسه</th><th>وضعیت حضور</th><th>رتبه</th><th>امتیاز</th><th>یادداشت</th><th></th>
        </tr></thead>
        <tbody>
        ${items
          .map(
            (p) => `<tr data-pid="${p.id}">
              <td>
                <a class="row-link" href="#/students/${p.studentId}"><b>${esc(p.name)}</b></a>
                <small class="sub mono">${esc(p.code)}</small>
              </td>
              <td>${esc(p.school || "—")}<small class="sub">${esc(p.grade || "")}</small></td>
              <td>
                <select class="input mini" data-f="status">
                  ${PARTICIPATION_STATUS.map(
                    ([v, l]) => `<option value="${v}" ${v === p.status ? "selected" : ""}>${l}</option>`
                  ).join("")}
                </select>
              </td>
              <td><input class="input mini num" type="number" min="1" data-f="rank" value="${p.rank ?? ""}" placeholder="—"></td>
              <td><input class="input mini num" type="number" min="0" data-f="score" value="${p.score ?? ""}" placeholder="—"></td>
              <td><input class="input mini wide" data-f="note" value="${esc(p.note || "")}" placeholder="یادداشت…"></td>
              <td>
                <div class="row-actions">
                  <button class="btn btn-ghost btn-xs" data-save="${p.id}">ذخیره</button>
                  <button class="btn btn-ghost btn-xs danger" data-rm="${p.id}">حذف</button>
                </div>
              </td>
            </tr>`
          )
          .join("")}
        </tbody>
      </table></div>
      <p class="muted small-note">رتبه و امتیاز پس از ذخیره، در صفحه عمومی مسابقه (فقط پس از اتمام مسابقه) نمایش داده می‌شود.</p>`;
  }

  async function refreshParts() {
    data = await get(`/api/admin/contests/${id}`);
    contest = data.contest;
    container.querySelector("#partsList").innerHTML = participantRows(data.participants);
    container.querySelector('[data-tab="parts"]').textContent = `👥 شرکت‌کنندگان و نتایج (${fa(contest.participantCount)})`;
    const stats = container.querySelectorAll(".pa-stat b");
    if (stats.length === 2) {
      stats[0].textContent = fa(contest.participantCount);
      stats[1].textContent = fa(contest.presentCount);
    }
    bindPartEvents();
  }

  function bindPartEvents() {
    container.querySelectorAll("[data-save]").forEach((b) => {
      b.onclick = async () => {
        const row = b.closest("tr");
        const pid = b.dataset.save;
        const getVal = (f) => row.querySelector(`[data-f="${f}"]`).value;
        b.disabled = true;
        try {
          await put(`/api/admin/participations/${pid}`, {
            status: getVal("status"),
            rank: getVal("rank") || null,
            score: getVal("score") || null,
            note: getVal("note"),
          });
          toast("نتیجه ذخیره شد.");
          refreshParts();
        } catch (err) {
          b.disabled = false;
          toast(err.message, "error");
        }
      };
    });

    container.querySelectorAll("[data-rm]").forEach((b) => {
      b.onclick = async () => {
        const ok = await confirmDialog("این شرکت‌کننده از مسابقه حذف شود؟", { danger: true, okText: "حذف شود" });
        if (!ok) return;
        try {
          await del(`/api/admin/participations/${b.dataset.rm}`);
          toast("شرکت‌کننده حذف شد.");
          refreshParts();
        } catch (err) { toast(err.message, "error"); }
      };
    });
  }

  container.querySelector("#partsList").innerHTML = participantRows(data.participants);
  bindPartEvents();

  /* ---------- انتخاب دانش‌آموز ---------- */
  const pickSearch = container.querySelector("#pickSearch");
  const pickResults = container.querySelector("#pickResults");
  let pickTimer;

  pickSearch.addEventListener("input", () => {
    clearTimeout(pickTimer);
    const q = pickSearch.value.trim();
    if (q.length < 1) {
      pickResults.hidden = true;
      return;
    }
    pickTimer = setTimeout(async () => {
      try {
        const res = await get(`/api/admin/students/quick-search?q=${encodeURIComponent(q)}`);
        if (!res.items.length) {
          pickResults.hidden = false;
          pickResults.innerHTML = `<div class="picker-empty">دانش‌آموزی با این عبارت پیدا نشد. از بخش دانش‌آموزان ابتدا پروفایل بسازید.</div>`;
          return;
        }
        pickResults.hidden = false;
        pickResults.innerHTML = res.items
          .map(
            (s) => `<button class="picker-item" data-sid="${s.id}">
              <span class="picker-avatar">${esc(s.firstName.charAt(0))}</span>
              <span class="picker-main">
                <b>${esc(s.fullName)}</b>
                <small>${esc(s.code)} • ${esc(s.school || "—")} • ${esc(s.grade || "—")}</small>
              </span>
              <span class="picker-meta">${fa(s.totalParticipations)} مسابقه</span>
            </button>`
          )
          .join("");

        pickResults.querySelectorAll("[data-sid]").forEach((btn) => {
          btn.onclick = async () => {
            btn.disabled = true;
            try {
              await post(`/api/admin/contests/${id}/participants`, {
                studentId: Number(btn.dataset.sid),
                status: "registered",
              });
              toast("به فهرست شرکت‌کنندگان اضافه شد.");
              pickSearch.value = "";
              pickResults.hidden = true;
              refreshParts();
            } catch (err) {
              btn.disabled = false;
              toast(err.message, "error");
            }
          };
        });
      } catch (err) {
        toast(err.message, "error");
      }
    }, 280);
  });

  document.addEventListener("click", (e) => {
    if (!container.contains(e.target)) return;
    if (!e.target.closest(".student-picker")) pickResults.hidden = true;
  });
}

export default { title, render, crumbs: (t) => [{ label: "مسابقات", href: "#/contests" }, { label: "جزئیات" }] };
