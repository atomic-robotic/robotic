// src/routes/admin/content.js — اطلاعیه‌ها، تنظیمات سایت، تاریخچه فعالیت و گزارش‌ها
const express = require("express");
const { db } = require("../../db");
const { logActivity } = require("../../middleware/auth");
const { validate, str, bool, oneOf, int } = require("../../utils/validate");
const { uniqueSlug } = require("../../utils/slug");
const { nowISO } = require("../../utils/date");
const { sendCsv } = require("../../utils/csv");

const router = express.Router();

// ───────────────────────── اطلاعیه‌ها ─────────────────────────
const announcementSchema = {
  title: (v) => str(v, { required: true, max: 200, label: "عنوان" }),
  body: (v) => str(v, { required: true, max: 30000, label: "متن اطلاعیه", min: 2 }),
  pinned: (v) => bool(v, { label: "سنجاق‌شده" }),
  status: (v) => oneOf(v, ["draft", "published"], { label: "وضعیت" }),
  publishedAt: (v) => str(v, { max: 40, label: "زمان انتشار" }),
};

function shapeAnnouncement(row) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    body: row.body,
    pinned: !!row.pinned,
    status: row.status,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

router.get("/announcements", async (req, res, next) => {
  try {
    const rows = await db.all("SELECT * FROM announcements ORDER BY pinned DESC, created_at DESC");
    res.json({ ok: true, items: rows.map(shapeAnnouncement) });
  } catch (err) {
    next(err);
  }
});

router.post("/announcements", async (req, res, next) => {
  try {
    const body = validate(announcementSchema, req.body || {});
    const slug = await uniqueSlug(body.title, "announcements");
    const now = nowISO();
    const publishedAt = body.status === "published" ? (body.publishedAt || now) : null;

    const r = await db.run(
      `INSERT INTO announcements (title, slug, body, pinned, status, published_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [body.title, slug, body.body, body.pinned, body.status, publishedAt, now, now]
    );
    await logActivity(req, "create", "announcement", r.lastInsertRowid, `انتشار اطلاعیه «${body.title}»`);
    res.status(201).json({ ok: true, id: r.lastInsertRowid, slug });
  } catch (err) {
    next(err);
  }
});

router.put("/announcements/:id(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const current = await db.get("SELECT * FROM announcements WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "اطلاعیه یافت نشد" });

    const body = validate(announcementSchema, {
      title: req.body?.title ?? current.title,
      body: req.body?.body ?? current.body,
      pinned: req.body?.pinned ?? current.pinned,
      status: req.body?.status ?? current.status,
      publishedAt: req.body?.publishedAt ?? current.published_at,
    });

    const publishedAt =
      body.status === "published" ? (body.publishedAt || current.published_at || nowISO()) : null;
    let slug = current.slug;
    if (body.title !== current.title) slug = await uniqueSlug(body.title, "announcements", id);

    await db.run(
      `UPDATE announcements SET title = ?, slug = ?, body = ?, pinned = ?, status = ?,
              published_at = ?, updated_at = ? WHERE id = ?`,
      [body.title, slug, body.body, body.pinned, body.status, publishedAt, nowISO(), id]
    );
    await logActivity(req, "update", "announcement", id, `ویرایش اطلاعیه «${body.title}»`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete("/announcements/:id(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const current = await db.get("SELECT * FROM announcements WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "اطلاعیه یافت نشد" });
    await db.run("DELETE FROM announcements WHERE id = ?", [id]);
    await logActivity(req, "delete", "announcement", id, `حذف اطلاعیه «${current.title}»`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── تنظیمات سایت ─────────────────────────
router.get("/settings", async (req, res, next) => {
  try {
    const rows = await db.all("SELECT * FROM settings ORDER BY key");
    const settings = {};
    for (const r of rows) settings[r.key] = r.value;
    res.json({ ok: true, settings });
  } catch (err) {
    next(err);
  }
});

router.put("/settings", async (req, res, next) => {
  try {
    const incoming = req.body || {};
    const allowed = [
      "site_name", "site_tagline", "contact_address", "contact_hours",
      "contact_phone", "contact_email", "about_text",
      // مهندسان ماه
      "eng_tech_id", "eng_tech_note", "eng_tech_photo",
      "eng_active_id", "eng_active_note", "eng_active_photo",
    ];
    const errors = {};
    for (const key of allowed) {
      if (incoming[key] === undefined) continue;
      const value = String(incoming[key]);
      // عکس به‌صورت dataURL ذخیره می‌شود؛ سقف ۲.۵ مگابایت
      const maxSize = key.endsWith("_photo") ? 2500000 : 20000;
      if (value.length > maxSize) {
        errors[key] = key.endsWith("_photo") ? "عکس بزرگ‌تر از حد مجاز است" : "مقدار بیش از حد طولانی است";
        continue;
      }
      if (key.endsWith("_photo") && value && !/^data:image\//.test(value) && !/^https?:\/\//.test(value)) {
        errors[key] = "فقط لینک عکس یا فایل عکس مجاز است";
        continue;
      }
      const existing = await db.get("SELECT key FROM settings WHERE key = ?", [key]);
      if (existing) await db.run("UPDATE settings SET value = ? WHERE key = ?", [value, key]);
      else await db.run("INSERT INTO settings (key, value) VALUES (?, ?)", [key, value]);
    }
    if (Object.keys(errors).length) {
      return res.status(422).json({ ok: false, errors, error: "برخی مقادیر نامعتبر بودند" });
    }
    await logActivity(req, "settings", "settings", null, "به‌روزرسانی تنظیمات سایت");
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── تاریخچه فعالیت‌ها ─────────────────────────
router.get("/activity", async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 50));
    const rows = await db.all(
      "SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT ?",
      [limit]
    );
    res.json({ ok: true, items: rows });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── گزارش‌ها (CSV با BOM برای اکسل) ─────────────────────────
router.get("/reports/students.csv", async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT s.student_code, s.first_name, s.last_name, s.school, s.grade,
              (SELECT COUNT(*) FROM participations p WHERE p.student_id = s.id) AS real_count,
              (SELECT COALESCE(SUM(m.count),0) FROM manual_stats m WHERE m.student_id = s.id) AS manual_count,
              (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) AS honor_count,
              s.public_enabled, s.created_at
       FROM students s ORDER BY s.last_name, s.first_name`
    );
    const data = rows.map((r) => [
      r.student_code,
      `${r.first_name} ${r.last_name}`,
      r.school,
      r.grade,
      Number(r.real_count),
      Number(r.manual_count),
      Number(r.real_count) + Number(r.manual_count),
      Number(r.honor_count),
      r.public_enabled ? "بله" : "خیر",
      r.created_at,
    ]);
    sendCsv(res, "گزارش-دانش‌آموزان.csv",
      ["شناسه", "نام و نام خانوادگی", "مدرسه", "پایه", "مسابقات واقعی", "آمار دستی", "مجموع", "افتخارات", "نمایش عمومی", "تاریخ ثبت"],
      data);
    await logActivity(req, "report", "student", null, "خروجی گزارش دانش‌آموزان (CSV)");
  } catch (err) {
    next(err);
  }
});

router.get("/reports/contests.csv", async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT c.*, (SELECT COUNT(*) FROM participations p WHERE p.contest_id = c.id) AS pc
       FROM contests c ORDER BY c.created_at DESC`
    );
    const data = rows.map((r) => [
      r.title, r.category, r.difficulty, r.status, r.starts_at || "", r.ends_at || "",
      Number(r.pc), r.location, r.created_at,
    ]);
    sendCsv(res, "گزارش-مسابقات.csv",
      ["عنوان", "دسته", "سطح", "وضعیت", "شروع", "پایان", "تعداد شرکت‌کنندگان", "مکان", "تاریخ ایجاد"],
      data);
    await logActivity(req, "report", "contest", null, "خروجی گزارش مسابقات (CSV)");
  } catch (err) {
    next(err);
  }
});

router.get("/reports/participations.csv", async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT s.student_code, s.first_name, s.last_name, s.school, s.grade,
              c.title AS contest_title, c.category, p.status, p.score, p.rank, p.note, p.created_at
       FROM participations p
       JOIN students s ON s.id = p.student_id
       JOIN contests c ON c.id = p.contest_id
       ORDER BY c.starts_at DESC, p.rank ASC`
    );
    const statusLabel = {
      registered: "ثبت‌نام‌شده", present: "حاضر", absent: "غایب", disqualified: "رد صلاحیت",
    };
    const data = rows.map((r) => [
      r.student_code, `${r.first_name} ${r.last_name}`, r.school, r.grade,
      r.contest_title, r.category, statusLabel[r.status] || r.status,
      r.score ?? "", r.rank ?? "", r.note, r.created_at,
    ]);
    sendCsv(res, "گزارش-سوابق-مسابقات.csv",
      ["شناسه", "نام", "مدرسه", "پایه", "مسابقه", "دسته", "وضعیت حضور", "امتیاز", "رتبه", "یادداشت", "تاریخ ثبت"],
      data);
    await logActivity(req, "report", "participation", null, "خروجی گزارش سوابق مسابقات (CSV)");
  } catch (err) {
    next(err);
  }
});

router.get("/reports/top-students.csv", async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT s.student_code, s.first_name, s.last_name, s.school, s.grade,
              COUNT(p.id) AS pc,
              (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) AS hc
       FROM students s LEFT JOIN participations p ON p.student_id = s.id
       GROUP BY s.id ORDER BY pc DESC, hc DESC LIMIT 100`
    );
    const data = rows.map((r, i) => [
      i + 1, r.student_code, `${r.first_name} ${r.last_name}`, r.school, r.grade,
      Number(r.pc), Number(r.hc),
    ]);
    sendCsv(res, "گزارش-افراد-برتر.csv",
      ["رتبه فهرست", "شناسه", "نام", "مدرسه", "پایه", "تعداد مسابقات", "تعداد افتخارات"],
      data);
    await logActivity(req, "report", "student", null, "خروجی گزارش افراد برتر (CSV)");
  } catch (err) {
    next(err);
  }
});

module.exports = router;
