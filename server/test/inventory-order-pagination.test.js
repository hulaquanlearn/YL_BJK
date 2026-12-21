const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const utils = require('../src/utils');

function listHandler(pool) {
  const handlers = new Map();
  const router = Object.fromEntries(['get','post','patch','delete'].map(method => [method, (url,...chain) => handlers.set(`${method} ${url}`,chain.at(-1))]));
  const mocks = {
    express: {Router:()=>router}, '../db':{pool},
    '../utils': {...utils, asyncHandler:fn=>fn},
    '../inventory-order-view': require('../src/inventory-order-view'),
    '../business-record-archive': require('../src/business-record-archive'),
    '../stock-movement-archive': require('../src/stock-movement-archive'),
    '../inventory-count-photos': require('../src/inventory-count-photos'),
    '../inventory-guards': {}, '../auth':{requireRole:()=>()=>{}},
    '../workshop-scope': require('../src/workshop-scope'),
    '../qu-inventory-count': require('../src/qu-inventory-count'),
    '../qu-inventory-count-export': require('../src/qu-inventory-count-export')
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/routes/inventory.js'),'utf8'), {require:name=>mocks[name],module:{exports:{}},console});
  return handlers.get('get /inventory-orders');
}

test('inventory orders page beyond 200 carries separate unfiltered status counts', async () => {
  const calls=[];
  const handler=listHandler({query:async(sql,params)=>{
    calls.push({sql,params:[...params]});
    if(sql.includes('AS completed'))return [[{total:601,completed:581,legacy:20}]];
    if(sql.startsWith('SELECT COUNT'))return [[{total:401}]];
    if(sql.startsWith('SELECT order_id,inventory_id'))return [[]];
    return [[{id:221,approveStatus:'已完成',inventoryAllList:'[]',abnormalList:'[]',filterParams:'{}'}]];
  }});
  let body;
  await handler({user:{role:'admin'},query:{page:'12',pageSize:'20',status:'已完成',workshopCode:'raw_grain',date:'2026-09-05'}},{json:value=>{body=value}});
  assert.equal(body.page,12);assert.equal(body.pageSize,20);assert.equal(body.total,401);
  assert.equal(body.summary.total,601);assert.equal(body.summary.completed,581);
  assert.deepEqual(calls[0].params,['raw_grain','2026-09-05']);
  assert.deepEqual(calls[2].params,['raw_grain','2026-09-05',20,220]);
  assert.match(calls[2].sql,/ORDER BY createTime DESC,id DESC LIMIT \? OFFSET \?/);
  assert.ok(calls.slice(0,3).every(call=>call.sql.includes('business_record_archive')));
  assert.equal(body.data.length,1);
});

test('legacy limit stays supported and explicit pageSize is capped', async () => {
  const query=async(sql)=>sql.includes('AS completed')?[[{total:0,completed:null,legacy:null}]]:sql.startsWith('SELECT COUNT')?[[{total:0}]]:[[]];
  const handler=listHandler({query});let body;
  await handler({user:{role:'admin'},query:{limit:'80'}},{json:value=>body=value});
  assert.equal(body.page,1);assert.equal(body.pageSize,80);assert.equal(body.summary.completed,0);
  await handler({user:{role:'admin'},query:{pageSize:'9999'}},{json:value=>body=value});
  assert.equal(body.pageSize,200);
});

test('a linked inventory order uses the exact number inside the authorized workshop', async () => {
  const calls = [];
  const handler = listHandler({ query: async (sql, params) => {
    calls.push({ sql, params: [...params] });
    if (sql.includes('AS completed')) return [[{ total: 0 }]];
    if (sql.startsWith('SELECT COUNT')) return [[{ total: 0 }]];
    return [[]];
  } });
  await handler({ user: { role:'brewing' }, query: { orderNo:' INV-105 ' } }, { json: value => value });
  assert.ok(calls.every(call => call.sql.includes('workshop_code = ?') && call.sql.includes('inventoryNo = ?')));
  assert.deepEqual(calls[0].params, ['brewing','INV-105']);
});
