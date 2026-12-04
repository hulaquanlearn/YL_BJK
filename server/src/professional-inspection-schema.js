const tables=[`CREATE TABLE IF NOT EXISTS professional_inspection_issues (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 actor_id BIGINT UNSIGNED NOT NULL, actor_name VARCHAR(80) NOT NULL,
 request_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 payload_hash CHAR(64) CHARACTER SET ascii NOT NULL,
 workshop_code VARCHAR(30) NOT NULL, inspection_date DATE NOT NULL,
 specialty VARCHAR(80) NOT NULL, location VARCHAR(200) NOT NULL,
 equipment VARCHAR(150) NOT NULL DEFAULT '', description TEXT NOT NULL,
 floor TINYINT UNSIGNED NULL, station CHAR(3) CHARACTER SET ascii NULL, area VARCHAR(150) NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uk_professional_request(actor_id,request_id),
 KEY idx_professional_scope(workshop_code,inspection_date,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
`CREATE TABLE IF NOT EXISTS professional_inspection_photos (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 issue_id BIGINT UNSIGNED NOT NULL, image MEDIUMBLOB NOT NULL,
 mime VARCHAR(40) NOT NULL, byte_size INT UNSIGNED NOT NULL,
 KEY idx_professional_photo(issue_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
`CREATE TABLE IF NOT EXISTS qu_maintenance_inspection_sources (
 issue_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 record_id BIGINT UNSIGNED NOT NULL UNIQUE,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`];
const positionColumns={
 floor:'TINYINT UNSIGNED NULL',
 station:'CHAR(3) CHARACTER SET ascii NULL',
 area:'VARCHAR(150) NULL'
};
async function ensureProfessionalInspectionSchema(db){
 for(const sql of tables)await db.query(sql);
 const [columns]=await db.query(`SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='professional_inspection_issues'
    AND COLUMN_NAME IN ('floor','station','area')`);
 const present=new Set(columns.map(column=>column.name));
 const additions=Object.entries(positionColumns)
  .filter(([name])=>!present.has(name))
  .map(([name,type])=>'ADD COLUMN '+name+' '+type);
 if(additions.length)await db.query('ALTER TABLE professional_inspection_issues '+additions.join(', '));
}
module.exports={tables,ensureProfessionalInspectionSchema};
