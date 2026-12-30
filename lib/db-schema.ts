import Database from 'better-sqlite3';

/**
 * Schema changes, applied in order. Each entry runs once; the number applied
 * so far is kept in SQLite's user_version. Never edit an entry that has
 * shipped: add a new one.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE staff (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE staff_sessions (
    token_hash TEXT PRIMARY KEY,
    staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE viewers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    pin_hash TEXT NOT NULL,
    plain_pin TEXT,
    plain_pin_expires_at INTEGER,
    short_code TEXT UNIQUE,
    logo_url TEXT,
    parent_viewer_id TEXT REFERENCES viewers(id) ON DELETE CASCADE,
    settings TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX viewers_parent ON viewers(parent_viewer_id);

  CREATE TABLE viewer_sessions (
    token_hash TEXT PRIMARY KEY,
    viewer_id TEXT NOT NULL REFERENCES viewers(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX viewer_sessions_viewer ON viewer_sessions(viewer_id);

  -- Failed PIN and password attempts, keyed by what was tried and from where.
  CREATE TABLE login_attempts (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    locked_until INTEGER,
    last_attempt INTEGER NOT NULL
  );

  CREATE TABLE viewer_models (
    id TEXT PRIMARY KEY,
    viewer_id TEXT NOT NULL REFERENCES viewers(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    model_file_url TEXT NOT NULL,
    texture_template_url TEXT,
    order_index INTEGER NOT NULL DEFAULT 0,
    short_code TEXT UNIQUE,
    uv_map_url TEXT,
    marker_id_base INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX viewer_models_viewer ON viewer_models(viewer_id, order_index);

  CREATE TABLE model_textures (
    id TEXT PRIMARY KEY,
    model_id TEXT NOT NULL REFERENCES viewer_models(id) ON DELETE CASCADE,
    original_photo_url TEXT,
    corrected_texture_url TEXT NOT NULL,
    upload_source_viewer_id TEXT REFERENCES viewers(id) ON DELETE SET NULL,
    author_name TEXT,
    author_age INTEGER,
    queue_number INTEGER UNIQUE,
    uploaded_at TEXT NOT NULL,
    processed_at TEXT NOT NULL
  );
  CREATE INDEX model_textures_model ON model_textures(model_id, uploaded_at DESC, id DESC);
  CREATE INDEX model_textures_source ON model_textures(upload_source_viewer_id, model_id, uploaded_at DESC);

  -- Running numbers that must never repeat, even after deletions.
  CREATE TABLE counters (
    name TEXT PRIMARY KEY,
    value INTEGER NOT NULL
  );

  CREATE TABLE classroom_registrations (
    id INTEGER PRIMARY KEY,
    viewer_id TEXT NOT NULL REFERENCES viewers(id) ON DELETE CASCADE,
    parent_viewer_id TEXT REFERENCES viewers(id) ON DELETE SET NULL,
    school_name TEXT NOT NULL,
    teacher_name TEXT,
    child_count INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );
  CREATE INDEX classroom_registrations_parent ON classroom_registrations(parent_viewer_id);

  CREATE TABLE teacher_survey_responses (
    id INTEGER PRIMARY KEY,
    viewer_id TEXT NOT NULL REFERENCES viewers(id) ON DELETE CASCADE,
    pin TEXT,
    lang TEXT NOT NULL DEFAULT 'en',
    answers TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX teacher_survey_responses_viewer ON teacher_survey_responses(viewer_id);

  CREATE TABLE exhibition_configs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    config TEXT NOT NULL,
    access_token TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `,
  // Facts about the database itself, such as the base path in its file addresses.
  `CREATE TABLE app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
];

/** Open a database file with the settings the app relies on, and bring its schema up to date. */
export function openDatabase(file: string): Database.Database {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = FULL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  // IMMEDIATE takes the write lock first, so two processes starting together can't both migrate.
  db.transaction(() => {
    const applied = db.pragma('user_version', { simple: true }) as number;
    for (let i = applied; i < MIGRATIONS.length; i++) db.exec(MIGRATIONS[i]);
    if (applied < MIGRATIONS.length) db.pragma(`user_version = ${MIGRATIONS.length}`);
  }).immediate();
  return db;
}
