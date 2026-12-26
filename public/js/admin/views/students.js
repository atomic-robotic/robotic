/* views/students.js — فهرست، جست‌وجو، ایجاد، ویرایش و حذف دانش‌آموزان */
import { get, post, put, del } from "../api.js";
import { fa, esc, toast, openModal, confirmDialog, emptyState, pagination, showFieldErrors, clearFieldErrors } from "../ui.js";

const title = "دانش‌آموزان";

const GRADES = ["اول", "دوم", "سوم", "چهارم", "پنجم", "ششم", "هفتم", "هشتم", "نهم", "دهم", "یازدهم", "دوازدهم", "فارغ‌التحصیل"];

const state = { q: "", school: "", grade: "", visibility: "", sort: "newest", page: 1 };

function studentFormHTML(student, filters) {
  const schools = (filters?.schools || []).map(
    (s) => `<option value="${esc(s)}" ${s === (student?.school || "") ? "selected" : ""}>${esc(s)}</option>`
  );
  const grades = GRADES.map(
    (g) => `<option value="${esc(g)}" ${g === (student?.grade || "") ? "selected" : ""}>${esc(g)}</option>`
  );
  const s = student || {};
  return `
    <form id="studentForm" novalidate>
      <div class="form-grid">
        <label class="field">
          <span>نام *</span>
          <input name="firstName" value="${esc(s.firstName || "")}" required maxlength="80" placeholder="مثال: محمد">
        </label>
        <label class="field">
          <span>نام خانوادگی *</span>
          <input name="lastName" value="${esc(s.lastName || "")}" required maxlength="80" placeholder="مثال: رضایی">
        </label>
        <label class="field">
          <span>شناسه اختصاصی</span>
          <input name="code" value="${esc(s.code || "")}" maxlength="30" placeholder="خالی بگذارید تا خودکار ساخته شود">
          <small class="field-hint">در صورت خالی بودن: RB-0001</small>
        </label>
        <label class="field">
          <span>پایه تحصیلی</span>
          <select name="grade">
            <option value="">— انتخاب کنید —</option>
            ${grades}
          </select>
        </label>
        <label class="field span-2">
          <span>نام مدرسه</span>
          <input name="school" value="${esc(s.school || "")}" maxlength="120" list="schoolList"
                 placeholder="نام مدرسه را تایپ کنید یا از فهرست انتخاب کنید">
          <datalist id="schoolList">${schools}</datalist>
        </label>
        <label class="field span-2">
          <span>شماره تماس (اختیاری)</span>
          <input name="phone" value="${esc(s.phone || "")}" maxlength="20" placeholder="0912...">
        </label>
        <label class="field">
          <span>تعداد مسابقاتی که شرکت کرده (دستی)</span>
          <input name="manualCompetitions" type="number" min="0" max="999" value="${esc(s.manualCompetitions ?? 0)}" placeholder="0">
          <small class="hint">این عدد توسط مدیر تعیین می‌شود و در لیست نمایش داده می‌شود.</small>
        </label>
        <label class="field">
          <span>بیوگرافی عمومی (اختیاری)</span>
          <input name="publicBio" value="${esc(s.publicBio || "")}" maxlength="2000" placeholder="توضیح کوتاه…">
        </label>
        <label class="field span-2">
          <span>توضیحات مدیر (خصوصی)</span>
          <textarea name="notes" rows="3" maxlength="4000" placeholder="یادداشت داخلی درباره دانش‌آموز…">${esc(s.notes || "")}</textarea>
        </label>
      </div>

      <label class="switch-row">
        <input type="checkbox" name="publicEnabled" ${s.publicEnabled ? "checked" : ""}>
        <span class="switch"></span>
        <div>
          <b>نمایش عمومی پروفایل</b>
          <small>در صورت فعال‌سازی، صفحه اختصاصی این دانش‌آموز برای بازدیدکنندگان قابل مشاهده است.</small>
        </div>
      </label>
    </form>`;
}

function openStudentModal({ student = null, filters = null, onSaved }) {
  const isEdit = !!student;
  openModal({
    title: isEdit ? `ویرایش «${student.fullName || student.name}»` : "افزودن دانش‌آموز جدید",
    width: 640,
    body: studentFormHTML(student, filters),
    footer: `
      <button class="btn btn-ghost" data-act="cancel">انصراف</button>
      <button class="btn btn-primary" data-act="save">${isEdit ? "ذخیره تغییرات" : "ایجاد دانش‌آموز"}</button>`,
    onMount: (overlay, close) => {
      const form = overlay.querySelector("#studentForm");
      overlay.querySelector('[data-act="cancel"]').onclick = close;
      overlay.querySelector('[data-act="save"]').onclick = async (e) => {
        clearFieldErrors(form);
        const btn = e.currentTarget;
        const fd = new FormData(form);
        const payload = {
          firstName: fd.get("firstName"),
          lastName: fd.get("lastName"),
          code: fd.get("code"),
          school: fd.get("school"),
          grade: fd.get("grade"),
          phone: fd.get("phone"),
          manualCompetitions: Number(fd.get("manualCompetitions") || 0),
          notes: fd.get("notes"),
          publicBio: fd.get("publicBio"),
          publicEnabled: fd.get("publicEnabled") === "on",
        };
        btn.disabled = true;
        btn.textContent = "در حال ذخیره…";
        try {
          const res = isEdit
            ? await put(`/api/admin/students/${student.id}`, payload)
            : await post("/api/admin/students", payload);
          close();
          toast(isEdit ? "اطلاعات دانش‌آموز به‌روزرسانی شد." : `دانش‌آموز «${payload.firstName} ${payload.lastName}» ایجاد شد${res.code ? ` (${res.code})` : ""}.`);
          onSaved(res);
        } catch (err) {
          btn.disabled = false;
          btn.textContent = isEdit ? "ذخیره تغییرات" : "ایجاد دانش‌آموز";
          if (err.errors && showFieldErrors(form, err.errors)) return;
          toast(err.message || "ذخیره‌سازی ناموفق بود", "error");
        }
      };
    },
  });
}

function buildQuery() {
  const p = new URLSearchParams();
  if (state.q) p.set("q", state.q);
  if (state.school) p.set("school", state.school);
  if (state.grade) p.set("grade", state.grade);
  if (state.visibility) p.set("visibility", state.visibility);
  if (state.sort) p.set("sort", state.sort);
  p.set("page", state.page);
  p.set("limit", 15);
  return p.toString();
}

function rowHTML(s) {
  return `
    <tr data-id="${s.id}">
      <td class="mono">${esc(s.code)}</td>
      <td>
        <a class="row-link" href="#/students/${s.id}">
          <b>${esc(s.fullName)}</b>
          ${s.publicEnabled ? '<span class="abadge s-green">عمومی</span>' : '<span class="abadge s-gray">خصوصی</span>'}
        </a>
      </td>
      <td>${esc(s.school || "—")}</td>
      <td>${esc(s.grade || "—")}</td>
      <td>
        <span class="count-chip cyan" title="سوابق واقعی مسابقات">${fa(s.realCount)}</span>
        <span class="count-chip" title="تعداد مسابقات (ثبت مدیر)">🏁 ${fa(s.manualCompetitions || 0)} مسابقه</span>
        ${s.manualCount ? `<span class="count-chip violet" title="آمار دستی مدیر">${fa(s.manualCount)} دستی</span>` : ""}
        <b class="total-count">=${fa(s.totalParticipations)}</b>
      </td>
      <td><span class="count-chip amber">${fa(s.honorCount)}</span></td>
      <td>
        <div class="row-actions">
          <a class="btn btn-ghost btn-xs" href="#/students/${s.id}">سوابق</a>
          <button class="btn btn-ghost btn-xs" data-edit="${s.id}">ویرایش</button>
          <button class="btn btn-ghost btn-xs danger" data-del="${s.id}">حذف</button>
        </div>
      </td>
    </tr>`;
}

async function loadList(container, { keepScroll = false } = {}) {
  const box = container.querySelector("#studentsTable");
  if (!box) return;
  box.innerHTML = `<div class="skeleton">${'<div class="skeleton-row"></div>'.repeat(7)}</div>`;

  try {
    const data = await get(`/api/admin/students?${buildQuery()}`);
    // به‌روزرسانی فیلترها فقط در بار اول
    if (!box.dataset.ready) fillFilters(container, data.filters);

    if (!data.items.length) {
      box.innerHTML = emptyState("🔍", "دانش‌آموزی پیدا نشد", state.q || state.school || state.grade ? "فیلترها را تغییر دهید." : "اولین دانش‌آموز را اضافه کنید.");
      container.querySelector("#pager").innerHTML = "";
      return;
    }

    box.dataset.ready = "1";
    box.innerHTML = `
      <div class="table-wrap"><table class="atable">
        <thead><tr>
          <th>شناسه</th><th>نام و نام خانوادگی</th><th>مدرسه</th><th>پایه</th>
          <th title="مسابقات">سوابق</th><th>افتخارات</th><th>عملیات</th>
        </tr></thead>
        <tbody>${data.items.map(rowHTML).join("")}</tbody>
      </table></div>`;

    container.querySelector("#pager").innerHTML = pagination(data.pagination);

    // رویدادها
    box.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const id = Number(btn.dataset.edit);
        const detail = await get(`/api/admin/students/${id}`);
        openStudentModal({
          student: detail.student,
          filters: data.filters,
          onSaved: () => loadList(container),
        });
      });
    });
    box.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const id = Number(btn.dataset.del);
        const row = data.items.find((x) => x.id === id);
        const ok = await confirmDialog(
          `آیا از حذف «${row?.fullName || ""}» مطمئن هستید؟ تمام سوابق مسابقات، افتخارات و آمار دستی او نیز حذف می‌شود. این عملیات قابل بازگشت نیست.`,
          { title: "حذف دانش‌آموز", danger: true, okText: "حذف شود" }
        );
        if (!ok) return;
        try {
          await del(`/api/admin/students/${id}`);
          toast("دانش‌آموز حذف شد.");
          loadList(container);
        } catch (err) {
          toast(err.message || "حذف ناموفق بود", "error");
        }
      });
    });

    container.querySelectorAll("#pager [data-page]").forEach((b) => {
      b.addEventListener("click", () => {
        state.page = Number(b.dataset.page);
        loadList(container, { keepScroll: true });
      });
    });

    if (!keepScroll) box.scrollIntoView({ block: "nearest" });
  } catch (err) {
    box.innerHTML = `<div class="admin-alert error"><div><b>خطا</b><p>${esc(err.message)}</p></div></div>`;
  }
}

function fillFilters(container, filters) {
  if (!filters) return;
  const schoolSel = container.querySelector('[name="fSchool"]');
  const gradeSel = container.querySelector('[name="fGrade"]');
  if (schoolSel && schoolSel.options.length <= 1) {
    filters.schools.forEach((s) => {
      const o = document.createElement("option");
      o.value = s;
      o.textContent = s;
      schoolSel.appendChild(o);
    });
  }
  if (gradeSel && gradeSel.options.length <= 1) {
    (filters.gradeOptions || filters.grades || []).forEach((g) => {
      const o = document.createElement("option");
      o.value = g;
      o.textContent = g;
      gradeSel.appendChild(o);
    });
  }
}

async function render(container) {
  container.innerHTML = `
    <div class="page-tools">
      <div>
        <h2>مدیریت دانش‌آموزان</h2>
        <p class="muted">جست‌وجو، ویرایش و ثبت سوابق مسابقات، افتخارات و آمار دستی هر دانش‌آموز</p>
      </div>
      <button class="btn btn-primary" id="addStudent">+ افزودن دانش‌آموز</button>
    </div>

    <section class="panel">
      <div class="filter-row">
        <div class="search-box">
          <input type="search" id="fSearch" placeholder="جست‌وجو با نام، شناسه یا مدرسه…" value="${esc(state.q)}">
        </div>
        <select id="fSchool" name="fSchool" class="input">
          <option value="">همه مدارس</option>
        </select>
        <select id="fGrade" name="fGrade" class="input">
          <option value="">همه پایه‌ها</option>
        </select>
        <select id="fVisibility" class="input">
          <option value="">همه (عمومی/خصوصی)</option>
          <option value="public" ${state.visibility === "public" ? "selected" : ""}>فقط عمومی</option>
          <option value="private" ${state.visibility === "private" ? "selected" : ""}>فقط خصوصی</option>
        </select>
        <select id="fSort" class="input">
          <option value="newest" ${state.sort === "newest" ? "selected" : ""}>جدیدترین</option>
          <option value="oldest" ${state.sort === "oldest" ? "selected" : ""}>قدیمی‌ترین</option>
          <option value="name" ${state.sort === "name" ? "selected" : ""}>الفبا</option>
          <option value="most" ${state.sort === "most" ? "selected" : ""}>بیشترین مسابقه</option>
        </select>
      </div>

      <div id="studentsTable"></div>
      <div id="pager"></div>
    </section>`;

  let debounce;
  container.querySelector("#fSearch").addEventListener("input", (e) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      state.q = e.target.value.trim();
      state.page = 1;
      loadList(container);
    }, 320);
  });

  const bind = (sel, key) => {
    container.querySelector(sel).addEventListener("change", (e) => {
      state[key] = e.target.value;
      state.page = 1;
      loadList(container);
    });
  };
  bind("#fSchool", "school");
  bind("#fGrade", "grade");
  bind("#fVisibility", "visibility");
  bind("#fSort", "sort");

  container.querySelector("#addStudent").addEventListener("click", () => {
    openStudentModal({
      onSaved: () => loadList(container),
    });
  });

  await loadList(container);
}

export default { title, render };
