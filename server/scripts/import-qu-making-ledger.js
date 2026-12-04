'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const { pool } = require('../src/db');
const { readQuMakingLedger } = require('../src/qu-making-ledger');

async function main() {
  const apply = process.argv.includes('--apply');
  const fileArg = process.argv.find(value => value.startsWith('--file='));
  const file = fileArg ? fileArg.slice(7) : process.argv.slice(2).find(value => !value.startsWith('--'));
  if (!file) throw new Error('请指定制曲盘库表路径，默认仅校验，--apply 才写入');
  const buffer = fs.readFileSync(file), records = await readQuMakingLedger(buffer);
  const summary = { mode: apply ? 'apply' : 'dry-run', records: records.length, totalStock: records.reduce((sum, row) => sum + row.quantity, 0), unit: '个', sourceHash: crypto.createHash('sha256').update(buffer).digest('hex') };
  if (!apply) { console.log(JSON.stringify(summary)); return; }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [existing] = await connection.query("SELECT id FROM inventory WHERE workshop_code='qu_making' LIMIT 1 FOR UPDATE");
    if (existing.length) throw new Error('制曲已有库存，停止首次导入，不能覆盖正在使用的台账');
    for (const row of records) {
      const [[partExists]] = await connection.query("SELECT id FROM parts WHERE workshop_code='qu_making' AND code=? FOR UPDATE", [row.code]);
      if (partExists) throw new Error('制曲已存在该物料主档，停止首次导入：' + row.code);
      const [part] = await connection.query(`INSERT INTO parts(code,name,unit,safety_stock,max_stock,remark,workshop_code,active)
        VALUES (?,?,'个',?,?,?,'qu_making',1)`, [row.code, row.name, row.safetyStock, row.maxStock, row.remark]);
      const [inventory] = await connection.query(`INSERT INTO inventory(part_id,warehouse,workshop_code,location_type,quantity,unit_override,safety_stock_override,max_stock_override,active)
        VALUES (?,NULL,'qu_making','free_text',?,'个',?,?,1)`, [part.insertId, row.quantity, row.safetyStock, row.maxStock]);
      if (row.quantity) await connection.query(`INSERT INTO stock_movements(inventory_id,movement_type,quantity,before_quantity,after_quantity,reason)
        VALUES (?,'initial',?,0,?,'初始库存')`, [inventory.insertId, row.quantity, row.quantity]);
    }
    await connection.commit();
    console.log(JSON.stringify({ success: true, ...summary }));
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => pool.end());
