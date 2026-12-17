import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
import {initializeLibrary} from '../server/lib/bootstrap.js';
import {createApp} from '../server/app.js';
import {addDemoScenario,DEMO_PASSWORD} from '../server/lib/demo.js';
import {applyCatalogPack} from '../server/lib/catalog-pack.js';
import {getReservations} from '../server/lib/reservations.js';
import {getCatalog} from '../server/lib/catalog.js';
const read=async file=>JSON.parse(await readFile(file,'utf8'));
const load=name=>read(new URL('../server/data/'+name,import.meta.url));

test('Розширена чиста база: 41 видання, 89 примірників, 12 читачів, реальні обкладинки, усі статуси та одноразовий імпорт',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'library-showcase-'));const file=path.join(dir,'db.json');
  try{
    await initializeLibrary(file);
    const data=await read(file);
    assert.equal(data.books.length,41);assert.equal(data.copies.length,89);
    const readers=data.users.filter(u=>u.role==='reader');
    assert.equal(readers.length,12);assert.ok(readers.every(u=>u.demo&&u.academicProfile.faculty&&u.fullName.split(' ').length>=2&&!u.fullName.includes('Тестовий')));
    assert.equal(new Set(readers.map(u=>u.email)).size,12);
    assert.equal(data.reservations.length,24);assert.equal(data.loans.length,18);
    assert.deepEqual([...new Set(getReservations(data).map(r=>r.displayStatus))].sort(),['cancelled','confirmed','issued','overdue','pending','rejected','returned']);
    for(const book of getCatalog(data))await access(new URL('../client/public'+book.cover,import.meta.url));
    await initializeLibrary(file);assert.deepEqual(await read(file),data);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('Оновлення старих демонстраційних читачів зберігає реальні записи, ідентифікатори й історію',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'library-migrate-'));const file=path.join(dir,'db.json');
  try{
    const data=await load('library.json');applyCatalogPack(data,await load('catalog-expansion.json'));await addDemoScenario(data);
    const old=structuredClone(data.users.slice(1));
    const reader={id:5,fullName:'Власний читач',email:'existing@example.test',role:'reader',createdAt:'2026-12-01T00:00:00.000Z',passwordHash:'untouched'};
    data.users.push(reader);data.books[0].description='Моя зміна';
    await writeFile(file,JSON.stringify(data));
    await initializeLibrary(file);
    const result=await read(file);
    assert.deepEqual(result.users.find(u=>u.id===5),reader);
    assert.equal(result.books[0].description,'Моя зміна');
    for(const u of old){
      const next=result.users.find(r=>r.id===u.id);
      assert.notEqual(next.fullName,u.fullName);assert.equal(next.email,u.email);assert.equal(next.passwordHash,u.passwordHash);
    }
    assert.deepEqual(result.reservations.slice(0,data.reservations.length),data.reservations);
    assert.deepEqual(result.loans.slice(0,data.loans.length),data.loans);
    assert.equal(result.users.filter(u=>u.demo).length,12);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('Навчальний профіль: реєстрація, валідація, захист і редагування лише власного запису',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'library-profile-'));const file=path.join(dir,'db.json');
  await initializeLibrary(file);
  const server=createApp({dataFile:file,dist:null}).listen(0,'127.0.0.1');
  await once(server,'listening');
  const root='http://127.0.0.1:'+server.address().port;
  async function send(route,body,cookie,method=body?'POST':'GET'){
    const response=await fetch(root+route,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  try{
    const profile={kind:'student',faculty:'Факультет наук',specialty:'Математика',course:2,group:'МТ-21'};
    const account=await send('/api/auth/register',{fullName:'Оксана Іваненко',email:'oksana@example.test',password:DEMO_PASSWORD,academicProfile:profile,role:'librarian'});
    assert.equal(account.status,201);assert.equal(account.data.user.role,'reader');assert.deepEqual(account.data.user.academicProfile,profile);
    assert.equal((await send('/api/auth/profile',{academicProfile:profile},null,'PUT')).status,401);
    assert.equal((await send('/api/auth/profile',{academicProfile:{...profile,course:7}},account.cookie,'PUT')).status,400);
    const changed={...profile,group:'МТ-22'};
    const saved=await send('/api/auth/profile',{academicProfile:changed,role:'librarian',id:2},account.cookie,'PUT');
    assert.equal(saved.status,200);assert.equal(saved.data.user.role,'reader');assert.equal(saved.data.user.id,account.data.user.id);
    assert.deepEqual(saved.data.user.academicProfile,changed);
    const lib=await send('/api/auth/login',{email:'librarian@library.test',password:'Library2026!'});
    assert.equal((await send('/api/auth/profile',{academicProfile:profile},lib.cookie,'PUT')).status,403);
    const detail=await send('/api/librarian/readers/'+account.data.user.id,null,lib.cookie);
    assert.deepEqual(detail.data.reader.academicProfile,changed);
    assert.ok(!JSON.stringify(detail.data).includes('passwordHash'));
    const demo=await send('/api/auth/login',{email:'mariia.kovalchuk@example.test',password:DEMO_PASSWORD});
    assert.equal(demo.status,200);assert.equal(demo.data.user.fullName,'Марія Ковальчук');assert.equal(demo.data.user.academicProfile.group,'КН-31');
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});}
});
