'use strict';

const maintenance = require('./maintenance-records');
const inspection = require('./professional-inspection');

async function assertInspectionSource(connection, actor, data) {
  inspection.scope(maintenance.userView(actor));
  const [[issue]] = await connection.query(
    'SELECT workshop_code,specialty FROM professional_inspection_issues WHERE id=? AND deleted_at IS NULL FOR UPDATE', [data.inspectionId]
  );
  if (!issue) maintenance.fail(404, '来源点检问题不存在');
  inspection.scope(maintenance.userView(actor), issue.workshop_code);
  if (issue.specialty !== data.type) maintenance.fail(400, '维修类别须与来源点检专业一致');
  const [[existing]] = await connection.query(
    'SELECT record_id FROM qu_maintenance_inspection_sources WHERE issue_id=? FOR UPDATE', [data.inspectionId]
  );
  if (existing) maintenance.fail(409, '该点检问题已有维修记录，可返回点检详情查看');
}

module.exports = { assertInspectionSource };
