// src/db/schema.js — اسکیمای دیتابیس برای هر دو راننده (PostgreSQL و SQLite)
// تمام تاریخ‌ها از سمت JS با فرمت ISO ذخیره می‌شوند تا بین دو راننده یکسان بمانند.

const POSTGRES = `
CREATE TABLE IF NOT EXISTS admins (
  id            BIGSERIAL PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS students (
  id             BIGSERIAL PRIMARY KEY,
  student_code   TEXT NOT NULL UNIQUE,
  first_name     TEXT NOT NULL,
  last_name      TEXT NOT NULL,
  school         TEXT NOT NULL DEFAULT '',
  grade          TEXT NOT NULL DEFAULT '',
  phone          TEXT NOT NULL DEFAULT '',
  notes          TEXT NOT NULL DEFAULT '',
  public_bio     TEXT NOT NULL DEFAULT '',
  public_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS manual_stats (
  id         BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  label      TEXT NOT NULL,
  count      INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  note       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contests (
  id          BIGSERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  summary     TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  rules       TEXT NOT NULL DEFAULT '',
  schedule    TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL DEFAULT 'عمومی',
  difficulty  TEXT NOT NULL DEFAULT 'متوسط',
  status      TEXT NOT NULL DEFAULT 'draft'
              CHECK (status IN ('draft','active','ended','cancelled')),
  location    TEXT NOT NULL DEFAULT '',
  starts_at   TEXT,
  ends_at     TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS participations (
  id         BIGSERIAL PRIMARY KEY,
  contest_id BIGINT NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status     TEXT NOT NULL DEFAULT 'registered'
             CHECK (status IN ('registered','present','absent','disqualified')),
  score      INTEGER,
  rank       INTEGER,
  note       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (contest_id, student_id)
);

CREATE TABLE IF NOT EXISTS honors (
  id          BIGSERIAL PRIMARY KEY,
  student_id  BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  contest_id  BIGINT REFERENCES contests(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  medal       TEXT NOT NULL DEFAULT 'honorable'
              CHECK (medal IN ('gold','silver','bronze','honorable','custom')),
  rank        INTEGER,
  note        TEXT NOT NULL DEFAULT '',
  achieved_at TEXT,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS announcements (
  id           BIGSERIAL PRIMARY KEY,
  title        TEXT NOT NULL,
  slug         TEXT NOT NULL UNIQUE,
  body         TEXT NOT NULL,
  pinned       BOOLEAN NOT NULL DEFAULT FALSE,
  status       TEXT NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft','published')),
  published_at TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id          BIGSERIAL PRIMARY KEY,
  admin_id    BIGINT,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id   BIGINT,
  summary     TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_students_public ON students(public_enabled);
CREATE INDEX IF NOT EXISTS idx_students_name ON students(last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_manual_stats_student ON manual_stats(student_id);
CREATE INDEX IF NOT EXISTS idx_contests_status ON contests(status);
CREATE INDEX IF NOT EXISTS idx_participations_student ON participations(student_id);
CREATE INDEX IF NOT EXISTS idx_participations_contest ON participations(contest_id);
CREATE INDEX IF NOT EXISTS idx_honors_student ON honors(student_id);
CREATE INDEX IF NOT EXISTS idx_announcements_status ON announcements(status, published_at);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at);
`;

const SQLITE = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admins (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS students (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  student_code   TEXT NOT NULL UNIQUE,
  first_name     TEXT NOT NULL,
  last_name      TEXT NOT NULL,
  school         TEXT NOT NULL DEFAULT '',
  grade          TEXT NOT NULL DEFAULT '',
  phone          TEXT NOT NULL DEFAULT '',
  notes          TEXT NOT NULL DEFAULT '',
  public_bio     TEXT NOT NULL DEFAULT '',
  public_enabled INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS manual_stats (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  label      TEXT NOT NULL,
  count      INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  note       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contests (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  summary     TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  rules       TEXT NOT NULL DEFAULT '',
  schedule    TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL DEFAULT 'عمومی',
  difficulty  TEXT NOT NULL DEFAULT 'متوسط',
  status      TEXT NOT NULL DEFAULT 'draft'
              CHECK (status IN ('draft','active','ended','cancelled')),
  location    TEXT NOT NULL DEFAULT '',
  starts_at   TEXT,
  ends_at     TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS participations (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  contest_id INTEGER NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status     TEXT NOT NULL DEFAULT 'registered'
             CHECK (status IN ('registered','present','absent','disqualified')),
  score      INTEGER,
  rank       INTEGER,
  note       TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (contest_id, student_id)
);

CREATE TABLE IF NOT EXISTS honors (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  contest_id  INTEGER REFERENCES contests(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  medal       TEXT NOT NULL DEFAULT 'honorable'
              CHECK (medal IN ('gold','silver','bronze','honorable','custom')),
  rank        INTEGER,
  note        TEXT NOT NULL DEFAULT '',
  achieved_at TEXT,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS announcements (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL,
  slug         TEXT NOT NULL UNIQUE,
  body         TEXT NOT NULL,
  pinned       INTEGER NOT NULL DEFAULT 0,
  status       TEXT NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft','published')),
  published_at TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id    INTEGER,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id   INTEGER,
  summary     TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_students_public ON students(public_enabled);
CREATE INDEX IF NOT EXISTS idx_students_name ON students(last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_manual_stats_student ON manual_stats(student_id);
CREATE INDEX IF NOT EXISTS idx_contests_status ON contests(status);
CREATE INDEX IF NOT EXISTS idx_participations_student ON participations(student_id);
CREATE INDEX IF NOT EXISTS idx_participations_contest ON participations(contest_id);
CREATE INDEX IF NOT EXISTS idx_honors_student ON honors(student_id);
CREATE INDEX IF NOT EXISTS idx_announcements_status ON announcements(status, published_at);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at);
`;

// مقادیر پیش‌فرض جدول settings (فقط در صورت نبودن کلید درج می‌شوند)
const DEFAULT_SETTINGS = [
  ["site_name", "انجمن رباتیک انرژی اتمی بندرعباس"],
  ["site_tagline", "پرتال رسمی مسابقات و لیگ‌های دانش‌آموزی بندرعباس"],
  ["contact_address", "هرمزگان، بندرعباس، مجتمع آموزشی انرژی اتمی"],
  ["contact_hours", "شنبه تا چهارشنبه ۸ الی ۱۴:۳۰"],
  ["contact_phone", ""],
  ["contact_email", ""],
  ["about_text", "انجمن رباتیک انرژی اتمی بندرعباس با هدف پرورش نسلی خلاق، آشنا با مبانی مهندسی و فناوری‌های نوین، اقدام به برگزاری مسابقات، کارگاه‌ها و لیگ‌های دانش‌آموزی در حوزه رباتیک و هوش مصنوعی می‌کند."],
];

module.exports = { POSTGRES, SQLITE, DEFAULT_SETTINGS };
