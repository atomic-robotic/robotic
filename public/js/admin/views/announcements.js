/* views/announcements.js — مدیریت اطلاعیه‌ها */
import { get, post, put, del } from "../api.js";
import { fa, esc, fmtDateTime, toast, openModal, confirmDialog, emptyState, showFieldErrors, clearFieldErrors, toLocalInput } from "../ui.js";

const title = "اطلاعیه‌ها";

function formHTML(a) {
  const s = a || {};
  return `
    <form id="annForm" novalidate>
      <div class="form-grid">
        <label class="field span-2"><span>عنوان *</span>
          <input name="title" value="${esc(s.title || "")}" required maxlength="200" placeholder="عنوان اطلاعیه…">
        </label>
        <label class="field"><span>وضعیت انتشار</span>
          <select name="status">
            <option value="published" ${(s.status || "published") === "published" ? "selected" : ""}>منتشر شود</option>
            <option value="draft" ${s.status === "draft" ? "selected" : ""}>پیش‌نویس</option>
          </select>
        </label>
        <label class="field"><span>زمان انتشار</span>
          <input type="datetime-local" name="publishedAt" value="${toLocalInput(s.publishedAt)}">
        </label>
        <label class="field span-2"><span>متن اطلاعیه *</span>
          <textarea name="body" rows="9" required maxlength="30000" placeholder="متن کامل اطلاعیه…">${esc(s.body || "")}</textarea>
          <small class="field-hint">هر جمله در خط جداگانه؛ در سایت با فاصله بین خطوط نمایش داده می‌شود.</small>
        </label>
      </div>
      <label class="switch-row">
        <input type="checkbox" name="pinned" ${s.pinned ? "checked" : ""}>
        <span class="switch"></span>
        <div><b>سنجاق در بالای فهرست</b><small>اطلاعیه مهم در ابتدا و صفحه اصلی نمایش داده شود.</small></div>
      </label>
    </form>`;
}

function openAnnModal({ item = null, onSaved }) {
  const isEdit = !!item;
  openModal({
    title: isEdit ? "ویرایش اطلاعیه" : "انتشار اطلاعیه جدید",
    width: 660,
    body: formHTML(item),
    footer: `
      <button class="btn btn-ghost" data-act="cancel">انصراف</button>
      <button class="btn btn-primary" data-act="save">${isEdit ? "ذخیره تغییرات" : "انتشار"}</button>`,
    onMount: (overlay, close) => {
      const form = overlay.querySelector("#annForm");
      overlay.querySelector('[data-act="cancel"]').onclick = close;
      overlay.querySelector('[data-act="save"]').onclick = async (e) => {
        clearFieldErrors(form);
        const fd = new FormData(form);
        const payload = {
          title: fd.get("title"),
          body: fd.get("body"),
          status: fd.get("status"),
          publishedAt: fd.get("publishedAt") || null,
          pinned: fd.get("pinned") === "on",
        };
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = "در حال ذخیره…";
        try {
          if (isEdit) await put(`/api/admin/announcements/${item.id}`, payload);
          else await post("/api/admin/announcements", payload);
          close();
          toast(isEdit ? "اطلاعیه به‌روزرسانی شد." : "اطلاعیه منتشر شد.");
          onSaved();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = isEdit ? "ذخیره تغییرات" : "انتشار";
          if (!(err.errors && showFieldErrors(form, err.errors))) toast(err.message, "error");
        }
      };
    },
  });
}

async function load(container) {
  const box = container.querySelector("#annList");
  box.innerHTML = `<div class="skeleton">${'<div class="skeleton-row"></div>'.repeat(5)}</div>`;
  try {
    const data = await get("/api/admin/announcements");
    if (!data.items.length) {
      box.innerHTML = emptyState("📢", "اطلاعیه‌ای ثبت نشده است", "اولین اطلاعیه انجمن را منتشر کنید.");
      return;
    }
    box.innerHTML = `
      <div class="ann-list">
        ${data.items
          .map(
            (a) => `<article class="ann-row ${a.status === "draft" ? "is-draft" : ""}" data-id="${a.id}">
              <div class="ann-main">
                <div class="ann-badges">
                  ${a.pinned ? '<span class="abadge s-amber">📌 سنجاق‌شده</span>' : ""}
                  ${
                    a.status === "published"
                      ? '<span class="abadge s-green">منتشرشده</span>'
                      : '<span class="abadge s-gray">پیش‌نویس</span>'
                  }
                  <time class="muted">${esc(fmtDateTime(a.publishedAt || a.createdAt))}</time>
                </div>
                <h3>${esc(a.title)}</h3>
                <p>${esc(a.body.length > 180 ? a.body.slice(0, 180) + "…" : a.body)}</p>
              </div>
              <div class="ann-actions">
                <button class="btn btn-ghost btn-xs" data-edit="${a.id}">ویرایش</button>
                <button class="btn btn-ghost btn-xs" data-toggle="${a.id}">
                  ${a.status === "published" ? "به پیش‌نویس" : "انتشار"}
                </button>
                <button class="btn btn-ghost btn-xs danger" data-del="${a.id}">حذف</button>
              </div>
            </article>`
          )
          .join("")}
      </div>`;

    box.querySelectorAll("[data-edit]").forEach((b) =>
      b.addEventListener("click", () => {
        const item = data.items.find((x) => x.id === Number(b.dataset.edit));
        openAnnModal({ item, onSaved: () => load(container) });
      })
    );

    box.querySelectorAll("[data-toggle]").forEach((b) =>
      b.addEventListener("click", async () => {
        const item = data.items.find((x) => x.id === Number(b.dataset.toggle));
        try {
          await put(`/api/admin/announcements/${item.id}`, {
            title: item.title,
            body: item.body,
            pinned: item.pinned,
            status: item.status === "published" ? "draft" : "published",
            publishedAt: item.publishedAt,
          });
          toast(item.status === "published" ? "به پیش‌نویس منتقل شد." : "اطلاعیه منتشر شد.");
          load(container);
        } catch (err) { toast(err.message, "error"); }
      })
    );

    box.querySelectorAll("[data-del]").forEach((b) =>
      b.addEventListener("click", async () => {
        const item = data.items.find((x) => x.id === Number(b.dataset.del));
        const ok = await confirmDialog(`اطلاعیه «${item?.title}» حذف شود؟`, { danger: true, okText: "حذف شود" });
        if (!ok) return;
        try {
          await del(`/api/admin/announcements/${b.dataset.del}`);
          toast("اطلاعیه حذف شد.");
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
        <h2>اطلاعیه‌ها و اخبار</h2>
        <p class="muted">انتشار، ویرایش و زمان‌بندی اطلاعیه‌های عمومی انجمن</p>
      </div>
      <button class="btn btn-primary" id="addAnn">+ انتشار اطلاعیه جدید</button>
    </div>
    <section class="panel"><div class="panel-body" id="annList"></div></section>`;

  container.querySelector("#addAnn").addEventListener("click", () =>
    openAnnModal({ onSaved: () => load(container) })
  );
  await load(container);
}

export default { title, render };
