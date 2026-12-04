START TRANSACTION;

INSERT INTO knowledge_process_stages (workshop_code, name, sort_order, status)
VALUES ('qu_making','AGV',10,'active'), ('qu_making','工作站',20,'active')
ON DUPLICATE KEY UPDATE status='active';

UPDATE fermentation_knowledge_entries
SET category=CASE
  WHEN category IN ('AGV','AGV维修') THEN 'AGV'
  WHEN category IN ('工作站','电气维修') THEN '工作站'
  WHEN REGEXP_LIKE(CONCAT_WS(' ',category,title,equipment_name),'AGV|潜伏车|背负车|翻曲车|平衡重','i') THEN 'AGV'
  ELSE '工作站'
END, updated_at=updated_at
WHERE status='active' AND entry_type='fault' AND (category IS NULL OR category NOT IN ('备件资料','AGV','工作站'));

UPDATE fermentation_knowledge_entries
SET process_stage=category, updated_at=updated_at
WHERE workshop_code='qu_making' AND status='active' AND entry_type='fault'
  AND category IN ('AGV','工作站') AND NOT (process_stage <=> category);

UPDATE fermentation_knowledge_entries
SET process_stage='AGV', updated_at=updated_at
WHERE workshop_code='qu_making' AND status='active' AND process_stage='AGV运维';

UPDATE knowledge_process_stages
SET status='disabled'
WHERE workshop_code='qu_making' AND name='AGV运维' AND status='active';

COMMIT;
