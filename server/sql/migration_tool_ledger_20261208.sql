CREATE TABLE IF NOT EXISTS tool_ledger_imports (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  file_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  file_name VARCHAR(220) NOT NULL,
  actor_id INT NULL,
  row_count INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS tool_ledger_entries (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  section_name VARCHAR(80) NOT NULL,
  tool_name VARCHAR(180) NOT NULL,
  model VARCHAR(180) NOT NULL DEFAULT '',
  quantity INT UNSIGNED NULL,
  location VARCHAR(200) NOT NULL,
  notes VARCHAR(600) NOT NULL DEFAULT '',
  import_id INT UNSIGNED NULL,
  source_sheet VARCHAR(31) NULL,
  source_row INT UNSIGNED NULL,
  source_quantity VARCHAR(200) NULL,
  duplicate_candidate TINYINT(1) NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at DATETIME NULL DEFAULT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY tool_ledger_source (import_id, source_sheet, source_row),
  KEY tool_ledger_section (active, section_name, location),
  FOREIGN KEY (import_id) REFERENCES tool_ledger_imports(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

