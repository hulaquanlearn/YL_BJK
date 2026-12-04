-- Additive repair confirmation audit. Existing maintenance records and photos are preserved.
CREATE TABLE IF NOT EXISTS qu_maintenance_completions (
 record_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 actor_id BIGINT UNSIGNED NOT NULL,
 actor_name VARCHAR(80) NOT NULL,
 previous_result VARCHAR(20) NOT NULL,
 note TEXT NOT NULL,
 completed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
