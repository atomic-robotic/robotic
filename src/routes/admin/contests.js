// src/routes/admin/contests.js — مدیریت مسابقات، شرکت‌کنندگان و نتایج
const express = require("express");
const { db, transaction } = require("../../db");
const { logActivity } = require("../../middleware/auth");
const { validate, str, int, oneOf, date, bool } = require("../../utils/validate");
const { uniqueSlug } = require("../../utils/slug");
const { nowISO } = require("../../utils/date");

const router = express.Router();

const STATUSES = ["draft", "active", "ended", "cancelled"];
const PARTICIPATION_STATUS = ["registered", "present", "absent", "disqualified"];

const COUNTS_SQL = `
  (SELECT COUNT(*) FROM participations p WHERE p.contest_id = c.id) AS participant_count,
  (SELECT COUNT(*) FROM participations p WHERE p.contest_id = c.id AND p.status = 'present') AS present_count
`;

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
    location: row.location,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    participantCount: Number(row.participant_count || 0),
    presentCount: Number(row.present_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const contestSchema = {
  title: (v) => str(v, { required: true, max: 200, label: "عنوان مسابقه" }),
  summary: (v) => str(v, { max: 400, label: "خلاصه" }),
  description: (v) => str(v, { max: 20000, label: "توضیحات" }),
  rules: (v) => str(v, { max: 20000, label: "قوانین" }),
  schedule: (v) => str(v, { max: 8000, label: "زمان‌بندی" }),
  category: (v) => str(v, { max: 60, label: "دسته‌بندی" }),
  difficulty: (v) => str(v, { max: 40, label: "سطح دشواری" }),
  status: (v) => oneOf(v, STATUSES, { required: true, label: "وضعیت" }),
  location: (v) => str(v, { max: 200, label: "مکان" }),
  startsAt: (v) => date(v, { label: "زمان شروع" }),
  endsAt: (v) => date(v, { label: "زمان پایان" }),
  codeBlock: (v) => str(v, { max: 2000, label: "کد/لینک" }),
};

// ───────────────────────── فهرست مسابقات ─────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const status = String(req.query.status || "").trim();
    const q = String(req.query.q || "").trim();
    const where = [];
    const params = [];
    if (status && STATUSES.includes(status)) {
      where.push("c.status = ?");
      params.push(status);
    }
    if (q) {
      where.push("(c.title LIKE ? OR c.category LIKE ?)");
      params.push(`%${q}%`, `%${q}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const rows = await db.all(
      `SELECT c.*, ${COUNTS_SQL} FROM contests c ${whereSql}
       ORDER BY CASE c.status WHEN 'active' THEN 0 WHEN 'ended' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END,
                c.starts_at DESC NULLS LAST, c.created_at DESC`,
      params
    );
    const grouped = { active: [], ended: [], draft: [], cancelled: [] };
    for (const r of rows) grouped[r.status]?.push(shapeContest(r));
    res.json({ ok: true, items: rows.map(shapeContest), grouped });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── جزئیات مسابقه + شرکت‌کنندگان ─────────────────────────
router.get("/:id(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const row = await db.get(`SELECT c.*, ${COUNTS_SQL} FROM contests c WHERE c.id = ?`, [id]);
    if (!row) return res.status(404).json({ ok: false, error: "مسابقه یافت نشد" });

    const participants = await db.all(
      `SELECT p.*, s.first_name, s.last_name, s.student_code, s.school, s.grade
       FROM participations p JOIN students s ON s.id = p.student_id
       WHERE p.contest_id = ?
       ORDER BY p.rank ASC NULLS LAST, p.score DESC NULLS LAST, s.last_name`,
      [id]
    );

    res.json({
      ok: true,
      contest: shapeContest(row),
      participants: participants.map((p) => ({
        id: p.id,
        studentId: p.student_id,
        name: `${p.first_name} ${p.last_name}`,
        code: p.student_code,
        school: p.school,
        grade: p.grade,
        status: p.status,
        score: p.score,
        rank: p.rank,
        note: p.note,
        createdAt: p.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── ایجاد مسابقه ─────────────────────────
router.post("/", async (req, res, next) => {
  try {
    const body = validate(contestSchema, req.body || {});
    if (body.startsAt && body.endsAt && new Date(body.startsAt) > new Date(body.endsAt)) {
      return res.status(422).json({ ok: false, errors: { endsAt: "زمان پایان باید بعد از زمان شروع باشد" } });
    }
    const slug = await uniqueSlug(body.title, "contests");
    const now = nowISO();

    const r = await db.run(
      `INSERT INTO contests (title, slug, summary, description, rules, schedule, category, difficulty,
                             status, location, starts_at, ends_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [body.title, slug, body.summary, body.description, body.rules, body.schedule,
       body.category || "عمومی", body.difficulty || "متوسط", body.status, body.location,
       body.startsAt, body.endsAt, now, now]
    );

    await logActivity(req, "create", "contest", r.lastInsertRowid, `ایجاد مسابقه «${body.title}»`);
    res.status(201).json({ ok: true, id: r.lastInsertRowid, slug });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── ویرایش مسابقه ─────────────────────────
router.put("/:id(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const current = await db.get("SELECT * FROM contests WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "مسابقه یافت نشد" });

    const body = validate(contestSchema, {
      title: req.body?.title ?? current.title,
      summary: req.body?.summary ?? current.summary,
      description: req.body?.description ?? current.description,
      rules: req.body?.rules ?? current.rules,
      schedule: req.body?.schedule ?? current.schedule,
      category: req.body?.category ?? current.category,
      difficulty: req.body?.difficulty ?? current.difficulty,
      status: req.body?.status ?? current.status,
      location: req.body?.location ?? current.location,
      startsAt: req.body?.startsAt ?? current.starts_at,
      endsAt: req.body?.endsAt ?? current.ends_at,
    });

    if (body.startsAt && body.endsAt && new Date(body.startsAt) > new Date(body.endsAt)) {
      return res.status(422).json({ ok: false, errors: { endsAt: "زمان پایان باید بعد از زمان شروع باشد" } });
    }

    let slug = current.slug;
    if (body.title !== current.title) slug = await uniqueSlug(body.title, "contests", id);

    await db.run(
      `UPDATE contests SET title = ?, slug = ?, summary = ?, description = ?, rules = ?, schedule = ?,
              category = ?, difficulty = ?, status = ?, location = ?, starts_at = ?, ends_at = ?,
              updated_at = ?
       WHERE id = ?`,
      [body.title, slug, body.summary, body.description, body.rules, body.schedule,
       body.category, body.difficulty, body.status, body.location, body.startsAt, body.endsAt,
       nowISO(), id]
    );

    await logActivity(req, "update", "contest", id, `ویرایش مسابقه «${body.title}»`);
    res.json({ ok: true, slug });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── حذف مسابقه ─────────────────────────
router.delete("/:id(\\d+)", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const current = await db.get("SELECT * FROM contests WHERE id = ?", [id]);
    if (!current) return res.status(404).json({ ok: false, error: "مسابقه یافت نشد" });

    await transaction(async (t) => {
      // افتخارات وابسته حذف نمی‌شوند؛ فقط پیوند آن‌ها قطع می‌شود
      await t.run("UPDATE honors SET contest_id = NULL WHERE contest_id = ?", [id]);
      await t.run("DELETE FROM contests WHERE id = ?", [id]);
    });

    await logActivity(req, "delete", "contest", id, `حذف مسابقه «${current.title}»`);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────── افزودن شرکت‌کننده به مسابقه ─────────────────────────
router.post("/:id(\\d+)/participants", async (req, res, next) => {
  try {
    const contestId = Number(req.params.id);
    const contest = await db.get("SELECT id, title FROM contests WHERE id = ?", [contestId]);
    if (!contest) return res.status(404).json({ ok: false, error: "مسابقه یافت نشد" });

    const body = validate(
      {
        studentId: (v) => int(v, { required: true, min: 1, label: "دانش‌آموز" }),
        status: (v) => oneOf(v, PARTICIPATION_STATUS, { label: "وضعیت حضور" }),
        score: (v) => int(v, { min: 0, max: 1000, label: "امتیاز" }),
        rank: (v) => int(v, { min: 1, max: 1000, label: "رتبه" }),
        note: (v) => str(v, { max: 1000, label: "یادداشت" }),
      },
      req.body || {}
    );

    const student = await db.get("SELECT id, first_name, last_name FROM students WHERE id = ?", [body.studentId]);
    if (!student) return res.status(404).json({ ok: false, error: "دانش‌آموز یافت نشد" });

    const now = nowISO();
    const existing = await db.get(
      "SELECT id FROM participations WHERE contest_id = ? AND student_id = ?",
      [contestId, body.studentId]
    );

    if (existing) {
      await db.run(
        `UPDATE participations SET status = ?, score = ?, rank = ?, note = ?, updated_at = ? WHERE id = ?`,
        [body.status, body.score, body.rank, body.note, now, existing.id]
      );
    } else {
      await db.run(
        `INSERT INTO participations (contest_id, student_id, status, score, rank, note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [contestId, body.studentId, body.status, body.score, body.rank, body.note, now, now]
      );
    }

    await logActivity(req, "participation", "contest", contestId,
      `افزودن «${student.first_name} ${student.last_name}» به مسابقه «${contest.title}»`);
    res.status(201).json({ ok: true, updated: !!existing });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
