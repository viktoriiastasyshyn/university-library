import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,copyFile,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createApp } from '../server/app.js';
import { hashPassword,verifyPassword } from '../server/lib/auth.js';

test('Пароль зберігається як посолений хеш, а не відкритий текст',async()=>{
  const first=await hashPassword('Test2026!');
  const second=await hashPassword('Test2026!');
  assert.notEqual(first,second);
  assert.ok(!first.includes('Test2026!'));
  assert.equal(await verifyPassword('Test2026!',first),true);
  assert.equal(await verifyPassword('Wrong2026!',first),false);
});

test('Реєстрація, авторизація, вихід і серверне розмежування ролей',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'university-library-test-'));
  const dataFile=path.join(dir,'test-data.json');
  await copyFile(new URL('../server/data/library.json',import.meta.url),dataFile);
  const server=createApp({dataFile,dist:null}).listen(0,'127.0.0.1');
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  const send=async (route,{body,cookie,method=body?'POST':'GET'}={})=>{
    const response=await fetch(url+route,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')};
  };
  const cookieOf=response=>response.cookie.split(';')[0];
  try{
    assert.equal((await send('/api/auth/me')).data.user,null);
    assert.equal((await send('/api/librarian/overview')).status,401);
    const invalid=await send('/api/auth/register',{body:{fullName:'Тест Читач',email:'reader@example.test',password:'123'}});
    assert.equal(invalid.status,400);
    const reader=await send('/api/auth/register',{body:{fullName:'Тест Читач',email:'Reader@Example.test',password:'Reader2026!',role:'librarian'}});
    assert.equal(reader.status,201);
    assert.equal(reader.data.user.role,'reader');
    assert.equal(reader.data.user.email,'reader@example.test');
    assert.equal(reader.data.user.passwordHash,undefined);
    assert.match(reader.cookie,/HttpOnly/i);
    assert.match(reader.cookie,/SameSite=Strict/i);
    const readerCookie=cookieOf(reader);
    assert.equal((await send('/api/auth/me',{cookie:readerCookie})).data.user.role,'reader');
    assert.equal((await send('/api/librarian/overview',{cookie:readerCookie})).status,403);
    assert.equal((await send('/api/auth/register',{body:{fullName:'Тест Читач',email:'reader@example.test',password:'Reader2026!'}})).status,409);
    const stored=JSON.parse(await readFile(dataFile,'utf8'));
    const record=stored.users.find(user=>user.email==='reader@example.test');
    assert.ok(record.passwordHash.startsWith('scrypt:'));
    assert.equal(record.password,undefined);
    const out=await send('/api/auth/logout',{body:{},cookie:readerCookie});
    assert.equal(out.status,200);
    assert.equal((await send('/api/auth/me',{cookie:readerCookie})).data.user,null);
    assert.equal((await send('/api/auth/login',{body:{email:'reader@example.test',password:'wrong'}})).status,401);
    const readerLogin=await send('/api/auth/login',{body:{email:'reader@example.test',password:'Reader2026!'}});
    assert.equal(readerLogin.status,200);
    assert.equal(readerLogin.data.user.role,'reader');
    const librarian=await send('/api/auth/login',{body:{email:'librarian@library.test',password:'Library2026!'}});
    assert.equal(librarian.status,200);
    assert.equal(librarian.data.user.role,'librarian');
    const overview=await send('/api/librarian/overview',{cookie:cookieOf(librarian)});
    assert.equal(overview.status,200);
    assert.equal(overview.data.readers,1);
    assert.equal(overview.data.books,6);
  }finally{
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    await rm(dir,{recursive:true,force:true});
  }
});
