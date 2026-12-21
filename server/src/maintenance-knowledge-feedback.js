'use strict';

const { ApiError } = require('./utils');
const { canEditFault, canMaintainFaults } = require('./knowledge-fault-access');
const { appendRepairCase, compareDraft, draftFrom, knownCases, sameDevice } = require('./maintenance-knowledge-match');
const { cleanText } = require('./knowledge-utils');

const workshop = 'qu_making';
const faultScope = "workshop_code='qu_making' AND entry_type='fault' AND status='active' AND (category IS NULL OR category<>'备件资料')";
const recordSelect = `SELECT r.id,r.repair_type AS type,r.vehicle_no AS vehicleNo,r.floor,r.station,r.equipment_name AS equipmentName,
  CAST(r.repair_date AS CHAR) AS repairDate,r.fault,r.cause,
  CASE WHEN c.note IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM qu_maintenance_corrections a WHERE a.record_id=r.id AND a.corrected_at>=c.completed_at
      AND JSON_CONTAINS_PATH(a.changes,'one','$.action')
  ) THEN c.note ELSE r.action_text END AS action,
  CAST(JSON_UNQUOTE(JSON_EXTRACT(ref.snapshot,'$.id')) AS CHAR) AS referenceId
  FROM qu_maintenance_records r
  LEFT JOIN qu_maintenance_completions c ON c.record_id=r.id
  LEFT JOIN qu_maintenance_references ref ON ref.record_id=r.id AND ref.kind='knowledge'
  WHERE r.result='restored' AND r.deleted_at IS NULL AND r.workshop_code='qu_making' AND r.repair_type IN ('agv','electrical') AND r.floor>0 AND r.cause<>'' AND (r.repair_type<>'agv' OR r.vehicle_no IS NOT NULL)`;
const knowledgeSelect = `SELECT id,title,workshop_code AS workshopCode,entry_type AS entryType,category,
  equipment_name AS equipmentName,revision_no AS revision,fault_symptom AS fault,fault_cause AS cause,solution AS action
  FROM fermentation_knowledge_entries WHERE ${faultScope}`;

function assertReviewer(user) {
  if (!canMaintainFaults(user, workshop)) throw new ApiError(403, '仅制曲维修人员和管理员可审核维修知识');
}

function classify(draft, knowledge) {
  const candidates = compareDraft(draft, knowledge);
  const exact = candidates.filter(entry => entry.exact);
  const matched = exact.length === 1 ? exact[0] : null;
  return { candidates, matched };
}

function groupsOf(rows, knowledge, reviews) {
  const all = new Map();
  const saved = new Map(reviews.map(row => [row.fingerprint, row]));
  for (const row of rows) {
    const draft = draftFrom(row);
    if (!draft) continue;
    const group = all.get(draft.fingerprint);
    const source = { id: draft.id, repairDate: draft.repairDate, vehicleNo: draft.vehicleNo, station: draft.station, floor: draft.floor };
    if (group) {
      group.sourceCount++;
      if (group.sources.length < 20) group.sources.push(source);
      continue;
    }
    const { candidates, matched } = classify(draft, knowledge);
    const review = saved.get(draft.fingerprint);
    const target = review?.entryId
      ? knowledge.find(entry => String(entry.id) === String(review.entryId)) : matched;
    all.set(draft.fingerprint, {
      id: draft.id, fingerprint: draft.fingerprint, equipment: draft.equipment, fields: draft.fields,
      sourceCount: 1, sources: [source],
      state: review?.decision || (matched ? 'matched' : 'pending'),
      target: target ? { id: String(target.id), title: target.title } : null,
      candidates: candidates.slice(0, 40)
    });
  }
  return [...all.values()];
}

function readDecision(body) {
  const { fingerprint, decision, entryId, revision, title } = body || {};
  if (typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint) ||
      !['publish', 'merge', 'link', 'dismiss'].includes(decision)) {
    throw new ApiError(400, '维修知识审核信息无效');
  }
  if (['merge', 'link'].includes(decision) &&
      (typeof entryId !== 'string' || !/^[1-9]\d{0,15}$/.test(entryId) || !Number.isSafeInteger(revision) || revision < 1)) {
    throw new ApiError(400, '请选择已有故障知识并核对版本');
  }
  return { fingerprint, decision, entryId, revision, title: typeof title === 'string' ? cleanText(title, 200) : '' };
}

function createFeedbackStore(pool, snapshotEntry) {
  return {
    async list(user, { state, page }) {
      assertReviewer(user);
      const [[records], [knowledge], [reviews]] = await Promise.all([
        pool.query(recordSelect + ' ORDER BY r.repair_date DESC,r.id DESC'),
        pool.query(knowledgeSelect + ' ORDER BY id DESC'),
        pool.query('SELECT fingerprint,decision,entry_id AS entryId FROM qu_maintenance_knowledge_reviews')
      ]);
      for (const entry of knowledge) entry.cases = knownCases(entry);
      const groups = groupsOf(records, knowledge, reviews);
      const pending = groups.filter(item => item.state === 'pending').length;
      const items = groups.filter(item => (item.state === 'pending') === (state === 'pending'));
      return { items: items.slice((page - 1) * 12, page * 12), total: items.length, pending };
    },

    async decide(user, id, body) {
      assertReviewer(user);
      const data = readDecision(body);
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        // Use the workshop row to serialize approvals for distinct reports of the same case.
        await connection.query('SELECT code FROM workshops WHERE code=? FOR UPDATE', [workshop]);
        const [[record]] = await connection.query(recordSelect + ' AND r.id=? FOR UPDATE OF r', [id]);
        const draft = record && draftFrom(record);
        if (!draft || draft.fingerprint !== data.fingerprint) throw new ApiError(409, '维修记录已变化，请重新核对');
        const [[existing]] = await connection.query(`SELECT decision,entry_id AS entryId,entry_revision AS revision
          FROM qu_maintenance_knowledge_reviews WHERE fingerprint=?`, [data.fingerprint]);
        if (existing) {
          await connection.commit();
          return { ...existing, entryId: existing.entryId == null ? null : String(existing.entryId) };
        }
        let outcome = data.decision;
        let entryId = null;
        let revision = null;
        if (outcome !== 'dismiss') {
          const [entries] = await connection.query(knowledgeSelect + ' ORDER BY id FOR UPDATE');
          const { matched, candidates } = classify(draft, entries);
          if (matched) {
            outcome = 'link';
            entryId = matched.id;
            revision = matched.revision;
          } else if (outcome === 'publish') {
            if (!data.title) throw new ApiError(400, '请填写知识标题');
            if (candidates.some(item => item.title === data.title)) throw new ApiError(409, '已有同标题故障知识，请选择已有条目并核对');
            const category = record.type === 'agv' ? 'AGV' : '工作站';
            const [result] = await connection.query(`INSERT INTO fermentation_knowledge_entries
              (workshop_code,entry_type,title,category,process_stage,equipment_name,fault_symptom,fault_cause,solution,uploaded_by,uploaded_by_name)
              VALUES (?,'fault',?,?,?,?,?,?,?,?,?)`,
            [workshop, data.title, category, category, draft.equipment,
              draft.fields.fault.join('\n'), draft.fields.cause.join('\n'), appendRepairCase('', draft.fields),
              user.id, user.displayName || user.username || '系统用户']);
            entryId = String(result.insertId);
            revision = 1;
          } else {
            const entry = entries.find(item => String(item.id) === data.entryId);
            if (!entry || !sameDevice(draft, entry) || Number(entry.revision) !== data.revision) {
              throw new ApiError(409, '目标条目或版本已变化，请重新比对');
            }
            if (!canEditFault(entry, user)) throw new ApiError(403, '无权修订该故障知识');
            entryId = String(entry.id);
            revision = Number(entry.revision);
            if (outcome === 'merge') {
              const action = appendRepairCase(entry.action || '### 补充排查', draft.fields);
              if (action.length > 20000) throw new ApiError(400, '原条目已达到维修措施容量，请新建故障知识');
              await snapshotEntry(connection, entryId, revision, user, 'edit', '补充已修复维修案例');
              await connection.query('UPDATE fermentation_knowledge_entries SET solution=?,revision_no=revision_no+1 WHERE id=?', [action, entryId]);
              revision++;
            }
          }
        }
        await connection.query(`INSERT INTO qu_maintenance_knowledge_reviews
          (fingerprint,source_record_id,decision,entry_id,entry_revision,reviewer_id)
          VALUES (?,?,?,?,?,?)`, [data.fingerprint, id, outcome, entryId, revision, user.id]);
        await connection.commit();
        return { decision: outcome, entryId, revision };
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    }
  };
}

module.exports = { createFeedbackStore, groupsOf };
