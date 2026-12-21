const test = require('node:test');
const assert = require('node:assert/strict');
const Excel = require('exceljs');
const { createRouter } = require('../src/routes/fire-inspection');
const { exportEquipmentLedger, retireLedgerAssets, XLSX } = require('../src/fire-equipment-ledger');

const admin = { id: 17, role: 'admin' };
const workshopAdmin = { id: 18, role: 'raw_grain' };
const now = new Date('2026-08-08T08:00:00Z');
const scoped = { canRead: true, canManage: false, areaIds: [2] };
const point = (id, area, section, location) => ({
  id, area_id: area, area_name: `区域 ${area}`, code: `P${id}`, name: location, location,
  section_name: section, active: 1, revision: 3
});
const asset = (id, pointId, code, type = 'extinguisher') => ({
  id, point_id: pointId, code, type, name: type === 'extinguisher' ? '干粉灭火器' : '室内消防栓',
  spec: 'MFZ/ABC4', active: 1, status: 'active', quantity: 1, retired_at: null, notes: '靠墙安装'
});

function fixture() {
  const points = [point(4, 2, '输送工段', '北门'), point(5, 2, '输送工段', '西门'), point(6, 3, '破曲工段', '仓库')];
  const assets = [asset(7,4,'0007'), asset(8,4,'X008','hydrant'), asset(9,5,'0009'), asset(10,6,'0010')];
  const snapshot = (cycle, pointId, equipment) => ({ cycle, point_id: pointId,
    snapshot_json: JSON.stringify({ id: pointId, assets: equipment.map(id => ({ id })) })
  });
  const state = {
    account: { enabled:1, role:'admin' },
    points, assets, snapshots: [snapshot(1,4,[7,8]), snapshot(2,4,[7,8]), snapshot(2,5,[9])],
    records: [{ id:91, assetId:7 }], photos: [{ id:501, recordId:91 }], audits: []
  };
  const calls = [];
  let backup;
  let auditFailure = false;
  const db = {
    beginTransaction: async () => { backup = structuredClone(state); },
    commit: async () => {},
    rollback: async () => { Object.assign(state, backup); },
    release: () => {},
    getConnection: async () => db,
    query: async (sql, args = []) => {
      calls.push([sql, args]);
      if (sql.includes('GET_LOCK')) return [[{ acquired:1 }]];
      if (sql.includes('RELEASE_LOCK')) return [[{ released:1 }]];
      if (sql.startsWith('SELECT role,enabled')) return [[state.account]];
      if (sql === 'SELECT id FROM fire_areas ORDER BY id') return [[{ id:2 }, { id:3 }]];
      if (sql.startsWith('SELECT p.*,a.name AS area_name')) {
        return [state.points.filter(p => p.active && (!sql.includes('p.area_id IN') || args.includes(p.area_id)))];
      }
      if (sql.startsWith('SELECT fa.*')) {
        return [state.assets.filter(a => a.active && (!sql.includes('p.area_id IN') ||
          args.includes(state.points.find(p => p.id === a.point_id).area_id)))];
      }
      if (sql.startsWith('SELECT id,point_id FROM fire_assets') || sql.startsWith('SELECT id,point_id,code,active')) {
        return [state.assets.filter(a => args.includes(a.id))];
      }
      if (sql.startsWith('SELECT id FROM fire_cycles')) {
        assert.deepEqual(args, ['@monthly:2026-08','2026-08']);
        return [[{ id:2 }]];
      }
      if (sql.startsWith('SELECT point_id,snapshot_json')) {
        return [state.snapshots.filter(row => row.cycle === args[0] && args.slice(1).includes(row.point_id))];
      }
      if (sql.startsWith('SELECT id,active FROM fire_points')) return [state.points.filter(p => args.includes(p.id))];
      if (sql.startsWith('UPDATE fire_assets')) {
        const changed = state.assets.filter(a => a.active && args.includes(a.id));
        for (const row of changed) Object.assign(row,{ active:0, retired_at:'2026-08-08 08:00:01' });
        return [{ affectedRows:changed.length }];
      }
      if (sql.startsWith('UPDATE fire_points SET revision')) {
        for (const row of state.points.filter(p => args.includes(p.id))) row.revision++;
        return [{ affectedRows:args.length }];
      }
      if (sql.startsWith('UPDATE fire_cycle_points')) {
        const row = state.snapshots.find(item => item.cycle === args[1] && item.point_id === args[2]);
        row.snapshot_json = args[0];
        return [{ affectedRows:1 }];
      }
      if (sql.startsWith('INSERT INTO fire_admin_events')) {
        if (auditFailure) throw Error('Synthetic audit failure');
        state.audits.push({ actorId:args[0], action:args[1], detail:JSON.parse(args[2]) });
        return [{ affectedRows:1 }];
      }
      throw Error('Unexpected SQL: ' + sql);
    }
  };
  return { state, db, calls, failAudit: () => { auditFailure = true; } };
}

function request(router, { method, url, body, user = admin }) {
  return new Promise((resolve, reject) => {
    const req = { method, url, originalUrl:url, user, body, headers:{},
      query:Object.fromEntries(new URL(url,'http://local').searchParams) };
    const res = { headers:{},
      set(key, value){this.headers[key]=value;return this;},
      type(value){return this.set('Content-Type',value);},
      status(code){this.statusCode=code;return this;},
      send(data){return resolve({ data, headers:this.headers });},
      json(data){return resolve({ data, status:this.statusCode });}
    };
    router.handle(req,res,error => reject(error || Error('Route missing')));
  });
}

test('fire equipment Excel is limited to filtered matching assets and preserves codes as text', async () => {
  const { db, calls } = fixture();
  const workbook = new Excel.Workbook();
  await workbook.xlsx.load(await exportEquipmentLedger(db,scoped,{
    q:'北门', areaId:2, sectionName:'输送工段', type:'extinguisher', cycleId:1
  }));
  assert.deepEqual(workbook.worksheets.map(sheet=>sheet.name), ['消防器材台账']);
  const [sheet] = workbook.worksheets;
  assert.equal(sheet.rowCount,5);
  assert.equal(sheet.getCell('A5').value,'0007');
  assert.equal(sheet.getCell('G5').value,'北门');
  assert.equal(sheet.getCell('H5').value,1);
  assert.deepEqual(sheet.getRow(4).values.slice(8), ['数量','生产厂家','出厂日期','备注']);
  assert.equal(sheet.autoFilter,'A4:K5');
  assert.doesNotMatch(sheet.getRow(5).values.join(' '),/在用|退役|维修中/);
  assert.equal(sheet.getCell('D4').alignment.horizontal,'center');
  assert.equal(sheet.getCell('D5').alignment.vertical,'middle');
  assert.equal(sheet.pageSetup.horizontalCentered,true);
  assert.equal(sheet.views[0].ySplit,4);
  assert.ok(calls.every(([sql])=>!sql.includes('fire_cycle_points')));
  await assert.rejects(exportEquipmentLedger(db,scoped,{areaId:3}),{status:403});
  await assert.rejects(exportEquipmentLedger(db,scoped,{type:'toString'}),{status:400});
});

test('equipment Excel route exports all matching rows using the spreadsheet media type', async () => {
  const { db } = fixture();
  const response = await request(createRouter(db),{method:'GET',url:'/ledger/export?sectionName=输送工段&page=99&pageSize=1'});
  assert.equal(response.headers['Content-Type'],XLSX);
  assert.match(response.headers['Content-Disposition'],/fire-inspection-ledger.xlsx/);
  assert.equal(response.headers['Cache-Control'],'no-store');
  const book = new Excel.Workbook();
  await book.xlsx.load(response.data);
  assert.deepEqual(book.getWorksheet(1).getRows(5,3).map(row=>row.getCell(1).value), ['0007','X008','0009']);
});

test('batch delete retires only selected ids and updates the active month without touching history', async () => {
  const { db, state, calls } = fixture();
  const router = createRouter(db,{now:()=>now});
  const originalHistory = structuredClone({ snapshots:state.snapshots[0], records:state.records, photos:state.photos });
  const response = await request(router,{method:'POST',url:'/ledger/batch-delete',body:{assetIds:[9,'0007',9]}});
  assert.deepEqual(response.data,{success:true,data:{deleted:2,assetIds:[7,9]}});
  assert.deepEqual(state.assets.map(row=>row.active),[0,1,0,1]);
  assert.deepEqual(state.points.map(row=>row.revision),[4,4,3]);
  assert.deepEqual(state.snapshots.slice(1).map(row=>JSON.parse(row.snapshot_json).assets.map(item=>item.id)),[[8],[]]);
  assert.deepEqual({snapshots:state.snapshots[0],records:state.records,photos:state.photos},originalHistory);
  assert.deepEqual(state.audits.map(a=>[a.actorId,a.action,a.detail.assetIds]),[[17,'equipment_batch_deleted',[7,9]]]);
  assert.ok(calls.every(([sql])=>!/(?:DELETE FROM|UPDATE fire_records|UPDATE fire_photos)/.test(sql)));
  const unchanged = structuredClone(state);
  await assert.rejects(request(router,{method:'POST',url:'/ledger/batch-delete',body:{assetIds:[8,9]}}),{status:409});
  assert.deepEqual(state,unchanged);
});

test('batch delete checks live administrator role and rolls back if the audit fails', async () => {
  const { db, state, failAudit } = fixture();
  const router = createRouter(db,{now:()=>now});
  await assert.rejects(request(router,{method:'POST',url:'/ledger/batch-delete',body:{assetIds:[7]},
    user:{id:19,role:'viewer',staffWorkshopCode:'raw_grain'}}),{status:403});
  await assert.rejects(request(router,{method:'POST',url:'/ledger/batch-delete',body:{assetIds:[7]},
    user:{id:20,role:'qu_making'}}),{status:403});
  state.account.role = 'viewer';
  await assert.rejects(retireLedgerAssets(db,workshopAdmin,[7],now),{status:403});
  state.account = { role:'raw_grain', enabled:0 };
  await assert.rejects(retireLedgerAssets(db,workshopAdmin,[7],now),{status:403});
  state.account.enabled = 1;
  state.account.role = 'admin';
  await assert.rejects(retireLedgerAssets(db,admin,[[7]],now),{status:400});
  failAudit();
  const original = structuredClone(state);
  await assert.rejects(retireLedgerAssets(db,admin,[7],now),/Synthetic audit failure/);
  assert.deepEqual(state,original);
});

test('raw grain administrators can retire a single asset or a batch through the ledger route', async () => {
  const { db, state } = fixture();
  state.account.role = workshopAdmin.role;
  const router = createRouter(db,{now:()=>now});
  for (const assetIds of [[7], [8, 9]]) {
    const response = await request(router,{method:'POST',url:'/ledger/batch-delete',body:{assetIds},user:workshopAdmin});
    assert.deepEqual(response.data,{success:true,data:{deleted:assetIds.length,assetIds}});
  }
  assert.deepEqual(state.assets.map(row=>row.active),[0,0,0,1]);
  assert.deepEqual(state.audits.map(event=>event.actorId),[18,18]);
});
