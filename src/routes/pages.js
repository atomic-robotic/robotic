// src/routes/pages.js — رندر صفحات عمومی با EJS (مناسب سئو) + ورود به پنل
const express = require("express");
const { db } = require("../db");
const config = require("../config");
const { publicStats } = require("../services/stats");
const { requireAdmin } = require("../middleware/auth");
const { formatDate, formatDateTime, relative } = require("../utils/date");

const router = express.Router();

async function getSettings() {
  const rows = await db.all("SELECT key, value FROM settings");
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

/** داده‌های مشترک همه صفحات */
async function baseLocals(req) {
  const [settings, stats] = await Promise.all([getSettings(), publicStats()]);
  return {
    settings,
    stats,
    active: "",
    now: formatDateTime(new Date().toISOString()),
    query: req.query,
  };
}

function shapeContest(row) {
  return {
    ...row,
    participantCount: Number(row.participant_count || 0),
    startsLabel: formatDateTime(row.starts_at),
    endsLabel: formatDateTime(row.ends_at),
    startsDate: formatDate(row.starts_at),
    endsDate: formatDate(row.ends_at),
  };
}

// ───────────────────────── صفحه اصلی ─────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const locals = await baseLocals(req);
    const [activeContests, endedContests, announcements, topStudents, recentHonors] =
      await Promise.all([
        db.all(
          `SELECT c.*, (SELECT COUNT(*) FROM participations p WHERE p.contest_id = c.id) AS participant_count
           FROM contests c WHERE c.status = 'active' ORDER BY c.starts_at ASC LIMIT 6`
        ),
        db.all(
          `SELECT c.*, (SELECT COUNT(*) FROM participations p WHERE p.contest_id = c.id) AS participant_count
           FROM contests c WHERE c.status = 'ended' ORDER BY c.ends_at DESC NULLS LAST LIMIT 4`
        ),
        db.all(
          `SELECT * FROM announcements WHERE status = 'published'
           ORDER BY pinned DESC, published_at DESC LIMIT 4`
        ),
        db.all(
          `SELECT s.student_code, s.first_name, s.last_name, s.school, s.grade,
                  (SELECT COUNT(*) FROM participations p WHERE p.student_id = s.id) AS real_count,
                  (SELECT COALESCE(SUM(m.count),0) FROM manual_stats m WHERE m.student_id = s.id) AS manual_count,
                  (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) AS honor_count
           FROM students s WHERE s.public_enabled = TRUE
           ORDER BY honor_count DESC, real_count DESC LIMIT 6`
        ),
        db.all(
          `SELECT h.title, h.medal, h.achieved_at, s.first_name, s.last_name, s.student_code
           FROM honors h JOIN students s ON s.id = h.student_id
           WHERE s.public_enabled = TRUE ORDER BY h.created_at DESC LIMIT 6`
        ),
      ]);

    // مهندسان ماه (فنی‌ترین و فعال‌ترین) از تنظیمات
    const engCodes = [locals.settings.eng_tech_id, locals.settings.eng_active_id].filter(Boolean);
    let engMap = {};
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
    const engTech = locals.settings.eng_tech_id && engMap[locals.settings.eng_tech_id]
      ? {
          ...engMap[locals.settings.eng_tech_id],
          note: locals.settings.eng_tech_note || "",
          photo: locals.settings.eng_tech_photo || "",
        }
      : null;
    const engActive = locals.settings.eng_active_id && engMap[locals.settings.eng_active_id]
      ? {
          ...engMap[locals.settings.eng_active_id],
          note: locals.settings.eng_active_note || "",
          photo: locals.settings.eng_active_photo || "",
        }
      : null;

    res.render("index", {
      ...locals,
      title: locals.settings.site_name,
      description: locals.settings.site_tagline,
      active: "home",
      engTech,
      engActive,
      activeContests: activeContests.map(shapeContest),
      endedContests: endedContests.map(shapeContest),
      announcements: announcements.map((a) => ({
        ...a,
        pinned: !!a.pinned,
        dateLabel: formatDate(a.published_at || a.created_at),
        relative: relative(a.published_at || a.created_at),
      })),
      topStudents: topStudents.map((s) => ({
        code: s.student_code,
        name: `${s.first_name} ${s.last_name}`,
        school: s.school,
        grade: s.grade,
        total: Number(s.real_count) + Number(s.manual_count),
        honors: Number(s.honor_count),
      })),
      recentHonors: recentHonors.map((h) => ({
        ...h,
        name: `${h.first_name} ${h.last_name}`,
        dateLabel: formatDate(h.achieved_at),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── فهرست مسابقات ─────────────────────────
router.get("/contests", async (req, res, next) => {
  try {
    const locals = await baseLocals(req);
    const status = ["active", "ended", "cancelled"].includes(req.query.status) ? req.query.status : "";
    const q = String(req.query.q || "").trim();
    const where = ["c.status <> 'draft'"];
    const params = [];
    if (status) {
      where.push("c.status = ?");
      params.push(status);
    }
    if (q) {
      where.push("(c.title LIKE ? OR c.summary LIKE ? OR c.category LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    const rows = await db.all(
      `SELECT c.*, (SELECT COUNT(*) FROM participations p WHERE p.contest_id = c.id) AS participant_count
       FROM contests c WHERE ${where.join(" AND ")}
       ORDER BY CASE c.status WHEN 'active' THEN 0 WHEN 'ended' THEN 1 ELSE 2 END,
                c.starts_at DESC NULLS LAST`,
      params
    );
    const contests = rows.map(shapeContest);
    res.render("contests", {
      ...locals,
      title: "مسابقات انجمن",
      description: `فهرست مسابقات و لیگ‌های دانش‌آموزی ${locals.settings.site_name || ""}`.trim(),
      active: "contests",
      contests,
      filterStatus: status,
      q,
      activeList: contests.filter((c) => c.status === "active"),
      endedList: contests.filter((c) => c.status !== "active"),
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── صفحه اختصاصی مسابقه ─────────────────────────
router.get("/contests/:slug", async (req, res, next) => {
  try {
    const locals = await baseLocals(req);
    const row = await db.get(
      `SELECT c.*, (SELECT COUNT(*) FROM participations p WHERE p.contest_id = c.id) AS participant_count
       FROM contests c WHERE c.slug = ? AND c.status <> 'draft'`,
      [req.params.slug]
    );
    if (!row) return res.status(404).render("404", { ...locals, title: "مسابقه یافت نشد", active: "contests" });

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

    const statusLabels = { registered: "ثبت‌نام‌شده", present: "حاضر", absent: "غایب", disqualified: "رد صلاحیت" };

    res.render("contest", {
      ...locals,
      title: row.title,
      description: row.summary || row.description.slice(0, 160),
      active: "contests",
      contest: shapeContest(row),
      showResults,
      participants: participants.map((p) => ({
        ...p,
        rank: p.rank,
        name: `${p.first_name} ${p.last_name}`,
        code: p.student_code,
        statusLabel: statusLabels[p.status] || p.status,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── تالار افتخارات ─────────────────────────
router.get("/honors", async (req, res, next) => {
  try {
    const locals = await baseLocals(req);
    const rows = await db.all(
      `SELECT h.*, s.first_name, s.last_name, s.student_code, s.school, s.grade,
              c.title AS contest_title, c.slug AS contest_slug
       FROM honors h JOIN students s ON s.id = h.student_id
       LEFT JOIN contests c ON c.id = h.contest_id
       WHERE s.public_enabled = TRUE
       ORDER BY h.created_at DESC LIMIT 300`
    );
    const medalOrder = { gold: 0, silver: 1, bronze: 2, honorable: 3, custom: 4 };
    const honors = rows
      .map((h) => ({
        id: h.id,
        title: h.title,
        medal: h.medal,
        rank: h.rank,
        note: h.note,
        dateLabel: formatDate(h.achieved_at),
        name: `${h.first_name} ${h.last_name}`,
        code: h.student_code,
        school: h.school,
        grade: h.grade,
        contestTitle: h.contest_title,
        contestSlug: h.contest_slug,
      }))
      .sort((a, b) => (medalOrder[a.medal] ?? 9) - (medalOrder[b.medal] ?? 9));

    const topStudents = await db.all(
      `SELECT s.student_code, s.first_name, s.last_name, s.school, s.grade,
              (SELECT COUNT(*) FROM participations p WHERE p.student_id = s.id) AS real_count,
              (SELECT COALESCE(SUM(m.count),0) FROM manual_stats m WHERE m.student_id = s.id) AS manual_count,
              (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) AS honor_count
       FROM students s WHERE s.public_enabled = TRUE
       ORDER BY honor_count DESC, real_count DESC LIMIT 20`
    );

    res.render("honors", {
      ...locals,
      title: "تالار افتخارات",
      description: "معرفی برگزیدگان و نفرات برتر مسابقات انجمن رباتیک انرژی اتمی بندرعباس",
      active: "honors",
      honors,
      topStudents: topStudents.map((s) => ({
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

// ───────────────────────── اطلاعیه‌ها ─────────────────────────
router.get("/news", async (req, res, next) => {
  try {
    const locals = await baseLocals(req);
    const rows = await db.all(
      `SELECT * FROM announcements WHERE status = 'published'
       ORDER BY pinned DESC, published_at DESC, created_at DESC`
    );
    res.render("news", {
      ...locals,
      title: "اطلاعیه‌ها و اخبار",
      description: "آخرین اطلاعیه‌ها و اخبار انجمن رباتیک انرژی اتمی بندرعباس",
      active: "news",
      announcements: rows.map((a) => ({
        ...a,
        pinned: !!a.pinned,
        dateLabel: formatDate(a.published_at || a.created_at),
        relative: relative(a.published_at || a.created_at),
        excerpt: a.body.length > 220 ? a.body.slice(0, 220).trim() + "…" : a.body,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/news/:slug", async (req, res, next) => {
  try {
    const locals = await baseLocals(req);
    const row = await db.get(
      `SELECT * FROM announcements WHERE slug = ? AND status = 'published'`,
      [req.params.slug]
    );
    if (!row) return res.status(404).render("404", { ...locals, title: "اطلاعیه یافت نشد", active: "news" });
    res.render("news-item", {
      ...locals,
      title: row.title,
      description: row.body.slice(0, 170),
      active: "news",
      item: {
        ...row,
        pinned: !!row.pinned,
        dateLabel: formatDate(row.published_at || row.created_at),
        relative: relative(row.published_at || row.created_at),
        bodyHtml: escapeHtml(row.body).replace(/\n/g, "<br>"),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── دانش‌آموزان ─────────────────────────
router.get("/students", async (req, res, next) => {
  try {
    const locals = await baseLocals(req);
    const q = String(req.query.q || "").trim();
    const where = ["s.public_enabled = TRUE"];
    const params = [];
    if (q) {
      where.push("(s.first_name LIKE ? OR s.last_name LIKE ? OR s.student_code LIKE ? OR s.school LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    const rows = await db.all(
      `SELECT s.*, 
              (SELECT COUNT(*) FROM participations p WHERE p.student_id = s.id) AS real_count,
              (SELECT COALESCE(SUM(m.count),0) FROM manual_stats m WHERE m.student_id = s.id) AS manual_count,
              (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) AS honor_count
       FROM students s WHERE ${where.join(" AND ")}
       ORDER BY honor_count DESC, real_count DESC, s.last_name LIMIT 300`,
      params
    );
    res.render("students", {
      ...locals,
      title: "دانش‌آموزان و شرکت‌کنندگان",
      description: "فهرست دانش‌آموزان و شرکت‌کنندگان انجمن رباتیک انرژی اتمی بندرعباس",
      active: "students",
      q,
      students: rows.map((s) => ({
        code: s.student_code,
        name: `${s.first_name} ${s.last_name}`,
        school: s.school,
        grade: s.grade,
        bio: s.public_bio,
        total: Number(s.real_count) + Number(s.manual_count),
        real: Number(s.real_count),
        manual: Number(s.manual_count),
        honors: Number(s.honor_count),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/students/:code", async (req, res, next) => {
  try {
    const locals = await baseLocals(req);
    const row = await db.get(
      `SELECT s.*,
              (SELECT COUNT(*) FROM participations p WHERE p.student_id = s.id) AS real_count,
              (SELECT COALESCE(SUM(m.count),0) FROM manual_stats m WHERE m.student_id = s.id) AS manual_count,
              (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) AS honor_count
       FROM students s WHERE s.student_code = ? AND s.public_enabled = TRUE`,
      [req.params.code]
    );
    if (!row) {
      return res.status(404).render("404", {
        ...locals,
        title: "پروفایل عمومی یافت نشد",
        description: "این پروفایل توسط مدیر انجمن منتشر نشده است.",
        active: "students",
      });
    }

    const [participations, honors, manualStats] = await Promise.all([
      db.all(
        `SELECT p.status, p.rank, p.score, p.note, c.title, c.slug, c.status AS contest_status, c.starts_at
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

    const statusLabels = { registered: "ثبت‌نام‌شده", present: "حاضر", absent: "غایب", disqualified: "رد صلاحیت" };

    res.render("student", {
      ...locals,
      title: `${row.first_name} ${row.last_name} — پروفایل دانش‌آموز`,
      description: `سوابق و افتخارات ${row.first_name} ${row.last_name} در مسابقات انجمن رباتیک انرژی اتمی بندرعباس`,
      active: "students",
      student: {
        ...row,
        name: `${row.first_name} ${row.last_name}`,
        total: Number(row.real_count) + Number(row.manual_count),
        real: Number(row.real_count),
        manual: Number(row.manual_count),
        honors: Number(row.honor_count),
      },
      participations: participations.map((p) => ({
        ...p,
        dateLabel: formatDate(p.starts_at),
        statusLabel: statusLabels[p.status] || p.status,
      })),
      honors: honors.map((h) => ({
        ...h,
        dateLabel: formatDate(h.achieved_at),
      })),
      manualStats: manualStats.map((m) => ({ ...m, count: Number(m.count) })),
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── ثبت‌نام دانش‌آموز ─────────────────────────
router.get("/register", async (req, res, next) => {
  try {
    const locals = await baseLocals(req);
    res.render("register", {
      ...locals,
      title: "ثبت‌نام دانش‌آموزان",
      description: "ثبت‌نام دانش‌آموزان در انجمن رباتیک انرژی اتمی بندرعباس برای شرکت در مسابقات",
      active: "register",
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── درباره انجمن ─────────────────────────
router.get("/about", async (req, res, next) => {
  try {
    const locals = await baseLocals(req);
    res.render("about", {
      ...locals,
      title: "درباره انجمن",
      description: "درباره انجمن رباتیک انرژی اتمی بندرعباس",
      active: "about",
      aboutText: locals.settings.about_text || "",
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── پنل مدیریت ─────────────────────────
router.get("/admin/login", (req, res) => {
  if (req.admin) return res.redirect("/admin");
  res.render("admin/login", {
    title: "ورود مدیر انجمن",
    layout: false,
    error: req.query.error || "",
  });
});

router.get("/admin", requireAdmin, (req, res) => {
  res.render("admin/app", {
    title: "پنل مدیریت انجمن رباتیک",
    layout: false,
    admin: req.admin,
  });
});

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

module.exports = router;
