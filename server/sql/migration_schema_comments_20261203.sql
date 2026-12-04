-- 适用于 2026-12-03 已核验的 MySQL 8 spare_parts 数据库结构。
-- 仅更新表和字段的 COMMENT，保留字段定义。执行前备份结构并核对当前库。
-- 独立手工迁移。由部署人员明确选择 spare_parts 后执行。

SET NAMES utf8mb4;
SET SESSION lock_wait_timeout = 3;

ALTER TABLE `app_sessions`
  COMMENT = '网页、原生App及微信小程序共用的登录会话',
  MODIFY COLUMN `token_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '登录令牌的 SHA-256 哈希',
  MODIFY COLUMN `expires_at` datetime DEFAULT NULL COMMENT '会话到期时间，原生App持久会话为空',
  MODIFY COLUMN `last_used_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '历史最后使用时间字段，当前会话写入时采用默认时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `app_users`
  COMMENT = '网页、原生App及微信小程序共用的用户账号',
  MODIFY COLUMN `username` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL COMMENT '登录用户名',
  MODIFY COLUMN `password_hash` varchar(255) NOT NULL COMMENT '加盐 scrypt 密码哈希，包含算法参数及盐值',
  MODIFY COLUMN `display_name` varchar(50) NOT NULL COMMENT '用户显示名称',
  MODIFY COLUMN `role` varchar(30) NOT NULL DEFAULT 'viewer' COMMENT '账号授权角色编码',
  MODIFY COLUMN `staff_workshop_code` varchar(30) DEFAULT NULL COMMENT '员工归属车间编码，逻辑关联 workshops.code',
  MODIFY COLUMN `token_version` int unsigned NOT NULL DEFAULT '0' COMMENT '账号令牌版本，撤销旧凭据时递增',
  MODIFY COLUMN `inquiry_unlimited` tinyint(1) NOT NULL DEFAULT '0' COMMENT '智能问询不限额授权，1=不限额，0=使用默认规则，管理员默认不限额',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `categories`
  COMMENT = '备件分类字典',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fermentation_knowledge_entries`
  MODIFY COLUMN `content_text` mediumtext COMMENT '供展示与检索的正文文本（含资料中提取的文字）',
  MODIFY COLUMN `reference_metadata` json DEFAULT NULL COMMENT '备件资料来源与校验信息（JSON，含厂家、型号、来源及文件摘要）',
  ALGORITHM=INSTANT;

ALTER TABLE `fire_admin_events`
  COMMENT = '消防台账管理操作审计',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '消防管理事件主键',
  MODIFY COLUMN `actor_id` bigint unsigned NOT NULL COMMENT '操作人账号ID（app_users.id）',
  MODIFY COLUMN `action` varchar(50) NOT NULL COMMENT '管理操作类型，如创建点位、确认导入或撤回草稿照片',
  MODIFY COLUMN `detail_json` json NOT NULL COMMENT '审计详情，包括操作对象、变更内容或导入结果（JSON）',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '管理操作记录时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_areas`
  COMMENT = '消防区域字典',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '消防区域主键',
  MODIFY COLUMN `name` varchar(120) NOT NULL COMMENT '消防区域名称（唯一）',
  MODIFY COLUMN `active` tinyint NOT NULL DEFAULT '1' COMMENT '启用标记（1=启用，0=停用）',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '区域创建时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_assets`
  COMMENT = '消防器材台账与退役标记',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '消防器材主键',
  MODIFY COLUMN `point_id` bigint unsigned NOT NULL COMMENT '所属点位ID（fire_points.id）',
  MODIFY COLUMN `type` varchar(30) NOT NULL COMMENT '器材类型（extinguisher=灭火器，hydrant=消火栓）',
  MODIFY COLUMN `code` varchar(100) NOT NULL DEFAULT '' COMMENT '器材台账编号',
  MODIFY COLUMN `name` varchar(180) NOT NULL COMMENT '器材名称',
  MODIFY COLUMN `spec` varchar(160) NOT NULL DEFAULT '' COMMENT '器材规格型号',
  MODIFY COLUMN `quantity` decimal(12,3) DEFAULT NULL COMMENT '台账数量（当前逐件实物为1，0表示未配置，空值表示待核实）',
  MODIFY COLUMN `manufactured_date` varchar(80) NOT NULL DEFAULT '' COMMENT '台账登记的生产日期原文',
  MODIFY COLUMN `manufacturer` varchar(180) NOT NULL DEFAULT '' COMMENT '器材生产厂家',
  MODIFY COLUMN `source_json` json DEFAULT NULL COMMENT '台账来源和拆件信息（JSON）',
  MODIFY COLUMN `status` varchar(30) NOT NULL DEFAULT 'active' COMMENT '器材状态（active=在用，unconfigured=未配置，repair=维修，retired=退役）',
  MODIFY COLUMN `notes` varchar(1000) NOT NULL DEFAULT '' COMMENT '器材台账备注',
  MODIFY COLUMN `active` tinyint NOT NULL DEFAULT '1' COMMENT '台账在册标记（1=在册，0=已从在用台账移除）',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '器材建档时间',
  MODIFY COLUMN `retired_at` datetime DEFAULT NULL COMMENT '器材从在用台账移除的时间（UTC）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_cycle_points`
  COMMENT = '各消防点检周期的点位与器材范围快照',
  MODIFY COLUMN `cycle_id` bigint unsigned NOT NULL COMMENT '消防点检周期ID（fire_cycles.id）',
  MODIFY COLUMN `point_id` bigint unsigned NOT NULL COMMENT '纳入该周期的点位ID（fire_points.id）',
  MODIFY COLUMN `area_id` bigint unsigned NOT NULL COMMENT '该周期快照中的消防区域ID（fire_areas.id）',
  MODIFY COLUMN `snapshot_json` json NOT NULL COMMENT '周期中的点位位置及纳入点检的器材快照（JSON）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_cycles`
  COMMENT = '消防点检周期与自然月统计范围',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '消防点检周期主键',
  MODIFY COLUMN `name` varchar(180) NOT NULL COMMENT '周期名称，系统自动生成的自然月范围使用 @monthly:YYYY-MM 标识',
  MODIFY COLUMN `deadline` datetime DEFAULT NULL COMMENT '历史或手工周期设定的点检截止时间（可空）',
  MODIFY COLUMN `inspection_month` char(7) DEFAULT NULL COMMENT '点检归属自然月（YYYY-MM，按北京时间）',
  MODIFY COLUMN `status` varchar(20) NOT NULL DEFAULT 'open' COMMENT '周期状态（open=开放，closed=已关闭）',
  MODIFY COLUMN `created_by` bigint unsigned NOT NULL COMMENT '建立周期时的操作人账号ID（app_users.id）',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '点检周期创建时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_imports`
  COMMENT = '消防台账导入原件、核对预览和提交结果',
  MODIFY COLUMN `id` char(36) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '导入预览UUID',
  MODIFY COLUMN `owner_id` bigint unsigned NOT NULL COMMENT '上传人账号ID（app_users.id）',
  MODIFY COLUMN `filename` varchar(180) NOT NULL COMMENT '上传的消防台账原文件名',
  MODIFY COLUMN `file_hash` char(64) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '原始台账文件的SHA-256摘要',
  MODIFY COLUMN `source` mediumblob NOT NULL COMMENT '上传的原始消防台账工作簿二进制',
  MODIFY COLUMN `preview_json` json NOT NULL COMMENT '工作簿解析后的待核对行、统计和警告（JSON）',
  MODIFY COLUMN `result_json` json DEFAULT NULL COMMENT '导入提交结果及剩余行统计（JSON）',
  MODIFY COLUMN `status` varchar(20) NOT NULL DEFAULT 'pending' COMMENT '导入状态（pending=仍有行待确认，committed=已完成）',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '导入预览创建时间（UTC）',
  MODIFY COLUMN `expires_at` datetime NOT NULL COMMENT '预览确认期限（UTC）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_issue_events`
  COMMENT = '消防异常的登记、整改、复核和重开流水',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '消防异常处理事件主键',
  MODIFY COLUMN `issue_id` bigint unsigned NOT NULL COMMENT '所属异常ID（fire_issues.id）',
  MODIFY COLUMN `actor_id` bigint unsigned NOT NULL COMMENT '事件操作人账号ID（app_users.id）',
  MODIFY COLUMN `actor_name` varchar(80) NOT NULL COMMENT '事件操作人显示名称快照',
  MODIFY COLUMN `action` varchar(20) NOT NULL COMMENT '处理动作（opened=登记，resolve=提交整改，close=复核关闭，reopen=重开）',
  MODIFY COLUMN `remark` varchar(2000) NOT NULL COMMENT '登记、整改或复核说明',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '处理动作记录时间（UTC）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_issues`
  COMMENT = '消防点检异常与当前整改状态',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '消防异常主键',
  MODIFY COLUMN `record_id` bigint unsigned NOT NULL COMMENT '产生该异常的点检记录ID（fire_records.id）',
  MODIFY COLUMN `point_id` bigint unsigned NOT NULL COMMENT '异常发生点位ID（fire_points.id）',
  MODIFY COLUMN `area_id` bigint unsigned NOT NULL COMMENT '发生异常时的消防区域ID（fire_areas.id）',
  MODIFY COLUMN `cycle_id` bigint unsigned NOT NULL COMMENT '所属点检周期ID（fire_cycles.id）',
  MODIFY COLUMN `status` varchar(20) NOT NULL DEFAULT 'open' COMMENT '整改状态（open=待整改，resolved=待复核，closed=已关闭）',
  MODIFY COLUMN `remark` varchar(2000) NOT NULL COMMENT '点检登记的异常说明',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '异常登记时间（UTC）',
  MODIFY COLUMN `resolved_at` datetime DEFAULT NULL COMMENT '本轮提交整改的时间（UTC）',
  MODIFY COLUMN `closed_at` datetime DEFAULT NULL COMMENT '本轮复核关闭的时间（UTC）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_photos`
  COMMENT = '消防点检现场照片、整改照片及上传草稿',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '消防照片主键',
  MODIFY COLUMN `point_id` bigint unsigned NOT NULL COMMENT '照片所属消防点位ID（fire_points.id）',
  MODIFY COLUMN `owner_id` bigint unsigned NOT NULL COMMENT '照片上传人账号ID（app_users.id）',
  MODIFY COLUMN `asset_id` bigint unsigned DEFAULT NULL COMMENT '照片对应的消防器材ID（fire_assets.id，可空）',
  MODIFY COLUMN `record_id` bigint unsigned DEFAULT NULL COMMENT '提交后关联的原始点检记录ID（fire_records.id，可空）',
  MODIFY COLUMN `issue_id` bigint unsigned DEFAULT NULL COMMENT '用于整改时关联的消防异常ID（fire_issues.id，可空）',
  MODIFY COLUMN `issue_event_id` bigint unsigned DEFAULT NULL COMMENT '使用该照片的整改处理事件ID（fire_issue_events.id，可空）',
  MODIFY COLUMN `image` mediumblob NOT NULL COMMENT '保存的照片二进制',
  MODIFY COLUMN `mime` varchar(50) NOT NULL COMMENT '保存照片的MIME类型',
  MODIFY COLUMN `filename` varchar(180) NOT NULL COMMENT '照片文件名',
  MODIFY COLUMN `byte_size` int unsigned NOT NULL COMMENT '保存的照片大小（字节）',
  MODIFY COLUMN `discarded_at` datetime DEFAULT NULL COMMENT '未提交草稿的撤回时间（UTC）',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '照片上传时间（UTC）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_points`
  COMMENT = '消防点位台账与所在位置',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '消防点位主键',
  MODIFY COLUMN `area_id` bigint unsigned NOT NULL COMMENT '当前所属消防区域ID（fire_areas.id）',
  MODIFY COLUMN `section_name` varchar(100) NOT NULL DEFAULT '' COMMENT '点位所属工段名称',
  MODIFY COLUMN `code` varchar(100) NOT NULL COMMENT '消防点位编号（唯一）',
  MODIFY COLUMN `name` varchar(180) NOT NULL COMMENT '消防点位名称',
  MODIFY COLUMN `building` varchar(120) NOT NULL DEFAULT '' COMMENT '所在建筑',
  MODIFY COLUMN `floor` varchar(50) NOT NULL DEFAULT '' COMMENT '所在楼层文本',
  MODIFY COLUMN `room` varchar(120) NOT NULL DEFAULT '' COMMENT '所在房间或分区',
  MODIFY COLUMN `location` varchar(500) NOT NULL DEFAULT '' COMMENT '具体安装位置文字说明',
  MODIFY COLUMN `spatial_json` json DEFAULT NULL COMMENT '点位空间位置扩展信息（JSON）',
  MODIFY COLUMN `revision` int NOT NULL DEFAULT '1' COMMENT '点位台账版本号，用于并发修改校验',
  MODIFY COLUMN `active` tinyint NOT NULL DEFAULT '1' COMMENT '启用标记（1=启用，0=停用）',
  MODIFY COLUMN `source_key` char(64) CHARACTER SET ascii COLLATE ascii_general_ci DEFAULT NULL COMMENT '单条Excel导入来源去重键，由文件摘要、工作表和行号生成',
  MODIFY COLUMN `created_by` bigint unsigned NOT NULL COMMENT '建档人账号ID（app_users.id）',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '点位建档时间',
  MODIFY COLUMN `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '点位最近更新时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_record_assets`
  COMMENT = '按周期与器材记录点检完成情况',
  MODIFY COLUMN `cycle_id` bigint unsigned NOT NULL COMMENT '本次所属点检周期ID（fire_cycles.id）',
  MODIFY COLUMN `point_id` bigint unsigned NOT NULL COMMENT '检查时的点位ID（fire_points.id）',
  MODIFY COLUMN `asset_id` bigint unsigned NOT NULL COMMENT '受检消防器材ID（fire_assets.id）',
  MODIFY COLUMN `record_id` bigint unsigned NOT NULL COMMENT '该器材的原始点检记录ID（fire_records.id）',
  MODIFY COLUMN `result` varchar(20) NOT NULL COMMENT '单件点检结果（normal=正常，abnormal=异常，missing=缺失）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fire_records`
  COMMENT = '消防点检记录、原始证据快照及归档状态',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '消防点检记录主键',
  MODIFY COLUMN `cycle_id` bigint unsigned NOT NULL COMMENT '归属点检周期ID（fire_cycles.id）',
  MODIFY COLUMN `point_id` bigint unsigned NOT NULL COMMENT '受检点位ID（fire_points.id）',
  MODIFY COLUMN `area_id` bigint unsigned NOT NULL COMMENT '点检提交时归属的消防区域ID（fire_areas.id）',
  MODIFY COLUMN `actor_id` bigint unsigned NOT NULL COMMENT '点检提交人账号ID（app_users.id）',
  MODIFY COLUMN `actor_name` varchar(80) NOT NULL COMMENT '点检提交人显示名称快照',
  MODIFY COLUMN `actual_checked_at` datetime NOT NULL COMMENT '现场点检时间（UTC）',
  MODIFY COLUMN `submitted_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '记录提交时间（UTC）',
  MODIFY COLUMN `backfill_reason` varchar(1000) NOT NULL DEFAULT '' COMMENT '历史补录原因',
  MODIFY COLUMN `result` varchar(20) NOT NULL COMMENT '整次点检结论（normal=正常，abnormal=异常）',
  MODIFY COLUMN `remark` varchar(2000) NOT NULL DEFAULT '' COMMENT '点检整体备注或异常说明',
  MODIFY COLUMN `items_json` json NOT NULL COMMENT '受检器材、逐项结果和提交时器材快照（JSON）',
  MODIFY COLUMN `point_snapshot` json NOT NULL COMMENT '提交时点位及检查范围快照，识别提交另含照片识别依据（JSON）',
  MODIFY COLUMN `request_id` varchar(80) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '提交请求幂等标识，同一账号下唯一',
  MODIFY COLUMN `archived_at` datetime DEFAULT NULL COMMENT '转入历史归档的时间（UTC，空值表示未归档）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `inventory`
  COMMENT = '各车间备件库存及库位台账',
  MODIFY COLUMN `warehouse` varchar(50) DEFAULT 'default' COMMENT '货区编码，按车间关联 warehouses.code',
  MODIFY COLUMN `location` varchar(100) DEFAULT NULL COMMENT '库位编码或位置文本',
  MODIFY COLUMN `import_batch_id` bigint unsigned DEFAULT NULL COMMENT '最近一次登记此库存行的台账导入批次ID',
  MODIFY COLUMN `direction` varchar(10) DEFAULT NULL COMMENT '货架方位码',
  MODIFY COLUMN `slot` int DEFAULT NULL COMMENT '货架层内的货位序号',
  MODIFY COLUMN `safety_stock_override` decimal(20,4) DEFAULT NULL COMMENT '该库存行的订购点覆盖值，空时使用默认阈值',
  MODIFY COLUMN `max_stock_override` decimal(20,4) DEFAULT NULL COMMENT '该库存行的最高储备覆盖值，空时使用默认阈值',
  MODIFY COLUMN `price_override` decimal(20,4) DEFAULT NULL COMMENT '该库存行的不含税单价覆盖值，空时使用备件单价',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `inventory_order_items`
  MODIFY COLUMN `is_abnormal` tinyint(1) NOT NULL DEFAULT '0' COMMENT '提交盘点时登记的数量差异标记，1=有差异，0=无差异',
  ALGORITHM=INSTANT;

ALTER TABLE `inventory_orders`
  COMMENT = '车间库存盘点单及历史审批信息',
  MODIFY COLUMN `inventoryAllList` json NOT NULL COMMENT '盘点明细快照列表（JSON），含实盘、账面量及相关字段',
  MODIFY COLUMN `approveStatus` varchar(32) NOT NULL DEFAULT '已完成' COMMENT '盘点单保存状态，兼容旧版审批状态',
  MODIFY COLUMN `approveRemark` text COMMENT '历史盘点审批备注',
  MODIFY COLUMN `approveTime` datetime DEFAULT NULL COMMENT '历史盘点审批时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `knowledge_entry_revisions`
  MODIFY COLUMN `file_size` bigint unsigned DEFAULT NULL COMMENT '该修订版本的附件大小（字节）',
  MODIFY COLUMN `reference_metadata` json DEFAULT NULL COMMENT '该修订版本保存的备件资料来源与校验信息（JSON）',
  ALGORITHM=INSTANT;

ALTER TABLE `part_model_reviews`
  COMMENT = '备件3D模型人工核对记录及版本快照',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '模型核对记录主键',
  MODIFY COLUMN `model_id` bigint unsigned NOT NULL COMMENT '备件3D模型ID，逻辑关联 part_models.id',
  MODIFY COLUMN `status` varchar(20) NOT NULL COMMENT '核对结论，approved=通过，needs_fix=需修正，pending=待核对',
  MODIFY COLUMN `note` varchar(2000) NOT NULL COMMENT '核对依据、发现及结论说明',
  MODIFY COLUMN `actor_id` bigint unsigned NOT NULL COMMENT '提交核对的用户ID',
  MODIFY COLUMN `actor_name` varchar(100) NOT NULL COMMENT '提交人名称快照',
  MODIFY COLUMN `reviewed_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '核对提交时间',
  MODIFY COLUMN `version_hash` char(64) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '模型及对照资料版本快照的 SHA-256 哈希，用于判断结论是否过期',
  MODIFY COLUMN `model_file_hash` char(64) CHARACTER SET ascii COLLATE ascii_general_ci DEFAULT NULL COMMENT '核对时模型文件的 SHA-256 哈希',
  MODIFY COLUMN `version_snapshot` json NOT NULL COMMENT '核对时的模型、资源及关联备件版本快照（JSON）',
  MODIFY COLUMN `reference_type` varchar(40) NOT NULL COMMENT '核对依据类型，physical_photo=实物照片，manufacturer_reference=厂家资料，onsite=现场核对',
  MODIFY COLUMN `reference_part_id` bigint unsigned DEFAULT NULL COMMENT '本次核对选用的关联备件ID，可为空',
  MODIFY COLUMN `reference_snapshot` json NOT NULL COMMENT '核对所用备件、参考图及说明的快照（JSON）',
  MODIFY COLUMN `checks_json` json NOT NULL COMMENT '型号身份、整体外形及接口位置三项核对结果（JSON）',
  MODIFY COLUMN `request_id` varchar(80) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '提交请求标识，与提交人ID共同防止重复提交',
  MODIFY COLUMN `request_hash` char(64) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '提交内容及模型ID的 SHA-256 哈希，用于识别同标识下的不同请求',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `parts`
  MODIFY COLUMN `code` varchar(50) NOT NULL COMMENT '物料编码，在所属车间内唯一',
  MODIFY COLUMN `category_id` bigint DEFAULT NULL COMMENT '备件分类ID，逻辑关联 categories.id',
  MODIFY COLUMN `category_model_id` bigint unsigned DEFAULT NULL COMMENT '旧版分类模型标识，保留历史数值',
  MODIFY COLUMN `bound_model_id` bigint unsigned DEFAULT NULL COMMENT '当前绑定的备件3D模型ID，逻辑关联 part_models.id',
  MODIFY COLUMN `workshop_code` varchar(30) NOT NULL DEFAULT 'raw_grain' COMMENT '所属车间编码，与物料编码组成唯一键',
  ALGORITHM=INSTANT;

ALTER TABLE `professional_inspection_issues`
  COMMENT = '制曲车间AGV与电气专业点检问题记录',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '专业点检问题主键',
  MODIFY COLUMN `actor_id` bigint unsigned NOT NULL COMMENT '上报人账号ID（app_users.id）',
  MODIFY COLUMN `actor_name` varchar(80) NOT NULL COMMENT '上报人显示名称快照',
  MODIFY COLUMN `request_id` varchar(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '上报请求幂等标识，同一账号下唯一',
  MODIFY COLUMN `payload_hash` char(64) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '规范化上报内容及原始照片的SHA-256摘要，用于校验重复提交',
  MODIFY COLUMN `workshop_code` varchar(30) NOT NULL COMMENT '上报所属车间编码（workshops.code）',
  MODIFY COLUMN `inspection_date` date NOT NULL COMMENT '按北京时间登记的点检日期',
  MODIFY COLUMN `specialty` varchar(80) NOT NULL COMMENT '点检专业（agv=AGV点检，electrical=电气点检）',
  MODIFY COLUMN `location` varchar(200) NOT NULL COMMENT '点检位置展示文字，也兼容早期自由填写的位置',
  MODIFY COLUMN `equipment` varchar(150) NOT NULL DEFAULT '' COMMENT 'AGV车号展示文字或早期表单填写的设备及部位',
  MODIFY COLUMN `description` text NOT NULL COMMENT '现场问题描述',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '点检问题上报时间（UTC）',
  MODIFY COLUMN `floor` tinyint unsigned DEFAULT NULL COMMENT '具体楼层（1至5，早期记录可空）',
  MODIFY COLUMN `station` char(3) CHARACTER SET ascii COLLATE ascii_general_ci DEFAULT NULL COMMENT '电气点检工作站编码（AGV或早期记录可空）',
  MODIFY COLUMN `area` varchar(150) DEFAULT NULL COMMENT '楼层或工作站下的具体区域',
  MODIFY COLUMN `deleted_at` datetime DEFAULT NULL COMMENT '管理员软删除时间（UTC，空值表示未删除）',
  MODIFY COLUMN `deleted_by` bigint unsigned DEFAULT NULL COMMENT '删除操作人账号ID（app_users.id）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `professional_inspection_photos`
  COMMENT = '制曲专业点检问题的现场证据照片',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '专业点检照片主键',
  MODIFY COLUMN `issue_id` bigint unsigned NOT NULL COMMENT '所属专业点检问题ID（professional_inspection_issues.id）',
  MODIFY COLUMN `image` mediumblob NOT NULL COMMENT '现场照片压缩后的JPEG二进制',
  MODIFY COLUMN `mime` varchar(40) NOT NULL COMMENT '保存照片的MIME类型',
  MODIFY COLUMN `byte_size` int unsigned NOT NULL COMMENT '压缩后照片大小（字节）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `qu_maintenance_completions`
  COMMENT = '制曲维修记录的最终修复确认',
  MODIFY COLUMN `record_id` bigint unsigned NOT NULL COMMENT '对应的维修记录 ID（每条维修记录最多一条）',
  MODIFY COLUMN `actor_id` bigint unsigned NOT NULL COMMENT '确认修复的用户 ID',
  MODIFY COLUMN `actor_name` varchar(80) NOT NULL COMMENT '确认修复时的用户显示名快照',
  MODIFY COLUMN `previous_result` varchar(20) NOT NULL COMMENT '确认修复前的维修结果',
  MODIFY COLUMN `note` text NOT NULL COMMENT '最终修复说明',
  MODIFY COLUMN `completed_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '确认修复时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `qu_maintenance_corrections`
  COMMENT = '制曲维修记录的内容更正历史',
  MODIFY COLUMN `record_id` bigint unsigned NOT NULL COMMENT '对应的维修记录 ID',
  MODIFY COLUMN `revision` int unsigned NOT NULL COMMENT '该维修记录的更正序号，从 1 开始',
  MODIFY COLUMN `actor_id` bigint unsigned NOT NULL COMMENT '提交更正的用户 ID',
  MODIFY COLUMN `actor_name` varchar(80) NOT NULL COMMENT '提交更正时的用户显示名快照',
  MODIFY COLUMN `note` text NOT NULL COMMENT '更正说明',
  MODIFY COLUMN `changes` json NOT NULL COMMENT '更正字段及其更正前后内容（JSON）',
  MODIFY COLUMN `corrected_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '提交更正时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `qu_maintenance_inspection_sources`
  COMMENT = '专业点检问题与转建的制曲维修记录之间的关联',
  MODIFY COLUMN `issue_id` bigint unsigned NOT NULL COMMENT '来源点检问题 ID（professional_inspection_issues.id）',
  MODIFY COLUMN `record_id` bigint unsigned NOT NULL COMMENT '由该点检问题转建的维修记录 ID',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '点检问题与维修记录的关联建立时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `qu_maintenance_knowledge_reviews`
  COMMENT = '从制曲维修记录提取的知识候选及审核结果',
  MODIFY COLUMN `fingerprint` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '按维修类别、设备范围和故障三项内容计算的 SHA-256 去重指纹',
  MODIFY COLUMN `source_record_id` bigint unsigned NOT NULL COMMENT '提交审核使用的来源维修记录 ID',
  MODIFY COLUMN `decision` varchar(12) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '审核决定（publish 新建、merge 合并、link 关联、dismiss 忽略）',
  MODIFY COLUMN `entry_id` bigint unsigned DEFAULT NULL COMMENT '审核后对应的知识条目 ID（忽略时为空）',
  MODIFY COLUMN `entry_revision` int unsigned DEFAULT NULL COMMENT '审核后对应的知识条目修订号（忽略时为空）',
  MODIFY COLUMN `reviewer_id` bigint unsigned NOT NULL COMMENT '审核人用户 ID',
  MODIFY COLUMN `reviewed_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '审核时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `qu_maintenance_people`
  COMMENT = '制曲维修记录和参与维修人员的关联',
  MODIFY COLUMN `record_id` bigint unsigned NOT NULL COMMENT '对应的维修记录 ID',
  MODIFY COLUMN `user_id` bigint unsigned NOT NULL COMMENT '参与维修的用户 ID（含填报人）',
  MODIFY COLUMN `name` varchar(80) NOT NULL COMMENT '保存记录时的维修人员显示名快照',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `qu_maintenance_photos`
  COMMENT = '制曲维修记录的现场照片',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '维修照片主键',
  MODIFY COLUMN `record_id` bigint unsigned NOT NULL COMMENT '照片所属的维修记录 ID',
  MODIFY COLUMN `image` mediumblob NOT NULL COMMENT '维修现场照片二进制数据',
  MODIFY COLUMN `mime` varchar(40) NOT NULL COMMENT '照片的 MIME 类型',
  MODIFY COLUMN `byte_size` int unsigned NOT NULL COMMENT '照片文件大小（字节）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `qu_maintenance_records`
  COMMENT = '制曲维修记录（AGV、电气）',
  MODIFY COLUMN `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '维修记录主键',
  MODIFY COLUMN `actor_id` bigint unsigned NOT NULL COMMENT '记录填报人用户 ID',
  MODIFY COLUMN `actor_name` varchar(80) NOT NULL COMMENT '填报时的用户显示名快照',
  MODIFY COLUMN `request_id` varchar(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '客户端提交标识，结合填报人防止重复保存',
  MODIFY COLUMN `payload_hash` char(64) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '提交内容的 SHA-256 摘要，用于核对重复请求',
  MODIFY COLUMN `repair_date` date NOT NULL COMMENT '实际维修日期',
  MODIFY COLUMN `repair_type` varchar(20) NOT NULL COMMENT '维修类型（agv 为 AGV 维修，electrical 为电气维修）',
  MODIFY COLUMN `result` varchar(20) NOT NULL COMMENT '维修结果（restored 已修复、temporary 临时恢复、pending 待处理）',
  MODIFY COLUMN `floor` tinyint unsigned NOT NULL COMMENT '维修地点楼层',
  MODIFY COLUMN `vehicle_no` tinyint unsigned DEFAULT NULL COMMENT 'AGV 车号，适用于 AGV 维修',
  MODIFY COLUMN `station` char(3) NOT NULL DEFAULT '' COMMENT '电气维修的工作站或布勒设备代码',
  MODIFY COLUMN `equipment_name` varchar(150) NOT NULL DEFAULT '' COMMENT '填报的设备名称',
  MODIFY COLUMN `fault` text NOT NULL COMMENT '故障现象',
  MODIFY COLUMN `cause` text NOT NULL COMMENT '故障原因',
  MODIFY COLUMN `action_text` text NOT NULL COMMENT '维修措施和处理经过',
  MODIFY COLUMN `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '记录保存时间',
  MODIFY COLUMN `deleted_at` datetime DEFAULT NULL COMMENT '逻辑删除时间，在用记录为空',
  MODIFY COLUMN `deleted_by` bigint unsigned DEFAULT NULL COMMENT '执行逻辑删除的用户 ID',
  MODIFY COLUMN `deleted_inspection_id` bigint unsigned DEFAULT NULL COMMENT '逻辑删除时归档的原来源点检问题 ID',
  MODIFY COLUMN `deleted_inspection_link_at` datetime DEFAULT NULL COMMENT '逻辑删除时归档的原点检关联建立时间',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `qu_maintenance_references`
  COMMENT = '制曲维修记录采用的工程知识和历史维修参考快照',
  MODIFY COLUMN `record_id` bigint unsigned NOT NULL COMMENT '使用参考资料的维修记录 ID',
  MODIFY COLUMN `kind` varchar(12) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '参考类别（knowledge 工程知识、history 历史维修）',
  MODIFY COLUMN `snapshot` json NOT NULL COMMENT '提交时采用的参考内容、来源标识及版本快照（JSON）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `stock_movements`
  COMMENT = '库存流水，记录入库、出库、调整及盘点变动',
  MODIFY COLUMN `movement_type` varchar(20) NOT NULL COMMENT '库存变动类型，如 in、out、inventory_adjustment、initial，兼容历史类型',
  MODIFY COLUMN `quantity` decimal(20,4) NOT NULL COMMENT '本次记录的变动量，增减方向以变动前后数量为准',
  MODIFY COLUMN `related_order_no` varchar(100) DEFAULT NULL COMMENT '来源业务单号，包括入出库及盘点单号',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `warehouse_rooms`
  COMMENT = '各车间三维库房的房间尺寸和入口配置',
  MODIFY COLUMN `room_name` varchar(100) NOT NULL COMMENT '库房显示名称',
  MODIFY COLUMN `width` double NOT NULL DEFAULT '19' COMMENT '库房宽度（米）',
  MODIFY COLUMN `depth` double NOT NULL DEFAULT '34' COMMENT '库房进深（米）',
  MODIFY COLUMN `height` double NOT NULL DEFAULT '4.2' COMMENT '库房高度（米）',
  MODIFY COLUMN `east_axis` varchar(10) NOT NULL DEFAULT '+z' COMMENT '与现实东方对应的场景坐标轴方向',
  MODIFY COLUMN `entrance_wall` varchar(10) NOT NULL DEFAULT 'west' COMMENT '入口所在墙面方向',
  MODIFY COLUMN `entrance_offset` double NOT NULL DEFAULT '0' COMMENT '入口中心相对所在墙面中点的偏移（米）',
  MODIFY COLUMN `entrance_width` double NOT NULL DEFAULT '2.4' COMMENT '入口宽度（米）',
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `warehouse_shelves`
  MODIFY COLUMN `rotation_y` decimal(8,3) NOT NULL DEFAULT '0.000' COMMENT '三维货架绕Y轴的旋转角（弧度）',
  ALGORITHM=INSTANT;

