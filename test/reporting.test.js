import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,readFile,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createApp } from '../server/app.js';
import { createReport,readerDetails,listReaders } from '../server/lib/reporting.js';
import { applyCatalogPack } from '../server/lib/catalog-pack.js';
import { addDemoScenario,DEMO_PASSWORD } from '../server/lib/demo.js';

const load=async name=>JSON.parse(await readFile(new URL('../server/data/'+name,import.meta.url),'utf8'));

async function sample(now=new Date()){
  const data=await load('library.json');
  applyCatalogPack(data,await load('catalog-expansion.json'));
  await addDemoScenario(data,now);
  return data;
}
test('Звіти обчислюють залишки, статуси, прострочення, популярність та період видач',async()=>{
  const now=new Date('2026-12-17T12:00:00Z');
  const data=await sample(now);
  const n=now.getTime();
  const inventory=createReport(data,{type:'inventory'},n);
  assert.deepEqual(inventory.summary,{books:25,totalCopies:52,availableCopies:48,reservedCopies:2,loanedCopies:2});
  assert.equal(inventory.rows.length,25);
  for(const row of inventory.rows)assert.equal(row.totalCopies,row.availableCopies+row.reservedCopies+row.loanedCopies);
  assert.ok(createReport(data,{type:'inventory',categoryId:'2'},n).rows.every(row=>row.category==='Психологія'));
  const loans=createReport(data,{type:'loans'},n);
  assert.deepEqual(loans.summary,{loans:4,active:2,returned:2,overdue:1});
  assert.equal(createReport(data,{type:'loans',status:'returned'},n).rows.length,2);
  assert.equal(createReport(data,{type:'loans',from:'2026-12-14',to:'2026-12-17'},n).rows.length,1);
  assert.equal(createReport(data,{type:'loans',from:'2026-12-14',to:'2026-12-14'},n).rows.length,1);
  assert.equal(createReport(data,{type:'loans',from:'2025-01-01',to:'2025-12-31'},n).rows.length,0);
  const overdue=createReport(data,{type:'overdue'},n);
  assert.equal(overdue.rows.length,1);assert.equal(overdue.rows[0].overdueDays,4);assert.equal(overdue.summary.readers,1);
  const popular=createReport(data,{type:'popular'},n);
  assert.equal(popular.summary.loans,4);assert.equal(popular.rows[0].issues,2);assert.equal(popular.rows[0].rank,1);
  assert.throws(()=>createReport(data,{type:'loans',from:'2026-02-30'},n),{status:400});
  assert.throws(()=>createReport(data,{type:'loans',from:'2026-12-17',to:'2026-12-16'},n),{status:400});
  assert.throws(()=>createReport(data,{type:'unknown'},n),{status:400});
  const readers=listReaders(data);
  assert.equal(readers.length,3);assert.ok(readers.every(reader=>!('passwordHash' in reader)));
  const detail=readerDetails(data,readers[0].id);
  assert.equal(detail.reader.totalReservations,3);
  assert.ok(detail.reservations.every(row=>row.userId===detail.reader.id));
  const before=structuredClone(data);
  assert.equal((await addDemoScenario(data,now)).alreadyApplied,true);
  assert.deepEqual(data,before);
});

test('API читачів і звітів доступне тільки бібліотекарю та не розкриває хеші паролів',async()=>{
  const folder=await mkdtemp(path.join(tmpdir(),'library-reports-'));
  const dataFile=path.join(folder,'data.json');
  await writeFile(dataFile,JSON.stringify(await sample()));
  const server=createApp({dataFile,dist:null}).listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  async function send(route,cookie,body){
    const response=await fetch(base+route,{method:body?'POST':'GET',headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  try{
    const reader=await send('/api/auth/login',null,{email:'demo-reader-1@example.test',password:DEMO_PASSWORD});
    const librarian=await send('/api/auth/login',null,{email:'librarian@library.test',password:'Library2026!'});
    assert.equal(reader.status,200);assert.equal(librarian.status,200);
    const routes=['/api/librarian/readers','/api/librarian/readers/2','/api/librarian/reports?type=inventory','/api/librarian/reports?type=loans','/api/librarian/reports?type=overdue','/api/librarian/reports?type=popular'];
    for(const route of routes){
      assert.equal((await send(route,null)).status,401);
      assert.equal((await send(route,reader.cookie)).status,403);
      const result=await send(route,librarian.cookie);
      assert.equal(result.status,200);
      assert.ok(!JSON.stringify(result.data).includes('passwordHash'));
    }
    assert.equal((await send('/api/librarian/readers/1',librarian.cookie)).status,404);
    assert.equal((await send('/api/librarian/reports?type=loans&from=2026-99-99',librarian.cookie)).status,400);
    assert.equal((await send('/api/librarian/reports?type=inventory&categoryId=999',librarian.cookie)).status,400);
    const result=await send('/api/librarian/readers/2',librarian.cookie);
    assert.equal(result.data.reservations.length,3);
    assert.ok(result.data.reservations.every(row=>row.userId===2));
    const overview=await send('/api/librarian/overview',librarian.cookie);
    assert.equal(overview.data.readers,3);
    assert.equal(overview.data.activeLoans,2);
    assert.equal(overview.data.overdueLoans,1);
    const report=await send('/api/librarian/reports?type=inventory',librarian.cookie);
    assert.equal(report.data.summary.availableCopies,overview.data.availableCopies);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(folder,{recursive:true,force:true});}
});
