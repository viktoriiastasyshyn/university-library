import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,copyFile,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createApp } from '../server/app.js';
import { loanStatus } from '../server/lib/reservations.js';

test('Статус прострочення обчислюється за терміном повернення',()=>{
  const due='2026-12-10T10:00:00.000Z';
  assert.equal(loanStatus({dueAt:due,returnedAt:null},Date.parse('2026-12-10T09:59:59Z')),'issued');
  assert.equal(loanStatus({dueAt:due,returnedAt:null},Date.parse('2026-12-10T10:00:01Z')),'overdue');
  assert.equal(loanStatus({dueAt:due,returnedAt:'2026-12-12T09:00:00Z'},Date.parse('2026-12-13T00:00:00Z')),'returned');
});

test('Повний цикл бронювання, видачі й повернення, включно з одночасними запитами',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'university-library-reservations-'));
  const dataFile=path.join(dir,'test-data.json');
  await copyFile(new URL('../server/data/library.json',import.meta.url),dataFile);
  const server=createApp({dataFile,dist:null}).listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const send=async(route,{cookie,body}={})=>{
    const response=await fetch(base+route,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  };
  const post=(route,cookie,body={})=>send(route,{cookie,body});
  try{
    assert.equal((await post('/api/reservations',null,{bookId:3})).status,401);
    const a=await post('/api/auth/register',null,{fullName:'Перший Читач',email:'first@example.test',password:'FirstReader2026!'});
    const b=await post('/api/auth/register',null,{fullName:'Другий Читач',email:'second@example.test',password:'SecondReader2026!'});
    const librarian=await post('/api/auth/login',null,{email:'librarian@library.test',password:'Library2026!'});
    assert.equal(a.status,201);assert.equal(b.status,201);assert.equal(librarian.status,200);
    assert.equal((await post('/api/reservations',librarian.cookie,{bookId:3})).status,403);
    assert.equal((await send('/api/librarian/reservations',{cookie:a.cookie})).status,403);
    assert.equal((await post('/api/reservations',a.cookie,{bookId:999})).status,404);
    assert.equal((await post('/api/reservations',a.cookie,{bookId:'3'})).status,400);

    // Book 3 has exactly one copy. Two simultaneous requests must not both succeed.
    const competing=await Promise.all([post('/api/reservations',a.cookie,{bookId:3}),post('/api/reservations',b.cookie,{bookId:3})]);
    assert.deepEqual(competing.map(item=>item.status).sort(),[201,409]);
    const winner=competing[0].status===201?a:b;
    const loser=winner===a?b:a;
    const reservation=competing.find(item=>item.status===201).data;
    const id=reservation.id;
    assert.equal(reservation.status,'pending');
    assert.equal((await send('/api/books/3')).data.availableCopies,0);
    assert.equal((await send('/api/reservations',{cookie:winner.cookie})).data.length,1);
    assert.equal((await send('/api/reservations',{cookie:loser.cookie})).data.length,0);
    assert.equal((await post('/api/reservations/'+id+'/cancel',loser.cookie)).status,404);
    assert.equal((await post('/api/librarian/reservations/'+id+'/confirm',winner.cookie)).status,403);
    assert.equal((await post('/api/librarian/reservations/'+id+'/issue',librarian.cookie)).status,409);

    const confirmed=await post('/api/librarian/reservations/'+id+'/confirm',librarian.cookie);
    assert.equal(confirmed.data.status,'confirmed');
    assert.equal((await post('/api/librarian/reservations/'+id+'/confirm',librarian.cookie)).status,409);
    const issued=await post('/api/librarian/reservations/'+id+'/issue',librarian.cookie);
    assert.equal(issued.status,200);
    assert.equal(issued.data.displayStatus,'issued');
    assert.equal(new Date(issued.data.loan.dueAt)-new Date(issued.data.loan.issuedAt),14*86400000);
    assert.equal((await send('/api/books/3')).data.availableCopies,0);
    assert.equal((await post('/api/reservations/'+id+'/cancel',winner.cookie)).status,409);
    assert.equal((await send('/api/librarian/overview',{cookie:librarian.cookie})).data.activeLoans,1);
    assert.equal((await post('/api/librarian/reservations/'+id+'/issue',librarian.cookie)).status,409);
    const returned=await post('/api/librarian/reservations/'+id+'/return',librarian.cookie);
    assert.equal(returned.data.displayStatus,'returned');
    assert.ok(returned.data.loan.returnedAt);
    assert.equal((await send('/api/books/3')).data.availableCopies,1);
    assert.equal((await send('/api/librarian/overview',{cookie:librarian.cookie})).data.activeLoans,0);
    assert.equal((await post('/api/librarian/reservations/'+id+'/return',librarian.cookie)).status,409);
    
    // Book 1 has two copies, but one reader cannot reserve it twice.
    const pending=await post('/api/reservations',a.cookie,{bookId:1});
    assert.equal(pending.status,201);
    assert.equal((await post('/api/reservations',a.cookie,{bookId:1})).status,409);
    assert.equal((await send('/api/books/1')).data.availableCopies,1);
    const cancellation=await post('/api/reservations/'+pending.data.id+'/cancel',a.cookie);
    assert.equal(cancellation.data.status,'cancelled');
    assert.equal((await send('/api/books/1')).data.availableCopies,2);
    const pending2=await post('/api/reservations',a.cookie,{bookId:1});
    const rejected=await post('/api/librarian/reservations/'+pending2.data.id+'/reject',librarian.cookie);
    assert.equal(rejected.data.status,'rejected');
    assert.equal((await send('/api/books/1')).data.availableCopies,2);
    const pending3=await post('/api/reservations',b.cookie,{bookId:1});
    await post('/api/librarian/reservations/'+pending3.data.id+'/confirm',librarian.cookie);
    assert.equal((await post('/api/reservations/'+pending3.data.id+'/cancel',b.cookie)).data.status,'cancelled');
    assert.equal((await send('/api/books/1')).data.availableCopies,2);
    const stored=JSON.parse(await readFile(dataFile,'utf8'));
    assert.equal(stored.loans.length,1);
    assert.ok(stored.loans[0].returnedAt);
    assert.equal(stored.reservations.length,4);
    assert.equal((await send('/api/librarian/overview',{cookie:librarian.cookie})).data.availableCopies,10);
  }finally{
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    await rm(dir,{recursive:true,force:true});
  }
});
