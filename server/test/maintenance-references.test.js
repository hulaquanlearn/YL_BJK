'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createRouter } = require('../src/routes/maintenance-records');
const { referenceInput, searchInput, findReferences } = require('../src/maintenance-references');
const { correctionInput } = require('../src/maintenance-corrections');

test('reference and correction inputs validate the observed versions and keep writeable fields explicit', () => {
 const source = {kind:'knowledge',id:'12',revision:3,title:'客户端标题',cause:'客户端文字'};
 assert.deepEqual(referenceInput([source]),[{kind:'knowledge',id:'12',revision:3}]);
 assert.throws(()=>referenceInput([source,source]),{status:400});
 assert.throws(()=>referenceInput([{...source,revision:0}]),{status:400});
 assert.throws(()=>referenceInput([{kind:'history',id:'1',revision:0}]),{status:400});
 assert.deepEqual(correctionInput({revision:0,fault:' 异常 ',cause:'接触不良',action:'检查',note:'复核',result:'pending'}),{
  revision:0,values:{fault:'异常',cause:'接触不良',action:'检查'},note:'复核'
 });
 assert.throws(()=>correctionInput({revision:0,fault:'异常',cause:'接触不良',action:'检查',note:''}),{status:400});
});

test('maintenance reference lookup and correction keep the existing read and write boundaries', async t => {
 const users = {
  tech:{id:'10',role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'maintenance'},
  readonly:{id:'11',featurePermissions:{'maintenance-records':'read'},role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'employee'},
  foreign:{id:'12',featurePermissions:{'maintenance-records':'deny'},role:'viewer',staffWorkshopCode:'brewing',staffPosition:'maintenance'}
 };
 const calls=[];
 const store={
  async findReferences(input){calls.push(input);return {items:[],hasMore:false}},
  async correct(user,id,data){calls.push({user,id,data});return {id,result:'temporary',actorId:user.id}}
 };
 const app=express();
 app.use((req,_res,next)=>{req.user=users[req.headers['x-user']];next()});
 app.use('/records',createRouter(store));
 app.use((err,_req,res,_next)=>res.status(err.status||500).json({msg:err.message}));
 const server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()}));
 const base='http://127.0.0.1:'+server.address().port+'/records';
 const search=user=>fetch(base+'/references?kind=history&type=agv&vehicleNo=51&q=E103',{headers:{'x-user':user}});
 const edit=user=>fetch(base+'/1/correction',{method:'PATCH',headers:{'x-user':user,'content-type':'application/json'},
  body:JSON.stringify({revision:0,fault:'异常',cause:'原因',action:'措施',note:'修订说明'})});
 for(const [user,status] of [['anonymous',401],['readonly',403],['foreign',403]]){
  assert.equal((await search(user)).status,status);
  assert.equal((await edit(user)).status,status);
 }
 assert.equal(calls.length,0);
 const results=await search('tech');
 assert.equal(results.status,200);
 assert.match(results.headers.get('cache-control'),/no-store/);
 assert.deepEqual(calls[0],{workshopCode:'qu_making',kind:'history',type:'agv',vehicleNo:51,station:'',equipmentName:'',q:'E103',page:1,scope:'related'});
 const edited=await edit('tech');
 assert.equal(edited.status,200);
 assert.equal((await edited.json()).data.canCorrect,true);
 assert.equal(calls[1].id,'1');
});

test('scoped references apply both device scope and keyword conditions before pagination', async () => {
 const calls=[];
 const db={async query(sql,args){calls.push({sql,args});return [[]]}};
 await findReferences(db,searchInput({kind:'history',type:'agv',vehicleNo:'51',scope:'current',q:'E103',page:'2'}));
 assert.match(calls[0].sql,/HAVING deviceRank=4 AND \(exactAlarm>0 OR keywordHits>0\).*LIMIT 21 OFFSET \?/);
 assert.equal(calls[0].args.at(-1),20);
 await findReferences(db,searchInput({kind:'history',type:'electrical',station:'S01',equipmentName:'温控器',scope:'related'}));
 assert.match(calls[1].sql,/HAVING deviceRank IN \(2,4\).*LIMIT 21 OFFSET \?/);
 await findReferences(db,searchInput({kind:'knowledge',type:'agv',scope:'current'}));
 assert.match(calls[2].sql,/WHERE .*status='active'[\s\S]* HAVING FALSE ORDER BY/);
 assert.throws(()=>searchInput({kind:'history',type:'agv',scope:'invalid'}),{status:400});
});

test('reference categories stay separate and selecting an AGV enforces the family even for old clients', async () => {
 const statements=[];
 const db={query:async(sql,args)=>{statements.push({sql,args});return [[]]}};
 await findReferences(db,searchInput({kind:'knowledge',type:'agv',vehicleNo:'51',scope:'all'}));
 await findReferences(db,searchInput({kind:'history',type:'agv',vehicleNo:'51'}));
 await findReferences(db,searchInput({kind:'knowledge',type:'electrical',scope:'all'}));
 await findReferences(db,searchInput({kind:'knowledge',type:'agv',scope:'all'}));
 assert.match(statements[0].sql,/AND \(CASE\s+WHEN k.entry_type='fault' AND k.category IN \('AGV','工作站','AGV维修','电气维修'\) THEN k.category IN \('AGV','AGV维修'\)/);
 assert.match(statements[0].sql,/HAVING deviceRank>=2/);
 assert.match(statements[1].sql,/WHERE r.repair_type=\? AND r.deleted_at IS NULL AND r.workshop_code=\? HAVING deviceRank>=2/);
 assert.deepEqual(statements[1].args[1],[15,16,17,36,37,38,51,52]);
 assert.match(statements[2].sql,/AND NOT \(CASE\s+WHEN k.entry_type='fault'/);
 assert.doesNotMatch(statements[3].sql,/AND NOT \(CASE|HAVING/);
});

