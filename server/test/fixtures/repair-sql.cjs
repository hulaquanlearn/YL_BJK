// Isolated synthetic database. No credentials, socket or provider calls.
const {DatabaseSync}=require('node:sqlite');
const M=require('../../src/repair-orders');
async function fixture({preview=false}={}){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE app_users(id INTEGER PRIMARY KEY,username TEXT,display_name TEXT,role TEXT,staff_position TEXT,staff_workshop_code TEXT,enabled INT);
 INSERT INTO app_users VALUES(1,'admin','管理员','admin',NULL,NULL,1),(33,'qu_maintenance','张工','viewer','maintenance','qu_making',1),
 (34,'qu_manufacturer','李工','viewer','manufacturer_maintenance','qu_making',1),(35,'other','其他','viewer','maintenance','brewing',1),
 (36,'off','停用','viewer','maintenance','qu_making',0);
 CREATE TABLE app_feature_permissions(subject TEXT,rules TEXT,entry_visibility TEXT);
 CREATE TABLE app_sessions(id INTEGER PRIMARY KEY,user_id INTEGER,expires_at TEXT);`);
 if(preview)db.exec(`INSERT INTO app_users VALUES
 (2,'raw_grain','原粮预览管理员','raw_grain',NULL,NULL,1),
 (11,'worker','本地班长','viewer','shift_leader','raw_grain',1),
 (31,'qu_worker','本地员工','viewer','employee','qu_making',1),
 (32,'qu_admin','制曲预览管理员','qu_making',NULL,NULL,1);
 UPDATE app_users SET staff_workshop_code='raw_grain' WHERE id=35;
 UPDATE app_users SET enabled=1,staff_workshop_code='brewing' WHERE id=36;`);
 db.function('CONCAT', {varargs:true},(...args)=>args.join(''));
 db.function('CONCAT_WS', {varargs:true},(sep,...args)=>args.join(sep));
 db.function('LOCATE',(s,h)=>String(h||'').indexOf(s)+1);
 db.function('OCTET_LENGTH',b=>b.length);
 const pool={
  db, getConnection:async()=>pool,beginTransaction:()=>db.exec('BEGIN'),commit:()=>db.exec('COMMIT'),rollback:()=>db.exec('ROLLBACK'),release(){},
  async query(text,args=[]){
   if(text.includes('information_schema.COLUMNS')){
    const table=args[0]==='repair_orders'?'repair_orders':'qu_maintenance_records';
    return [db.prepare('PRAGMA table_info('+table+')').all()];
   }
   let i=0;
   const sql=text.replaceAll('BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY','INTEGER PRIMARY KEY AUTOINCREMENT')
    .replaceAll(' COLLATE=utf8mb4_0900_ai_ci','').replaceAll(' FOR SHARE','').replaceAll(' CHARACTER SET ascii NOT NULL',' NOT NULL')
    .replaceAll('BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY','INTEGER PRIMARY KEY AUTOINCREMENT')
    .replaceAll(' CHARACTER SET ascii COLLATE ascii_bin','').replaceAll('CHAR CHARACTER SET ascii) COLLATE ascii_bin','TEXT)')
    .replace(/UNIQUE KEY \w+\(/g,'UNIQUE(').replace(/,\s*KEY \w+\([^)]+\)/g,'')
    .replace(' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4','').replace(' FOR UPDATE','')
    // SQLite allows SELECT aliases in WHERE but not HAVING without aggregation.
    .replace(' HAVING deviceRank',' AND deviceRank')
    .replaceAll('INSERT IGNORE','INSERT OR IGNORE')
    .replace(/DATE_(ADD|SUB)\(UTC_TIMESTAMP\(\),\s*INTERVAL (\d+|\?) (MINUTE|SECOND)\)/g,(_,op,n,unit)=>
       "datetime('now','"+(op==='ADD'?'+':'-')+"'||"+n+"||' "+unit+"')")
    .replaceAll('UTC_TIMESTAMP()','CURRENT_TIMESTAMP').replaceAll('NOW()','CURRENT_TIMESTAMP')
    .replace('ON DUPLICATE KEY UPDATE','ON CONFLICT(user_id) DO UPDATE SET')
    .replace(/\?/g,()=>{const v=args[i++];return Array.isArray(v)?v.map(()=>'?').join(','):'?'});
   const stmt=db.prepare(sql);
   if(/^\s*SELECT/i.test(sql)){
    const rows=stmt.all(...args.flat());
    // Match mysql2 BLOB results so Express sends the JPEG bytes, not JSON.
    for(const row of rows)if(row.image instanceof Uint8Array)row.image=Buffer.from(row.image);
    return [rows];
   }
   const res=stmt.run(...args.flat());return [{insertId:res.lastInsertRowid,affectedRows:res.changes}];
  }
 };
 await M.ensureSchema(pool);
 await require('../../src/maintenance-records-schema').ensureMaintenanceSchema(pool);
 db.exec('ALTER TABLE qu_maintenance_records ADD COLUMN deleted_at DATETIME; CREATE TABLE qu_maintenance_inspection_sources(issue_id INTEGER,record_id INTEGER); CREATE TABLE professional_inspection_issues(id INTEGER,deleted_at DATETIME);');
 return pool;
}
module.exports={fixture};
