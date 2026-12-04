-- Additive only; independent maintenance records. No legacy work-order/data changes.
CREATE TABLE IF NOT EXISTS qu_maintenance_records (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 actor_id BIGINT UNSIGNED NOT NULL,actor_name VARCHAR(80) NOT NULL,
 request_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 payload_hash CHAR(64) CHARACTER SET ascii NOT NULL,repair_date DATE NOT NULL,
 repair_type VARCHAR(20) NOT NULL,result VARCHAR(20) NOT NULL,floor TINYINT UNSIGNED NOT NULL,
 vehicle_no TINYINT UNSIGNED DEFAULT NULL,station CHAR(3) NOT NULL DEFAULT '',
 equipment_name VARCHAR(150) NOT NULL DEFAULT '',fault TEXT NOT NULL,cause TEXT NOT NULL,action_text TEXT NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uk_qu_maintenance_request(actor_id,request_id),KEY idx_qu_maintenance_date(repair_date,id),
 KEY idx_qu_maintenance_location(floor,station,repair_date),KEY idx_qu_maintenance_vehicle(vehicle_no,repair_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS qu_maintenance_people (
 record_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,name VARCHAR(80) NOT NULL,
 PRIMARY KEY(record_id,user_id),KEY idx_qu_maintenance_person(user_id,record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE IF NOT EXISTS qu_maintenance_photos (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,record_id BIGINT UNSIGNED NOT NULL,
 image MEDIUMBLOB NOT NULL,mime VARCHAR(40) NOT NULL,byte_size INT UNSIGNED NOT NULL,
 KEY idx_qu_maintenance_photo_record(record_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
