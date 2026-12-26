/* views/contests.js — فهرست، ایجاد، ویرایش و حذف مسابقات */
import { get, post, put, del } from "../api.js";
import { fa, esc, fmtDateTime, toast, openModal, confirmDialog, emptyState, statusBadge, showFieldErrors, clearFieldErrors, toLocalInput } from "../ui.js";

const title = "مسابقات";

const state = { status: "", q: "" };

function contestFormHTML(c) {
  const s = c || {};
  return `
    <form id="contestForm" novalidate>
      <div class="form-grid">
        <label class="field span-2">
          <span>عنوان مسابقه *</span>
          <input name="title" value="${esc(s.title || "")}" required maxlength="200" placeholder="مثال: لیگ ربات مسیریاب">
        </label>
        <label class="field">
          <span>دسته‌بندی</span>
          <input name="category" value="${esc(s.category || "رباتیک")}" maxlength="60" list="catList">
          <datalist id="catList">
            <option value="رباتیک"><option value="هوش مصنوعی"><option value="برنامه‌نویسی">
            <option value="مکاترونیک"><option value="عمومی">
          </datalist>
        </label>
        <label class="field">
          <span>سطح دشواری</span>
          <select name="difficulty">
            ${["مبتدی", "متوسط", "پیشرفته", "حرفه‌ای"].map(
              (d) => `<option ${d === (s.difficulty || "متوسط") ? "selected" : ""}>${d}</option>`
            ).join("")}
          </select>
        </label>
        <label class="field">
          <span>وضعیت *</span>
          <select name="status">
            ${[
              ["active", "فعال"], ["ended", "پایان‌یافته"],
              ["draft", "پیش‌نویس"], ["cancelled", "لغوشده"],
            ].map(([v, l]) => `<option value="${v}" ${v === (s.status || "draft") ? "selected" : ""}>${l}</option>`).join("")}
          </select>
        </label>
        <label class="field">
          <span>مکان برگزاری</span>
          <input name="location" value="${esc(s.location || "")}" maxlength="200" placeholder="آزمایشگاه، سالن…">
        </label>
        <label class="field">
          <span>زمان شروع</span>
          <input type="datetime-local" name="startsAt" value="${toLocalInput(s.startsAt)}">
        </label>
        <label class="field">
          <span>زمان پایان</span>
          <input type="datetime-local" name="endsAt" value="${toLocalInput(s.endsAt)}">
        </label>
        <label class="field span-2">
          <span>خلاصه (نمایش در کارت مسابقه)</span>
          <input name="summary" value="${esc(s.summary || "")}" maxlength="400" placeholder="یک جمله کوتاه درباره چالش…">
        </label>
        <label class="field span-2">
          <span>توضیحات مسابقه</span>
          <textarea name="description" rows="5" maxlength="20000" placeholder="معرفی کامل چالش، مهارت‌های لازم و خروجی مورد انتظار…">${esc(s.description || "")}</textarea>
        </label>
        <label class="field span-2">
          <span>قوانین و شرایط شرکت</span>
          <textarea name="rules" rows="5" maxlength="20000" placeholder="هر بند در یک خط…">${esc(s.rules || "")}</textarea>
        </label>
        <label class="field span-2">
          <span>زمان‌بندی</span>
          <textarea name="schedule" rows="4" maxlength="8000" placeholder="مراحل، مهلت‌ها و جلسات…">${esc(s.schedule || "")}</textarea>
        </label>
      </div>
    </form>`;
}

function openContestModal({ contest = null, onSaved }) {
  const isEdit = !!contest;
  openModal({
    title: isEdit ? `ویرایش «${contest.title}»` : "ایجاد مسابقه جدید",
    width: 720,
    body: contestFormHTML(contest),
    footer: `
      <button class="btn btn-ghost" data-act="cancel">انصراف</button>
      <button class="btn btn-primary" data-act="save">${isEdit ? "ذخیره تغییرات" : "ایجاد مسابقه"}</button>`,
    onMount: (overlay, close) => {
      const form = overlay.querySelector("#contestForm");
      overlay.querySelector('[data-act="cancel"]').onclick = close;
      overlay.querySelector('[data-act="save"]').onclick = async (e) => {
        clearFieldErrors(form);
        const fd = new FormData(form);
        const payload = {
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
        };
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = "در حال ذخیره…";
        try {
          if (isEdit) await put(`/api/admin/contests/${contest.id}`, payload);
          else await post("/api/admin/contests", payload);
          close();
          toast(isEdit ? "مسابقه به‌روزرسانی شد." : `مسابقه «${payload.title}» ایجاد شد.`);
          onSaved();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = isEdit ? "ذخیره تغییرات" : "ایجاد مسابقه";
          if (!(err.errors && showFieldErrors(form, err.errors))) toast(err.message || "ذخیره ناموفق بود", "error");
        }
      };
    },
  });
}

async function load(container) {
  const box = container.querySelector("#contestsTable");
  const params = new URLSearchParams();
  if (state.status) params.set("status", state.status);
  if (state.q) params.set("q", state.q);
  box.innerHTML = `<div class="skeleton">${'<div class="skeleton-row"></div>'.repeat(6)}</div>`;

  try {
    const data = await get(`/api/admin/contests?${params.toString()}`);
    if (!data.items.length) {
      box.innerHTML = emptyState("🏁", "مسابقه‌ای پیدا نشد", state.q || state.status ? "فیلتر را تغییر دهید." : "اولین مسابقه را بسازید.");
      return;
    }

    box.innerHTML = `
      <div class="table-wrap"><table class="atable">
        <thead><tr>
          <th>مسابقه</th><th>دسته</th><th>وضعیت</th><th>زمان شروع</th><th>زمان پایان</th>
          <th>شرکت‌کنندگان</th><th>عملیات</th>
        </tr></thead>
        <tbody>
        ${data.items
          .map(
            (c) => `<tr data-id="${c.id}">
              <td>
                <a class="row-link" href="#/contests/${c.id}"><b>${esc(c.title)}</b></a>
                <small class="sub">${esc(c.summary || "").slice(0, 60)}</small>
              </td>
              <td><span class="chip">${esc(c.category)}</span></td>
              <td>${statusBadge("contest", c.status)}</td>
              <td>${esc(fmtDateTime(c.startsAt))}</td>
              <td>${esc(fmtDateTime(c.endsAt))}</td>
              <td><span class="count-chip cyan">${fa(c.participantCount)}</span></td>
              <td>
                <div class="row-actions">
                  <a class="btn btn-ghost btn-xs" href="#/contests/${c.id}">شرکت‌کنندگان</a>
                  <button class="btn btn-ghost btn-xs" data-edit="${c.id}">ویرایش</button>
                  <button class="btn btn-ghost btn-xs danger" data-del="${c.id}">حذف</button>
                </div>
              </td>
            </tr>`
          )
          .join("")}
        </tbody>
      </table></div>`;

    box.querySelectorAll("[data-edit]").forEach((b) =>
      b.addEventListener("click", () => {
        const c = data.items.find((x) => x.id === Number(b.dataset.edit));
        openContestModal({ contest: c, onSaved: () => load(container) });
      })
    );

    box.querySelectorAll("[data-del]").forEach((b) =>
      b.addEventListener("click", async () => {
        const c = data.items.find((x) => x.id === Number(b.dataset.del));
        const ok = await confirmDialog(
          `مسابقه «${c?.title}» حذف شود؟ تمام سوابق شرکت‌کنندگان آن نیز حذف می‌شود و این عملیات برگشت‌پذیر نیست.`,
          { title: "حذف مسابقه", danger: true, okText: "حذف شود" }
        );
        if (!ok) return;
        try {
          await del(`/api/admin/contests/${b.dataset.del}`);
          toast("مسابقه حذف شد.");
          load(container);
        } catch (err) { toast(err.message, "error"); }
      })
    );
  } catch (err) {
    box.innerHTML = `<div class="admin-alert error"><div><b>خطا</b><p>${esc(err.message)}</p></div></div>`;
  }
}

async function render(container) {
  container.innerHTML = `
    <div class="page-tools">
      <div>
        <h2>مدیریت مسابقات</h2>
        <p class="muted">ایجاد، ویرایش، تعیین وضعیت و مدیریت شرکت‌کنندگان مسابقات انجمن</p>
      </div>
      <button class="btn btn-primary" id="addContest">+ ایجاد مسابقه جدید</button>
    </div>

    <section class="panel">
      <div class="filter-row">
        <div class="search-box"><input type="search" id="fSearch" placeholder="جست‌وجو در عنوان یا دسته‌بندی…" value="${esc(state.q)}"></div>
        <div class="segmented" id="statusSeg">
          <button data-status="" class="${state.status === "" ? "is-active" : ""}">همه</button>
          <button data-status="active" class="${state.status === "active" ? "is-active" : ""}">فعال</button>
          <button data-status="ended" class="${state.status === "ended" ? "is-active" : ""}">پایان‌یافته</button>
          <button data-status="draft" class="${state.status === "draft" ? "is-active" : ""}">پیش‌نویس</button>
          <button data-status="cancelled" class="${state.status === "cancelled" ? "is-active" : ""}">لغوشده</button>
        </div>
      </div>
      <div id="contestsTable"></div>
    </section>`;

  let deb;
  container.querySelector("#fSearch").addEventListener("input", (e) => {
    clearTimeout(deb);
    deb = setTimeout(() => { state.q = e.target.value.trim(); load(container); }, 320);
  });

  container.querySelectorAll("#statusSeg [data-status]").forEach((b) =>
    b.addEventListener("click", () => {
      state.status = b.dataset.status;
      container.querySelectorAll("#statusSeg [data-status]").forEach((x) =>
        x.classList.toggle("is-active", x === b)
      );
      load(container);
    })
  );

  container.querySelector("#addContest").addEventListener("click", () =>
    openContestModal({ onSaved: () => load(container) })
  );

  await load(container);
}

export default { title, render };
