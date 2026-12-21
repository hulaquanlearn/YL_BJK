const test = require('node:test');
const assert = require('node:assert/strict');
const { pool } = require('../src/db');
const router = require('../src/routes/parts');
function request(user, query={workshopCode:'qu_making',searchKeyword:'轴承',page:'2',pageSize:'1'}) {
  const headers={};
  return new Promise((resolve,reject)=>router.handle({method:'GET',url:'/parts/export',query,user,headers:{'x-client-platform':'app'}},
    {set:values=>Object.assign(headers,values),send:bytes=>resolve({headers,bytes})},error=>reject(error||Error('unhandled route'))));
}
test('App export keeps editor authorization and exports all matching rows without pagination',async t=>{
  const original=pool.query,calls=[];t.after(()=>{pool.query=original});
  pool.query=async(sql,params)=>{calls.push({sql,params});return [[1,2,3].map(id=>({id,materialCode:'000'+id,materialDesc:'轴承',unit:'个',spec:'型号',totalStock:id,workshopCode:'qu_making'}))]};
  for(const user of [undefined,{role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'employee'},{role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'shift_leader'}]){
    await assert.rejects(request(user),{status:user ? 403 : 401});assert.equal(calls.length,0);
  }
  for(const role of ['admin','qu_making']){
    const {headers,bytes}=await request({role});
    assert.match(headers['Content-Type'],/spreadsheetml/);assert.equal(headers['Cache-Control'],'no-store');
    assert.equal(Buffer.from(bytes).subarray(0,2).toString(),'PK');
    const call=calls.at(-1);assert.ok(call.params.includes('qu_making'));assert.ok(call.params.some(value=>String(value).includes('轴承')));assert.doesNotMatch(call.sql.slice(call.sql.lastIndexOf('ORDER BY')),/\bLIMIT\b|\bOFFSET\b/i);
  }
});
