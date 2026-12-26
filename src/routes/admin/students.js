// src/routes/admin/students.js — مدیریت دانش‌آموزان، سوابق مسابقات، آمار دستی و افتخارات
const express = require("express");
const { db, transaction } = require("../../db");
const { logActivity } = require("../../middleware/auth");
const { validate, str, int, bool, oneOf, name } = require("../../utils/validate");
const { nowISO } = require("../../utils/date");

const router = express.Router();

const GRADES = ["اول", "دوم", "سوم", "چهارم", "پنجم", "ششم", "هفتم", "هشتم", "نهم", "دهم", "یازدهم", "دوازدهم", "فارغ‌التحصیل"];

/** محاسبه تعداد مسابقات واقعی + آمار دستی برای یک ردیف دانش‌آموز */
const COUNTS_SQL = `
  (SELECT COUNT(*) FROM participations p WHERE p.student_id = s.id) AS real_count,
  (SELECT COALESCE(SUM(m.count), 0) FROM manual_stats m WHERE m.student_id = s.id) AS manual_count,
  (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) AS honor_count
`;

function shapeStudent(row) {
  const real = Number(row.real_count || 0);
  const manual = Number(row.manual_count || 0);
  return {
    id: row.id,
    code: row.student_code,
    firstName: row.first_name,
    lastName: row.last_name,
    fullName: `${row.first_name} ${row.last_name}`,
    school: row.school,
    grade: row.grade,
    phone: row.phone,
    notes: row.notes,
    publicBio: row.public_bio,
    publicEnabled: !!row.public_enabled,
    manualCompetitions: Number(row.manual_competitions || 0),
    realCount: real,
    manualCount: manual,
    totalParticipations: real + manual,
    honorCount: Number(row.honor_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** تولید شناسه اختصاصی «RB-0001» */
async function generateCode() {
  const rows = await db.all("SELECT student_code FROM students WHERE student_code LIKE 'RB-%'");
  let max = 0;
  for (const r of rows) {
    const n = Number(String(r.student_code).replace(/^RB-/, ""));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `RB-${String(max + 1).padStart(4, "0")}`;
}

// ───────────────────────── فهرست و جست‌وجو ─────────────────────────
router.get("/students", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    const school = String(req.query.school || "").trim();
    const grade = String(req.query.grade || "").trim();
    const visibility = String(req.query.visibility || "").trim(); // public | private
    const sort = String(req.query.sort || "newest");
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(5, Number(req.query.limit) || 20));

    const where = [];
    const params = [];
    if (q) {
      where.push("(s.first_name LIKE ? OR s.last_name LIKE ? OR s.student_code LIKE ? OR s.school LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    if (school) {
      where.push("s.school = ?");
      params.push(school);
    }
    if (grade) {
      where.push("s.grade = ?");
      params.push(grade);
    }
    if (visibility === "public") where.push("s.public_enabled = TRUE");
    if (visibility === "private") where.push("s.public_enabled = FALSE");

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const orderSql = {
      newest: "s.created_at DESC",
      oldest: "s.created_at ASC",
      name: "s.last_name ASC, s.first_name ASC",
      most: "real_count DESC, s.last_name ASC",
    }[sort] || "s.created_at DESC";

    const totalRow = await db.get(`SELECT COUNT(*) AS c FROM students s ${whereSql}`, params);
    const rows = await db.all(
      `SELECT s.*, ${COUNTS_SQL}
       FROM students s ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );

    // فهرست مدارس و پایه‌ها برای فیلتر
    const [schools, grades] = await Promise.all([
      db.all("SELECT DISTINCT school FROM students WHERE school <> '' ORDER BY school"),
      db.all("SELECT DISTINCT grade FROM students WHERE grade <> '' ORDER BY grade"),
    ]);

    const total = Number(totalRow?.c || 0);
    res.json({
      ok: true,
      items: rows.map(shapeStudent),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
      filters: {
        schools: schools.map((s) => s.school),
        grades: grades.map((g) => g.grade),
        gradeOptions: GRADES,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── جست‌وجوی سریع (انتخاب دانش‌آموز) ─────────────────────────
router.get("/students/quick-search", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q) return res.json({ ok: true, items: [] });
    const like = `%${q}%`;
    const rows = await db.all(
      `SELECT s.*, ${COUNTS_SQL} FROM students s
       WHERE s.first_name LIKE ? OR s.last_name LIKE ? OR s.student_code LIKE ? OR s.school LIKE ?
       ORDER BY s.last_name LIMIT 12`,
      [like, like, like, like]
    );
    res.json({ ok: true, items: rows.map(shapeStudent) });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── پروفایل کامل ─────────────────────────
router.get("/students/:id(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const row = await db.get(`SELECT s.*, ${COUNTS_SQL} FROM students s WHERE s.id = ?`, [id]);
    if (!row) return res.status(404).json({ ok: false, error: "دانش‌آموز یافت نشد" });

    const [participations, honors, manualStats] = await Promise.all([
      db.all(
        `SELECT p.*, c.title AS contest_title, c.slug AS contest_slug, c.status AS contest_status,
                c.starts_at, c.ends_at, c.category
         FROM participations p
         JOIN contests c ON c.id = p.contest_id
         WHERE p.student_id = ?
         ORDER BY c.starts_at DESC, p.created_at DESC`,
        [id]
      ),
      db.all(
        `SELECT h.*, c.title AS contest_title, c.slug AS contest_slug
         FROM honors h LEFT JOIN contests c ON c.id = h.contest_id
         WHERE h.student_id = ? ORDER BY h.achieved_at DESC, h.created_at DESC`,
        [id]
      ),
      db.all("SELECT * FROM manual_stats WHERE student_id = ? ORDER BY created_at DESC", [id]),
    ]);

    // تاریخچه فعالیت‌ها: ترکیب سوابق مسابقه، افتخارات و آمار دستی
    const timeline = [
      ...participations.map((p) => ({
        type: "participation",
        date: p.created_at,
        title: `شرکت در مسابقه «${p.contest_title}»`,
        detail: p.note || "",
        refId: p.id,
      })),
      ...honors.map((h) => ({
        type: "honor",
        date: h.achieved_at || h.created_at,
        title: h.title,
        detail: h.note || "",
        refId: h.id,
      })),
      ...manualStats.map((m) => ({
        type: "manual",
        date: m.created_at,
        title: `ثبت دستی: ${m.label} (${m.count} مورد)`,
        detail: m.note || "",
        refId: m.id,
      })),
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json({
      ok: true,
      student: shapeStudent(row),
      participations: participations.map((p) => ({
        id: p.id,
        contestId: p.contest_id,
        contestTitle: p.contest_title,
        contestSlug: p.contest_slug,
        contestStatus: p.contest_status,
        category: p.category,
        startsAt: p.starts_at,
        endsAt: p.ends_at,
        status: p.status,
        score: p.score,
        rank: p.rank,
        note: p.note,
        createdAt: p.created_at,
      })),
      honors: honors.map((h) => ({
        id: h.id,
        contestId: h.contest_id,
        contestTitle: h.contest_title,
        title: h.title,
        medal: h.medal,
        rank: h.rank,
        note: h.note,
        achievedAt: h.achieved_at,
        createdAt: h.created_at,
      })),
      manualStats: manualStats.map((m) => ({
        id: m.id,
        label: m.label,
        count: Number(m.count),
        note: m.note,
        createdAt: m.created_at,
      })),
      timeline,
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── ایجاد دانش‌آموز ─────────────────────────
const studentSchema = {
  firstName: (v) => name(v, { label: "نام" }),
  lastName: (v) => name(v, { label: "نام خانوادگی" }),
  school: (v) => str(v, { max: 120, label: "نام مدرسه" }),
  grade: (v) => str(v, { max: 40, label: "پایه تحصیلی" }),
  phone: (v) => str(v, { max: 20, label: "شماره تماس" }),
  notes: (v) => str(v, { max: 4000, label: "توضیحات مدیر" }),
  publicBio: (v) => str(v, { max: 2000, label: "بیوگرافی عمومی" }),
  publicEnabled: (v) => bool(v, { label: "نمایش عمومی" }),
  code: (v) => str(v, { max: 30, label: "شناسه اختصاصی" }),
  manualCompetitions: (v) => int(v, { min: 0, max: 999, label: "تعداد مسابقات (دستی)" }),
};

router.post("/students", async (req, res, next) => {
  try {
    const body = validate(studentSchema, req.body || {});
    const now = nowISO();
    const code = body.code || (await generateCode());

    const existing = await db.get("SELECT id FROM students WHERE student_code = ?", [code]);
    if (existing) return res.status(409).json({ ok: false, errors: { code: "این شناسه قبلاً ثبت شده است" } });

    const result = await db.run(
      `INSERT INTO students (student_code, first_name, last_name, school, grade, phone, notes,
                             public_bio, public_enabled, manual_competitions, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`,
      [code, body.firstName, body.lastName, body.school, body.grade, body.phone, body.notes,
       body.publicBio, body.publicEnabled, body.manualCompetitions || 0, now, now]
    );

    await logActivity(req, "create", "student", result.lastInsertRowid,
      `افزودن دانش‌آموز «${body.firstName} ${body.lastName}» (${code})`);
    res.status(201).json({ ok: true, id: result.lastInsertRowid, code });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── ویرایش دانش‌آموز ─────────────────────────
router.put("/students/:id(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const current = await db.get("SELECT * FROM students WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "دانش‌آموز یافت نشد" });

    const body = validate(studentSchema, req.body || {});
    if (body.code && body.code !== current.student_code) {
      const dup = await db.get("SELECT id FROM students WHERE student_code = ? AND id <> ?", [body.code, id]);
      if (dup) return res.status(409).json({ ok: false, errors: { code: "این شناسه قبلاً ثبت شده است" } });
    }

    await db.run(
      `UPDATE students SET student_code = ?, first_name = ?, last_name = ?, school = ?, grade = ?,
              phone = ?, notes = ?, public_bio = ?, public_enabled = ?, manual_competitions = ?, updated_at = ?
       WHERE id = ?`,
      [body.code || current.student_code, body.firstName, body.lastName, body.school, body.grade,
       body.phone, body.notes, body.publicBio, body.publicEnabled, body.manualCompetitions || 0, nowISO(), id]
    );

    await logActivity(req, "update", "student", id, `ویرایش اطلاعات «${body.firstName} ${body.lastName}»`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── حذف دانش‌آموز ─────────────────────────
router.delete("/students/:id(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const current = await db.get("SELECT * FROM students WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "دانش‌آموز یافت نشد" });

    await db.run("DELETE FROM students WHERE id = ?", [id]);
    await logActivity(req, "delete", "student", id,
      `حذف دانش‌آموز «${current.first_name} ${current.last_name}» (${current.student_code})`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── سوابق مسابقه ─────────────────────────
const participationSchema = {
  contestId: (v) => int(v, { required: true, min: 1, label: "مسابقه" }),
  status: (v) => oneOf(v, ["registered", "present", "absent", "disqualified"], { label: "وضعیت حضور" }),
  score: (v) => int(v, { min: 0, max: 1000, label: "امتیاز" }),
  rank: (v) => int(v, { min: 1, max: 1000, label: "رتبه" }),
  note: (v) => str(v, { max: 1000, label: "یادداشت" }),
};

router.post("/students/:id(\\d+)/participations", async (req, res, next) => {
  try {
    const studentId = Number(req.params.id);
    const student = await db.get("SELECT id FROM students WHERE id = ?", [studentId]);
    if (!student) return res.status(404).json({ ok: false, error: "دانش‌آموز یافت نشد" });

    const body = validate(participationSchema, req.body || {});
    const contest = await db.get("SELECT id, title FROM contests WHERE id = ?", [body.contestId]);
    if (!contest) return res.status(404).json({ ok: false, error: "مسابقه یافت نشد" });

    const now = nowISO();
    const existing = await db.get(
      "SELECT id FROM participations WHERE contest_id = ? AND student_id = ?",
      [body.contestId, studentId]
    );

    let id;
    if (existing) {
      await db.run(
        `UPDATE participations SET status = ?, score = ?, rank = ?, note = ?, updated_at = ? WHERE id = ?`,
        [body.status, body.score, body.rank, body.note, now, existing.id]
      );
      id = existing.id;
    } else {
      const r = await db.run(
        `INSERT INTO participations (contest_id, student_id, status, score, rank, note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        [body.contestId, studentId, body.status, body.score, body.rank, body.note, now, now]
      );
      id = r.lastInsertRowid;
    }

    await logActivity(req, "participation", "student", studentId,
      `ثبت سوابق «${contest.title}» برای دانش‌آموز #${studentId}`);
    res.status(201).json({ ok: true, id, updated: !!existing });
  } catch (err) {
    next(err);
  }
});

router.put("/participations/:pid(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.pid);
    const current = await db.get("SELECT * FROM participations WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "سوابق یافت نشد" });

    const merged = {
      contestId: req.body?.contestId ?? current.contest_id,
      status: req.body?.status ?? current.status,
      score: req.body?.score ?? current.score,
      rank: req.body?.rank ?? current.rank,
      note: req.body?.note ?? current.note,
    };
    const body = validate(participationSchema, merged);
    const contest = await db.get("SELECT id FROM contests WHERE id = ?", [body.contestId]);
    if (!contest) return res.status(404).json({ ok: false, error: "مسابقه یافت نشد" });

    await db.run(
      `UPDATE participations SET status = ?, score = ?, rank = ?, note = ?, updated_at = ? WHERE id = ?`,
      [body.status, body.score, body.rank, body.note, nowISO(), id]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete("/participations/:pid(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.pid);
    const current = await db.get("SELECT * FROM participations WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "سوابق یافت نشد" });
    await db.run("DELETE FROM participations WHERE id = ?", [id]);
    await logActivity(req, "participation_delete", "student", current.student_id, "حذف یک سوابق مسابقه");
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── آمار دستی (هم‌هنگام با فهرست واقعی) ─────────────────────────
router.post("/students/:id(\\d+)/manual-stats", async (req, res, next) => {
  try {
    const studentId = Number(req.params.id);
    const student = await db.get("SELECT id FROM students WHERE id = ?", [studentId]);
    if (!student) return res.status(404).json({ ok: false, error: "دانش‌آموز یافت نشد" });

    const body = validate(
      {
        label: (v) => str(v, { required: true, max: 120, label: "عنوان" }),
        count: (v) => int(v, { required: true, min: 0, max: 10000, label: "تعداد" }),
        note: (v) => str(v, { max: 1000, label: "توضیح" }),
      },
      req.body || {}
    );

    const r = await db.run(
      `INSERT INTO manual_stats (student_id, label, count, note, created_at)
       VALUES (?, ?, ?, ?, ?) RETURNING id`,
      [studentId, body.label, body.count, body.note, nowISO()]
    );
    await logActivity(req, "manual_stat", "student", studentId,
      `ثبت آمار دستی «${body.label}» = ${body.count}`);
    res.status(201).json({ ok: true, id: r.lastInsertRowid });
  } catch (err) {
    next(err);
  }
});

router.put("/manual-stats/:mid(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.mid);
    const current = await db.get("SELECT * FROM manual_stats WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "رکورد یافت نشد" });

    const body = validate(
      {
        label: (v) => str(v, { required: true, max: 120, label: "عنوان" }),
        count: (v) => int(v, { required: true, min: 0, max: 10000, label: "تعداد" }),
        note: (v) => str(v, { max: 1000, label: "توضیح" }),
      },
      { label: req.body?.label ?? current.label, count: req.body?.count ?? current.count, note: req.body?.note ?? current.note }
    );

    await db.run("UPDATE manual_stats SET label = ?, count = ?, note = ? WHERE id = ?", [
      body.label, body.count, body.note, id,
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete("/manual-stats/:mid(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.mid);
    const current = await db.get("SELECT * FROM manual_stats WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "رکورد یافت نشد" });
    await db.run("DELETE FROM manual_stats WHERE id = ?", [id]);
    await logActivity(req, "manual_stat_delete", "student", current.student_id, `حذف آمار دستی «${current.label}»`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── افتخارات ─────────────────────────
router.post("/students/:id(\\d+)/honors", async (req, res, next) => {
  try {
    const studentId = Number(req.params.id);
    const student = await db.get("SELECT id FROM students WHERE id = ?", [studentId]);
    if (!student) return res.status(404).json({ ok: false, error: "دانش‌آموز یافت نشد" });

    const body = validate(
      {
        title: (v) => str(v, { required: true, max: 200, label: "عنوان افتخار" }),
        medal: (v) => oneOf(v, ["gold", "silver", "bronze", "honorable", "custom"], { label: "نوع مدال" }),
        contestId: (v) => int(v, { min: 1, label: "مسابقه" }),
        rank: (v) => int(v, { min: 1, max: 100, label: "رتبه" }),
        note: (v) => str(v, { max: 1000, label: "توضیح" }),
        achievedAt: (v) => str(v, { max: 40, label: "تاریخ" }),
      },
      req.body || {}
    );

    const r = await db.run(
      `INSERT INTO honors (student_id, contest_id, title, medal, rank, note, achieved_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [studentId, body.contestId, body.title, body.medal, body.rank, body.note,
       body.achievedAt || null, nowISO()]
    );
    await logActivity(req, "honor", "student", studentId, `ثبت افتخار «${body.title}»`);
    res.status(201).json({ ok: true, id: r.lastInsertRowid });
  } catch (err) {
    next(err);
  }
});

router.delete("/honors/:hid(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.hid);
    const current = await db.get("SELECT * FROM honors WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "افتخاری یافت نشد" });
    await db.run("DELETE FROM honors WHERE id = ?", [id]);
    await logActivity(req, "honor_delete", "student", current.student_id, `حذف افتخار «${current.title}»`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
