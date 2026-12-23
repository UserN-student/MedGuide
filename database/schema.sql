CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, full_name TEXT NOT NULL,
 password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','user')),
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS categories (
 id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, description TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS documents (
 id INTEGER PRIMARY KEY, original_title TEXT, first_published TEXT, category_id INTEGER NOT NULL REFERENCES categories,
 title TEXT NOT NULL, description TEXT NOT NULL, keywords TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS document_versions (
 id INTEGER PRIMARY KEY, document_id INTEGER NOT NULL REFERENCES documents,
 version_name TEXT NOT NULL, publication_date TEXT NOT NULL, source TEXT NOT NULL,
 source_url TEXT, pdf_url TEXT, file_path TEXT UNIQUE, change_description TEXT NOT NULL,
 indexed_text TEXT, is_current INTEGER NOT NULL DEFAULT 0 CHECK(is_current IN (0,1)),
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(document_id, version_name),
 CHECK(file_path IS NOT NULL OR source_url IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS current_version ON document_versions(document_id) WHERE is_current=1;
CREATE TABLE IF NOT EXISTS clinical_situations (
 id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES categories,
 title TEXT NOT NULL, description TEXT NOT NULL, keywords TEXT NOT NULL, source_url TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS situation_documents (
 situation_id INTEGER REFERENCES clinical_situations NOT NULL, document_id INTEGER REFERENCES documents NOT NULL,
 section_reference TEXT, PRIMARY KEY(situation_id,document_id)
);
CREATE TABLE IF NOT EXISTS favorites (
 user_id INTEGER NOT NULL REFERENCES users, document_id INTEGER NOT NULL REFERENCES documents,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,document_id)
);
CREATE TABLE IF NOT EXISTS view_history (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users,
 document_id INTEGER NOT NULL REFERENCES documents, viewed_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id,document_id)
);
CREATE TABLE IF NOT EXISTS activity_log (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users, document_id INTEGER NOT NULL REFERENCES documents,
 action TEXT NOT NULL, description TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
