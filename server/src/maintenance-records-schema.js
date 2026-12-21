const tables=[`CREATE TABLE IF NOT EXISTS qu_maintenance_records (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 workshop_code VARCHAR(30) NOT NULL DEFAULT 'qu_making',
 source_order_id BIGINT UNSIGNED NULL,location_text VARCHAR(120) NOT NULL DEFAULT '',
 actor_id BIGINT UNSIGNED NOT NULL,actor_name VARCHAR(80) NOT NULL,
 request_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 payload_hash CHAR(64) CHARACTER SET ascii NOT NULL,repair_date DATE NOT NULL,
 repair_type VARCHAR(20) NOT NULL,result VARCHAR(20) NOT NULL,floor TINYINT UNSIGNED NOT NULL,
 vehicle_no TINYINT UNSIGNED DEFAULT NULL,station CHAR(3) NOT NULL DEFAULT '',
 equipment_name VARCHAR(150) NOT NULL DEFAULT '',fault TEXT NOT NULL,cause TEXT NOT NULL,action_text TEXT NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uk_maintenance_source_order(source_order_id),
 UNIQUE KEY uk_qu_maintenance_request(actor_id,request_id),KEY idx_qu_maintenance_date(repair_date,id),
 KEY idx_qu_maintenance_location(floor,station,repair_date),KEY idx_qu_maintenance_vehicle(vehicle_no,repair_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
`CREATE TABLE IF NOT EXISTS qu_maintenance_people (
 record_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,name VARCHAR(80) NOT NULL,
 PRIMARY KEY(record_id,user_id),KEY idx_qu_maintenance_person(user_id,record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
`CREATE TABLE IF NOT EXISTS qu_maintenance_photos (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,record_id BIGINT UNSIGNED NOT NULL,
 image MEDIUMBLOB NOT NULL,mime VARCHAR(40) NOT NULL,byte_size INT UNSIGNED NOT NULL,
 KEY idx_qu_maintenance_photo_record(record_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
`CREATE TABLE IF NOT EXISTS qu_maintenance_completions (
 record_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 actor_id BIGINT UNSIGNED NOT NULL,actor_name VARCHAR(80) NOT NULL,
 previous_result VARCHAR(20) NOT NULL,note TEXT NOT NULL,
 completed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
`CREATE TABLE IF NOT EXISTS qu_maintenance_references (
 record_id BIGINT UNSIGNED NOT NULL,
 kind VARCHAR(12) CHARACTER SET ascii NOT NULL,
 snapshot JSON NOT NULL,
 PRIMARY KEY(record_id,kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
`CREATE TABLE IF NOT EXISTS qu_maintenance_corrections (
 record_id BIGINT UNSIGNED NOT NULL,
 revision INT UNSIGNED NOT NULL,
 actor_id BIGINT UNSIGNED NOT NULL,
 actor_name VARCHAR(80) NOT NULL,
 note TEXT NOT NULL,
 changes JSON NOT NULL,
 corrected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(record_id,revision)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
`CREATE TABLE IF NOT EXISTS qu_maintenance_knowledge_reviews (
 fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 source_record_id BIGINT UNSIGNED NOT NULL,
 decision VARCHAR(12) CHARACTER SET ascii NOT NULL,
 entry_id BIGINT UNSIGNED DEFAULT NULL,
 entry_revision INT UNSIGNED DEFAULT NULL,
 reviewer_id BIGINT UNSIGNED NOT NULL,
 reviewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY idx_qu_maintenance_knowledge_entry(entry_id,source_record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`];
async function ensureOrderSource(db) {
 const [columns]=await db.query("SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='qu_maintenance_records'");
 const names=new Set(columns.map(c=>c.name));
 const additions=[];
 if(!names.has('source_order_id'))additions.push('ADD COLUMN source_order_id BIGINT UNSIGNED NULL, ADD UNIQUE KEY uk_maintenance_source_order(source_order_id)');
 if(!names.has('location_text'))additions.push("ADD COLUMN location_text VARCHAR(120) NOT NULL DEFAULT ''");
 if(additions.length)await db.query('ALTER TABLE qu_maintenance_records '+additions.join(', '));
}
async function ensureMaintenanceSchema(db){
 for(const sql of tables)await db.query(sql);
 await require('./repair-scope').ensureWorkshop(db,'qu_maintenance_records');
 await ensureOrderSource(db);
 await require('./maintenance-standards').ensureSchema(db);
}
module.exports={tables,ensureMaintenanceSchema,ensureOrderSource};
