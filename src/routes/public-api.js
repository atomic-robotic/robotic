// src/routes/public-api.js — API عمومی (بدون نیاز به ورود)
const express = require("express");
const { db } = require("../db");
const { publicStats } = require("../services/stats");
const { formatDate, formatDateTime } = require("../utils/date");

const router = express.Router();

// ───────────────── CORS (برای سایت استاتیک GitHub Pages) ─────────────────
// داده‌های این API عمومی هستند؛ دامنه‌های دیگر (مثل github.io) مجازند بخوانند.
router.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const STUDENT_COUNTS = `
  (SELECT COUNT(*) FROM participations p WHERE p.student_id = s.id) AS real_count,
  (SELECT COALESCE(SUM(m.count), 0) FROM manual_stats m WHERE m.student_id = s.id) AS manual_count,
  (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) AS honor_count
`;

const CONTEST_STATUS = "CASE c.status WHEN 'active' THEN 'active' ELSE c.status END";

router.get("/stats", async (req, res, next) => {
  try {
    res.json({ ok: true, stats: await publicStats() });
  } catch (err) {
    next(err);
  }
});

// ───────────────── تنظیمات عمومی سایت (برای سایت استاتیک GitHub Pages) ─────────────────
// فقط کلیدهایی که نمایش عمومی دارند برمی‌گردند؛ اطلاعات حساس (JWT و…) هرگز.
const PUBLIC_SETTINGS_KEYS = [
  "site_name",
  "site_tagline",
  "site_url",
  "contact_address",
  "contact_hours",
  "contact_phone",
  "contact_email",
  "about_text",
  "eng_tech_note",
  "eng_tech_photo",
  "eng_active_note",
  "eng_active_photo",
];

router.get("/site", async (req, res, next) => {
  try {
    const rows = await db.all("SELECT key, value FROM settings");
    const all = {};
    for (const r of rows) all[r.key] = r.value;

    const settings = {};
    for (const k of PUBLIC_SETTINGS_KEYS) {
      if (all[k] !== undefined) settings[k] = all[k];
    }

    // مهندسان ماه (فنی‌ترین / فعال‌ترین) — همراه با اطلاعات دانش‌آموز
    const engCodes = [all.eng_tech_id, all.eng_active_id].filter(Boolean);
    const engMap = {};
    if (engCodes.length) {
      const placeholders = engCodes.map(() => "?").join(",");
      const engRows = await db.all(
        `SELECT student_code, first_name, last_name, school, grade FROM students WHERE student_code IN (${placeholders})`,
        engCodes
      );
      for (const r of engRows) {
        engMap[r.student_code] = {
          code: r.student_code,
          name: `${r.first_name} ${r.last_name}`,
          school: r.school,
          grade: r.grade,
        };
      }
    }
    const pick = (idKey, noteKey, photoKey) => {
      const id = all[idKey];
      if (!id || !engMap[id]) return null;
      return { ...engMap[id], note: all[noteKey] || "", photo: all[photoKey] || "" };
    };

    res.json({
      ok: true,
      settings,
      engTech: pick("eng_tech_id", "eng_tech_note", "eng_tech_photo"),
      engActive: pick("eng_active_id", "eng_active_note", "eng_active_photo"),
    });
  } catch (err) {
    next(err);
  }
});

// فهرست مسابقات (فقط draft مخفی می‌ماند)
router.get("/contests", async (req, res, next) => {
  try {
    const status = String(req.query.status || "").trim();
    const q = String(req.query.q || "").trim();
    const where = ["c.status <> 'draft'"];
    const params = [];
    if (status && ["active", "ended", "cancelled"].includes(status)) {
      where.push("c.status = ?");
      params.push(status);
    }
    if (q) {
      where.push("(c.title LIKE ? OR c.category LIKE ? OR c.summary LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    const rows = await db.all(
      `SELECT c.*, ${CONTEST_STATUS} AS public_status,
              (SELECT COUNT(*) FROM participations p WHERE p.contest_id = c.id) AS participant_count
       FROM contests c
       WHERE ${where.join(" AND ")}
       ORDER BY CASE c.status WHEN 'active' THEN 0 WHEN 'ended' THEN 1 ELSE 2 END,
                c.starts_at DESC NULLS LAST`,
      params
    );
    res.json({ ok: true, items: rows.map(shapeContest) });
  } catch (err) {
    next(err);
  }
});

function shapeContest(row) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    description: row.description,
    rules: row.rules,
    schedule: row.schedule,
    category: row.category,
    difficulty: row.difficulty,
    status: row.status,
    publicStatus: row.public_status || row.status,
    location: row.location,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    startsAtLabel: formatDateTime(row.starts_at),
    endsAtLabel: formatDateTime(row.ends_at),
    participantCount: Number(row.participant_count || 0),
  };
}

// جزئیات مسابقه + نتایج (فقط پس از پایان مسابقه منتشر می‌شود)
router.get("/contests/:slug", async (req, res, next) => {
  try {
    const row = await db.get(
      `SELECT c.*, (SELECT COUNT(*) FROM participations p WHERE p.contest_id = c.id) AS participant_count
       FROM contests c WHERE c.slug = ? AND c.status <> 'draft'`,
      [req.params.slug]
    );
    if (!row) return res.status(404).json({ ok: false, error: "مسابقه یافت نشد" });

    const showResults = row.status === "ended";
    const participants = showResults
      ? await db.all(
          `SELECT p.rank, p.score, p.status, s.first_name, s.last_name, s.student_code, s.school, s.grade
           FROM participations p JOIN students s ON s.id = p.student_id
           WHERE p.contest_id = ?
           ORDER BY p.rank ASC NULLS LAST, p.score DESC NULLS LAST, s.last_name`,
          [row.id]
        )
      : [];

    res.json({
      ok: true,
      contest: shapeContest(row),
      resultsPublished: showResults,
      participants: participants.map((p) => ({
        rank: p.rank,
        score: p.score,
        status: p.status,
        name: `${p.first_name} ${p.last_name}`,
        code: p.student_code,
        school: p.school,
        grade: p.grade,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// اطلاعیه‌های منتشرشده
router.get("/announcements", async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT * FROM announcements WHERE status = 'published'
       ORDER BY pinned DESC, published_at DESC, created_at DESC LIMIT 50`
    );
    res.json({
      ok: true,
      items: rows.map((r) => ({
        id: r.id,
        title: r.title,
        slug: r.slug,
        body: r.body,
        pinned: !!r.pinned,
        publishedAt: r.published_at,
        publishedAtLabel: formatDate(r.published_at),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/announcements/:slug", async (req, res, next) => {
  try {
    const r = await db.get(
      `SELECT * FROM announcements WHERE slug = ? AND status = 'published'`,
      [req.params.slug]
    );
    if (!r) return res.status(404).json({ ok: false, error: "اطلاعیه یافت نشد" });
    res.json({
      ok: true,
      announcement: {
        id: r.id,
        title: r.title,
        slug: r.slug,
        body: r.body,
        pinned: !!r.pinned,
        publishedAt: r.published_at,
        publishedAtLabel: formatDate(r.published_at),
      },
    });
  } catch (err) {
    next(err);
  }
});

// تالار افتخارات
router.get("/honors", async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT h.*, s.first_name, s.last_name, s.student_code, s.school, s.grade,
              c.title AS contest_title, c.slug AS contest_slug
       FROM honors h
       JOIN students s ON s.id = h.student_id
       LEFT JOIN contests c ON c.id = h.contest_id
       WHERE s.public_enabled = TRUE
       ORDER BY h.achieved_at DESC NULLS LAST, h.created_at DESC
       LIMIT 200`
    );
    const medalOrder = { gold: 0, silver: 1, bronze: 2, honorable: 3, custom: 4 };
    const items = rows
      .map((r) => ({
        id: r.id,
        student: {
          code: r.student_code,
          name: `${r.first_name} ${r.last_name}`,
          school: r.school,
          grade: r.grade,
        },
        title: r.title,
        medal: r.medal,
        rank: r.rank,
        note: r.note,
        achievedAt: r.achieved_at,
        achievedAtLabel: formatDate(r.achieved_at),
        contest: r.contest_title ? { title: r.contest_title, slug: r.contest_slug } : null,
      }))
      .sort((a, b) => (medalOrder[a.medal] ?? 9) - (medalOrder[b.medal] ?? 9));

    // دانش‌آموزان برتر بر اساس تعداد مسابقات (فقط عمومی‌ها)
    const top = await db.all(
      `SELECT s.student_code, s.first_name, s.last_name, s.school, s.grade,
              (SELECT COUNT(*) FROM participations p WHERE p.student_id = s.id) AS real_count,
              (SELECT COALESCE(SUM(m.count),0) FROM manual_stats m WHERE m.student_id = s.id) AS manual_count,
              (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) AS honor_count
       FROM students s WHERE s.public_enabled = TRUE
       ORDER BY honor_count DESC, real_count DESC, s.last_name LIMIT 20`
    );

    res.json({
      ok: true,
      items,
      topStudents: top.map((s) => ({
        code: s.student_code,
        name: `${s.first_name} ${s.last_name}`,
        school: s.school,
        grade: s.grade,
        total: Number(s.real_count) + Number(s.manual_count),
        honors: Number(s.honor_count),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// فهرست دانش‌آموزان عمومی + جست‌وجو
router.get("/students", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(6, Number(req.query.limit) || 12));
    const where = ["s.public_enabled = TRUE"];
    const params = [];
    if (q) {
      where.push("(s.first_name LIKE ? OR s.last_name LIKE ? OR s.student_code LIKE ? OR s.school LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const totalRow = await db.get(`SELECT COUNT(*) AS c FROM students s ${whereSql}`, params);
    const rows = await db.all(
      `SELECT s.*, ${STUDENT_COUNTS} FROM students s ${whereSql}
       ORDER BY (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) DESC, s.last_name
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    const total = Number(totalRow?.c || 0);
    res.json({
      ok: true,
      items: rows.map(shapeStudent),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    next(err);
  }
});

function shapeStudent(row) {
  const real = Number(row.real_count || 0);
  const manual = Number(row.manual_count || 0);
  return {
    id: row.id,
    code: row.student_code,
    name: `${row.first_name} ${row.last_name}`,
    school: row.school,
    grade: row.grade,
    bio: row.public_bio,
    realCount: real,
    manualCount: manual,
    total: real + manual,
    honorCount: Number(row.honor_count || 0),
  };
}

// پروفایل عمومی دانش‌آموز (فقط در صورت فعال بودن نمایش عمومی)
router.get("/students/:code", async (req, res, next) => {
  try {
    const row = await db.get(
      `SELECT s.*, ${STUDENT_COUNTS} FROM students s
       WHERE s.student_code = ? AND s.public_enabled = TRUE`,
      [req.params.code]
    );
    if (!row) return res.status(404).json({ ok: false, error: "پروفایل عمومی برای این دانش‌آموز وجود ندارد" });

    const [participations, honors, manualStats] = await Promise.all([
      db.all(
        `SELECT p.status, p.rank, p.score, c.title, c.slug, c.status AS contest_status, c.starts_at
         FROM participations p JOIN contests c ON c.id = p.contest_id
         WHERE p.student_id = ? AND c.status <> 'draft'
         ORDER BY c.starts_at DESC NULLS LAST`,
        [row.id]
      ),
      db.all(
        `SELECT h.*, c.title AS contest_title, c.slug AS contest_slug
         FROM honors h LEFT JOIN contests c ON c.id = h.contest_id
         WHERE h.student_id = ? ORDER BY h.achieved_at DESC NULLS LAST`,
        [row.id]
      ),
      db.all("SELECT * FROM manual_stats WHERE student_id = ? ORDER BY created_at DESC", [row.id]),
    ]);

    res.json({
      ok: true,
      student: shapeStudent(row),
      bio: row.public_bio,
      participations: participations.map((p) => ({
        contestTitle: p.title,
        contestSlug: p.slug,
        contestStatus: p.contest_status,
        startsAt: p.starts_at,
        startsAtLabel: formatDate(p.starts_at),
        status: p.status,
        rank: p.rank,
        score: p.score,
      })),
      honors: honors.map((h) => ({
        title: h.title,
        medal: h.medal,
        rank: h.rank,
        note: h.note,
        achievedAtLabel: formatDate(h.achieved_at),
        contest: h.contest_title ? { title: h.contest_title, slug: h.contest_slug } : null,
      })),
      manualStats: manualStats.map((m) => ({
        label: m.label,
        count: Number(m.count),
        note: m.note,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────── ثبت‌نام دانش‌آموز (عمومی) ─────────────────
const rateLimit = require("express-rate-limit");
const { validate, str } = require("../utils/validate");
const { nowISO } = require("../utils/date");
const { logActivity } = require("../middleware/auth");
const { uniqueSlug } = require("../utils/slug");

const registerLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { ok: false, error: "تعداد درخواست‌ها بیش از حد مجاز است؛ لطفاً کمی بعد دوباره تلاش کنید" },
});

function normalizeDigits(s) {
  return String(s || "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[^\d]/g, "");
}

async function nextStudentCode() {
  const row = await db.get(
    `SELECT student_code FROM students ORDER BY id DESC LIMIT 1`
  );
  let n = 1;
  if (row) {
    const m = String(row.student_code).match(/(\d+)$/);
    if (m) n = Number(m[1]) + 1;
  }
  let code;
  // در صورت تصادم، شماره بعدی را امتحان می‌کنیم
  for (let i = 0; i < 50; i++) {
    code = "RB-" + String(n + i).padStart(4, "0");
    const dup = await db.get("SELECT id FROM students WHERE student_code = ?", [code]);
    if (!dup) return code;
  }
  return "RB-" + Date.now();
}

/** ثبت‌نام: نام، مدرسه، پایه و موبایل — با شناسه اختصاصی */
router.post("/register", registerLimiter, async (req, res, next) => {
  try {
    const body = validate(
      {
        firstName: (v) => str(v, { required: true, min: 2, max: 60, label: "نام" }),
        lastName: (v) => str(v, { required: true, min: 2, max: 60, label: "نام خانوادگی" }),
        school: (v) => str(v, { required: true, min: 2, max: 120, label: "نام مدرسه" }),
        grade: (v) => str(v, { required: true, min: 1, max: 40, label: "پایه تحصیلی" }),
        phone: (v) => {
          const r = str(v, { required: true, max: 20, label: "شماره موبایل" });
          if (r.error) return r;
          const digits = normalizeDigits(r.value);
          if (digits.length < 10 || digits.length > 11) {
            return { error: "شماره موبایل معتبر نیست (مثال: 09123456789)" };
          }
          return { value: digits };
        },
      },
      req.body || {}
    );
    if (body.error) return res.status(422).json({ ok: false, error: body.error });

    // اگر همین شماره قبلاً ثبت شده باشد، همان شناسه برمی‌گردد (بدون رکورد تکراری)
    const existing = await db.get("SELECT * FROM students WHERE phone = ?", [body.phone]);
    if (existing) {
      return res.json({
        ok: true,
        already: true,
        student: shapeSessionStudent(existing),
        message: "این شماره قبلاً ثبت‌نام شده است؛ اطلاعات قبلی شما بازیابی شد.",
      });
    }

    const code = await nextStudentCode();
    const now = nowISO();
    // نکته Postgres: مقدار boolean باید پارامتر باشد نه لیترال عددی (0/1)
    await db.run(
      `INSERT INTO students (student_code, first_name, last_name, school, grade, phone, notes, public_bio, public_enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, '', '', ?, ?, ?)`,
      [code, body.firstName, body.lastName, body.school, body.grade, body.phone, false, now, now]
    );
    const student = await db.get("SELECT * FROM students WHERE student_code = ?", [code]);

    req.admin = null;
    await logActivity(req, "register", "student", student.id, `ثبت‌نام دانش‌آموز «${body.firstName} ${body.lastName}» با شناسه ${code}`);

    res.json({ ok: true, already: false, student: shapeSessionStudent(student) });
  } catch (err) {
    next(err);
  }
});

function shapeSessionStudent(s) {
  return {
    code: s.student_code,
    name: `${s.first_name} ${s.last_name}`,
    school: s.school,
    grade: s.grade,
    phone: s.phone,
  };
}

/** بازیابی اطلاعات ثبت‌نام با شناسه (برای نمایش کارت «خروج») */
router.post("/session", async (req, res, next) => {
  try {
    const code = String((req.body || {}).code || "").trim();
    if (!code) return res.status(422).json({ ok: false, error: "شناسه وارد نشده است" });
    const s = await db.get("SELECT * FROM students WHERE student_code = ?", [code]);
    if (!s) return res.status(404).json({ ok: false, error: "ثبت‌نامی با این شناسه پیدا نشد" });
    res.json({ ok: true, student: shapeSessionStudent(s) });
  } catch (err) {
    next(err);
  }
});

// ───────────────── شرکت در مسابقه (فقط ثبت‌نام‌شدگان) ─────────────────
router.post("/contests/:slug/participate", registerLimiter, async (req, res, next) => {
  try {
    const code = String((req.body || {}).code || "").trim();
    if (!code) return res.status(421).json({ ok: false, needRegister: true, error: "ابتدا باید ثبت‌نام کنید" });

    const student = await db.get("SELECT * FROM students WHERE student_code = ?", [code]);
    if (!student) {
      return res.status(421).json({ ok: false, needRegister: true, error: "ثبت‌نام شما پیدا نشد؛ لطفاً دوباره ثبت‌نام کنید" });
    }

    const contest = await db.get("SELECT * FROM contests WHERE slug = ? AND status <> 'draft'", [
      req.params.slug,
    ]);
    if (!contest) return res.status(404).json({ ok: false, error: "مسابقه یافت نشد" });
    if (contest.status !== "active") {
      return res.status(409).json({ ok: false, error: "ثبت‌نام در این مسابقه بسته شده است" });
    }

    const dup = await db.get("SELECT id FROM participations WHERE contest_id = ? AND student_id = ?", [
      contest.id,
      student.id,
    ]);
    if (dup) {
      return res.json({
        ok: true,
        already: true,
        message: "شما قبلاً در این مسابقه ثبت‌نام کرده‌اید؛ اطلاعات شما برای مدیر ارسال شده است.",
        student: shapeSessionStudent(student),
      });
    }

    const now = nowISO();
    await db.run(
      `INSERT INTO participations (contest_id, student_id, status, note, created_at, updated_at)
       VALUES (?, ?, 'registered', ?, ?, ?)`,
      [contest.id, student.id, `ثبت‌نام خودکار از سایت — ${student.phone}`, now, now]
    );

    req.admin = null;
    await logActivity(
      req,
      "participate",
      "contest",
      contest.id,
      `«${student.first_name} ${student.last_name}» (${student.student_code}) در مسابقه «${contest.title}» شرکت کرد`
    );

    res.json({
      ok: true,
      already: false,
      message: "ثبت‌نام شما در مسابقه انجام شد و اطلاعاتتان برای مدیر ارسال گردید.",
      student: shapeSessionStudent(student),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;