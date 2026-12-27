// src/services/stats.js — آمار داشبورد و آمار عمومی سایت
const { db } = require("../db");

const num = (v) => Number(v || 0);

async function one(sql, params = []) {
  const row = await db.get(sql, params);
  return row || {};
}

/** برچسب ماه فارسی برای بازه ۱۲ ماه گذشته */
function last12Months() {
  const out = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: new Intl.DateTimeFormat("fa-IR", { month: "long" }).format(d),
      year: d.getFullYear(),
    });
  }
  return out;
}

function aggregateByMonth(rows, field = "created_at") {
  const map = new Map();
  for (const r of rows) {
    if (!r[field]) continue;
    const key = String(r[field]).slice(0, 7);
    map.set(key, (map.get(key) || 0) + 1);
  }
  return map;
}

/** آمار کامل پنل مدیریت */
async function adminDashboard() {
  const [
    totalStudents,
    totalContests,
    activeContests,
    endedContests,
    draftContests,
    totalParticipations,
    uniqueParticipants,
    totalHonors,
    totalAnnouncements,
    publicStudents,
  ] = await Promise.all([
    one("SELECT COUNT(*) AS c FROM students"),
    one("SELECT COUNT(*) AS c FROM contests"),
    one("SELECT COUNT(*) AS c FROM contests WHERE status = 'active'"),
    one("SELECT COUNT(*) AS c FROM contests WHERE status = 'ended'"),
    one("SELECT COUNT(*) AS c FROM contests WHERE status = 'draft'"),
    one("SELECT COUNT(*) AS c FROM participations"),
    one("SELECT COUNT(DISTINCT student_id) AS c FROM participations"),
    one("SELECT COUNT(*) AS c FROM honors"),
    one("SELECT COUNT(*) AS c FROM announcements WHERE status = 'published'"),
    one("SELECT COUNT(*) AS c FROM students WHERE public_enabled = TRUE"),
  ]);

  const months = last12Months();
  const firstKey = months[0].key + "-01";
  const [partRows, studentRows] = await Promise.all([
    db.all("SELECT created_at FROM participations WHERE created_at >= ?", [firstKey]),
    db.all("SELECT created_at FROM students WHERE created_at >= ?", [firstKey]),
  ]);
  const partMap = aggregateByMonth(partRows);
  const studentMap = aggregateByMonth(studentRows);

  const topStudents = await db.all(
    `SELECT s.id, s.student_code, s.first_name, s.last_name, s.school, s.grade,
            COUNT(p.id) AS participation_count,
            (SELECT COUNT(*) FROM honors h WHERE h.student_id = s.id) AS honor_count
     FROM students s
     JOIN participations p ON p.student_id = s.id
     GROUP BY s.id
     ORDER BY participation_count DESC, honor_count DESC, s.last_name
     LIMIT 10`
  );

  const byMedal = await db.all("SELECT medal, COUNT(*) AS c FROM honors GROUP BY medal");
  const bySchool = await db.all(
    `SELECT school, COUNT(*) AS c FROM students
     WHERE school <> '' GROUP BY school ORDER BY c DESC LIMIT 8`
  );
  const recentActivity = await db.all(
    `SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 15`
  );
  const recentStudents = await db.all(
    `SELECT id, student_code, first_name, last_name, school, created_at
     FROM students ORDER BY created_at DESC LIMIT 6`
  );

  const statusCounts = {
    active: num(activeContests.c),
    ended: num(endedContests.c),
    draft: num(draftContests.c),
    total: num(totalContests.c),
  };

  return {
    totals: {
      students: num(totalStudents.c),
      contests: num(totalContests.c),
      participations: num(totalParticipations.c),
      participants: num(uniqueParticipants.c),
      honors: num(totalHonors.c),
      announcements: num(totalAnnouncements.c),
      publicStudents: num(publicStudents.c),
      ...statusCounts,
    },
    charts: {
      months: months.map((m) => m.label),
      participations: months.map((m) => partMap.get(m.key) || 0),
      newStudents: months.map((m) => studentMap.get(m.key) || 0),
      medals: {
        gold: num(byMedal.find((m) => m.medal === "gold")?.c),
        silver: num(byMedal.find((m) => m.medal === "silver")?.c),
        bronze: num(byMedal.find((m) => m.medal === "bronze")?.c),
        honorable: num(byMedal.find((m) => m.medal === "honorable")?.c),
        custom: num(byMedal.find((m) => m.medal === "custom")?.c),
      },
      schools: bySchool.map((s) => ({ name: s.school, count: num(s.c) })),
    },
    topStudents: topStudents.map((s) => ({
      id: s.id,
      code: s.student_code,
      name: `${s.first_name} ${s.last_name}`,
      school: s.school,
      grade: s.grade,
      participations: num(s.participation_count),
      honors: num(s.honor_count),
    })),
    recentActivity,
    recentStudents,
  };
}

/** آمار عمومی برای صفحه اصلی */
async function publicStats() {
  const [contests, active, ended, students, participants, honors, announcements] =
    await Promise.all([
      one("SELECT COUNT(*) AS c FROM contests WHERE status <> 'draft'"),
      one("SELECT COUNT(*) AS c FROM contests WHERE status = 'active'"),
      one("SELECT COUNT(*) AS c FROM contests WHERE status = 'ended'"),
      // «دانش‌آموز عضو» = همه ثبت‌نام‌شده‌ها (نمایش پروفایل عمومی جداست)
      one("SELECT COUNT(*) AS c FROM students"),
      one("SELECT COUNT(DISTINCT student_id) AS c FROM participations"),
      one("SELECT COUNT(*) AS c FROM honors"),
      one("SELECT COUNT(*) AS c FROM announcements WHERE status = 'published'"),
    ]);

  return {
    contests: num(contests.c),
    activeContests: num(active.c),
    endedContests: num(ended.c),
    students: num(students.c),
    participants: num(participants.c),
    honors: num(honors.c),
    announcements: num(announcements.c),
  };
}

module.exports = { adminDashboard, publicStats };
