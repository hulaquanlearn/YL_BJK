-- 知识标签字典。执行前请先备份数据库。
USE spare_parts;

CREATE TABLE IF NOT EXISTS knowledge_tags (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  workshop_code VARCHAR(30) NOT NULL DEFAULT 'raw_grain',
  name VARCHAR(60) NOT NULL,
  sort_order INT NOT NULL DEFAULT 100,
  status ENUM('active','disabled') NOT NULL DEFAULT 'active',
  created_by BIGINT UNSIGNED NULL,
  created_by_name VARCHAR(100) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_knowledge_tags_workshop_name (workshop_code, name),
  KEY idx_knowledge_tags_workshop_status (workshop_code, status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
