import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,copyFile,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createApp } from '../server/app.js';

test('CRUD каталогу, обкладинка, архів, права доступу та цілісність історії',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'university-library-inventory-'));
  const dataFile=path.join(dir,'data.json');
  await copyFile(new URL('../server/data/library.json',import.meta.url),dataFile);
  const server=createApp({dataFile,dist:null}).listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const send=async(route,{cookie,body,method=body?'POST':'GET'}={})=>{
    const response=await fetch(base+route,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  };
  const post=(route,cookie,body={})=>send(route,{cookie,body});
  const bookData={title:'Тестова книга',authorText:'Автор Один; Автор Два',category:'Новий розділ',isbn:'',year:2024,publisher:'Тестове видавництво',language:'Українська',description:'Перевірка нової книги.',sourceUrl:'',coverSourceUrl:'',totalCopies:2};
  const cover=await readFile(new URL('../client/public/covers/book-1.jpg',import.meta.url));
  const body={...bookData,coverImage:'data:image/jpeg;base64,'+cover.toString('base64')};
  try{
    const admin=await post('/api/auth/login',null,{email:'librarian@library.test',password:'Library2026!'});
    const reader=await post('/api/auth/register',null,{fullName:'Тестовий Читач',email:'inventory@example.test',password:'Reader2026!'});
    assert.equal(admin.status,200);assert.equal(reader.status,201);
    const a=admin.cookie,r=reader.cookie;
    assert.equal((await send('/api/librarian/books')).status,401);
    assert.equal((await send('/api/librarian/books',{cookie:r})).status,403);
    assert.equal((await post('/api/librarian/books',r,body)).status,403);
    assert.equal((await post('/api/librarian/books',a,{...bookData,year:'2024'})).status,400);
    assert.equal((await post('/api/librarian/books',a,{...bookData,totalCopies:-1})).status,400);
    assert.equal((await post('/api/librarian/books',a,{...bookData,isbn:'978-0-13-235088-4'})).status,409);
    assert.equal((await post('/api/librarian/books',a,{...bookData,sourceUrl:'javascript:alert(1)'})).status,400);
    assert.equal((await post('/api/librarian/books',a,{...bookData,coverImage:'data:image/svg+xml;base64,AAAA'})).status,400);

    const created=await post('/api/librarian/books',a,body);
    assert.equal(created.status,201);
    const id=created.data.id,url='/api/librarian/books/'+id;
    assert.equal(created.data.cover,'/api/covers/'+id);
    assert.equal(created.data.coverData,undefined);
    assert.deepEqual(created.data.authors,['Автор Один','Автор Два']);
    assert.equal(created.data.totalCopies,2);
    assert.equal(created.data.availableCopies,2);
    assert.ok((await send('/api/categories')).data.some(c=>c.name==='Новий розділ'));
    const image=await fetch(base+created.data.cover);
    assert.equal(image.headers.get('content-type'),'image/jpeg');
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),cover);
    assert.equal((await send('/api/books/'+id)).status,200);
    assert.equal((await send(url,{method:'PUT',cookie:r,body:bookData})).status,403);
    assert.equal((await send(url,{method:'DELETE',cookie:r})).status,403);
    const edit=await send(url,{method:'PUT',cookie:a,body:{...bookData,title:'Змінена книга',totalCopies:3}});
    assert.equal(edit.status,200);assert.equal(edit.data.totalCopies,3);assert.equal(edit.data.cover,created.data.cover);

    const res=await post('/api/reservations',r,{bookId:id});
    assert.equal(res.status,201);
    assert.equal((await send(url,{method:'PUT',cookie:a,body:{...bookData,totalCopies:0}})).status,409);
    assert.equal((await send(url,{method:'DELETE',cookie:a})).status,409);
    assert.equal((await send(url,{method:'PUT',cookie:a,body:{...bookData,totalCopies:1}})).status,200);
    assert.equal((await send('/api/books/'+id)).data.availableCopies,0);
    const resUrl='/api/librarian/reservations/'+res.data.id;
    await post(resUrl+'/confirm',a);await post(resUrl+'/issue',a);
    assert.equal((await send(url,{method:'DELETE',cookie:a})).status,409);
    assert.equal((await post(resUrl+'/return',a)).data.displayStatus,'returned');

    assert.equal((await send(url,{method:'PUT',cookie:a,body:{...bookData,totalCopies:0}})).status,200);
    assert.equal((await send('/api/books/'+id)).data.totalCopies,0);
    assert.equal((await send(url,{method:'DELETE',cookie:a})).status,200);
    assert.equal((await send('/api/books/'+id)).status,404);
    assert.equal((await post('/api/reservations',r,{bookId:id})).status,404);
    const history=(await send('/api/reservations',{cookie:r})).data[0];
    assert.equal(history.displayStatus,'returned');assert.ok(history.book.archivedAt);assert.ok(history.copy.inventoryNumber);
    assert.ok((await send('/api/librarian/books',{cookie:a})).data.find(b=>b.id===id).archivedAt);
    const overview=(await send('/api/librarian/overview',{cookie:a})).data;
    assert.equal(overview.books,6);assert.equal(overview.copies,10);
    assert.equal((await post(url+'/restore',a)).status,200);
    assert.equal((await send('/api/books/'+id)).status,200);
    const restored=await send(url,{method:'PUT',cookie:a,body:{...bookData,totalCopies:1,coverImage:''}});
    assert.equal(restored.status,200);assert.equal(restored.data.availableCopies,1);assert.equal(restored.data.cover,'');
    const stored=JSON.parse(await readFile(dataFile,'utf8'));
    assert.equal(stored.copies.filter(c=>c.bookId===id&&c.retiredAt).length,3);
    assert.equal(new Set(stored.copies.map(c=>c.inventoryNumber)).size,stored.copies.length);
    assert.equal(stored.loans.length,1);
  }finally{
    server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});
  }
});
