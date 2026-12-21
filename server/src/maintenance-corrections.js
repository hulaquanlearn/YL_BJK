'use strict';

const M = require('./maintenance-records');

const fields = { fault: ['故障现象', 2000], cause: ['故障原因', 2000], action: ['维修处理', 4000] };

function correctionInput(body) {
  if (!body || typeof body !== 'object' || !Number.isInteger(body.revision) ||
      body.revision < 0 || body.revision >= 4294967295) M.fail(400, '维修记录版本无效，请重新打开详情');
  const values = Object.fromEntries(Object.entries(fields)
    .map(([key, [label, max]]) => [key, M.text(body[key], label, max, true)]));
  return { revision: body.revision, values, note: M.text(body.note, '更正说明', 500, true) };
}

function parseJson(value) {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

async function details(db, recordId, revision) {
  const [[references], [corrections]] = await Promise.all([
    db.query('SELECT snapshot FROM qu_maintenance_references WHERE record_id=? ORDER BY kind DESC', [recordId]),
    db.query(`SELECT revision,actor_name AS actorName,note,changes,corrected_at AS correctedAt
      FROM qu_maintenance_corrections WHERE record_id=? AND revision<=? ORDER BY revision DESC`, [recordId, revision])
  ]);
  return {
    revision,
    references: references.map(row => parseJson(row.snapshot)),
    corrections: corrections.map(row => ({
      ...row, changes: parseJson(row.changes), correctedAt: M.timestamp(row.correctedAt)
    }))
  };
}

async function correct(db, user, id, data) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[actor]] = await connection.query(`SELECT id,username,display_name,role,staff_workshop_code,staff_position,enabled
      FROM app_users WHERE id=? FOR UPDATE`, [user.id]);
    if (!actor || !Number(actor.enabled) || !M.canWrite(M.userView(actor))) M.fail(403, '维修权限已变化，请重新登录核对');
    const [[row]] = await connection.query('SELECT actor_id,fault,cause,action_text,workshop_code FROM qu_maintenance_records WHERE id=? AND deleted_at IS NULL FOR UPDATE', [id]);
    if (!row) M.fail(404, '维修记录不存在');
    const [people] = await connection.query('SELECT user_id AS id FROM qu_maintenance_people WHERE record_id=?', [id]);
    if (!M.canEdit(M.userView(actor), { actorId: row.actor_id, workshopCode:row.workshop_code, people })) M.fail(403, '仅维修参与人或管理员可更正记录');
    const [[latest]] = await connection.query(`SELECT revision,actor_id,note,changes FROM qu_maintenance_corrections
      WHERE record_id=? ORDER BY revision DESC LIMIT 1 FOR UPDATE`, [id]);
    const revision = Number(latest?.revision) || 0;
    const before = { fault: row.fault, cause: row.cause, action: row.action_text };
    const unchanged = Object.keys(fields).every(key => before[key] === data.values[key]);
    if (data.revision !== revision) {
      const alreadySaved = data.revision + 1 === revision && unchanged &&
        String(latest.actor_id) === String(user.id) && latest.note === data.note;
      if (!alreadySaved) M.fail(409, '记录已有更新，请重新打开详情后核对更正内容');
    } else {
      if (unchanged) M.fail(400, '至少更正一项内容');
      const changes = Object.fromEntries(Object.keys(fields).filter(key => before[key] !== data.values[key])
        .map(key => [key, { before: before[key], after: data.values[key] }]));
      await connection.query(`INSERT INTO qu_maintenance_corrections
        (record_id,revision,actor_id,actor_name,note,changes,corrected_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP())`,
      [id, revision + 1, actor.id, String(actor.display_name || actor.username).slice(0, 80), data.note, JSON.stringify(changes)]);
      await connection.query('UPDATE qu_maintenance_records SET fault=?,cause=?,action_text=? WHERE id=?',
        [data.values.fault, data.values.cause, data.values.action, id]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { correctionInput, details, correct };
