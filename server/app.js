import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBook, updateBook, archiveBook, restoreBook, validateCover } from './lib/inventory.js';
import { getCatalog } from './lib/catalog.js';
import { listReaders,readerDetails,createReport } from './lib/reporting.js';
import { createStore } from './lib/store.js';
import { reserveBook, cancelReservation, processReservation, getReservations, loanStatus } from './lib/reservations.js';
import { createAuth, hashPassword, verifyPassword, validateCredentials, validateAcademicProfile, publicUser, HttpError } from './lib/auth.js';

const root=path.dirname(fileURLToPath(import.meta.url));
const endpoint=handler=>async(req,res,next)=>{
  try{await handler(req,res);}catch(error){next(error);}
};

export function createApp({dataFile=new URL('./data/library.json',import.meta.url),dist=path.resolve(root,'../dist')}={}){
  const app=express();
  const store=createStore(dataFile);
  const auth=createAuth(store);
  app.disable('x-powered-by');
  const smallJson=express.json({limit:'16kb'});
  const bookJson=express.json({limit:'460kb'});
  app.use((req,res,next)=>/^\/api\/librarian\/books(?:\/\d+)?\/?$/.test(req.path)&&['POST','PUT'].includes(req.method)?bookJson(req,res,next):smallJson(req,res,next));

  app.get('/api/health',(req,res)=>res.json({status:'ok'}));
  app.get('/api/categories',endpoint(async(req,res)=>res.json((await store.read()).categories)));
  app.get('/api/books',endpoint(async(req,res)=>res.json(getCatalog(await store.read()))));
  app.get('/api/covers/:id',endpoint(async(req,res)=>{
    const book=(await store.read()).books.find(item=>item.id===Number(req.params.id));
    if(!book?.coverData)return res.status(404).end();
    const {type,bytes}=validateCover(book.coverData);
    res.set({'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}).send(bytes);
  }));
  app.get('/api/books/:id',endpoint(async(req,res)=>{
    const book=getCatalog(await store.read()).find(item=>item.id===Number(req.params.id));
    return book?res.json(book):res.status(404).json({message:'Книгу не знайдено'});
  }));

  app.use(['/api/auth','/api/reservations','/api/librarian'],(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(['POST','PUT'].includes(req.method)&&!req.is('application/json'))return res.status(415).json({message:'Підтримується формат JSON.'});
    next();
  });

  app.post('/api/auth/register',endpoint(async(req,res)=>{
    auth.limit(req);
    const {email,password,fullName}=validateCredentials(req.body,true);
    const academicProfile=validateAcademicProfile(req.body.academicProfile);
    const passwordHash=await hashPassword(password);
    const user=await store.update(data=>{
      if(data.users.some(user=>user.email.toLowerCase()===email))throw new HttpError(409,'Обліковий запис із такою поштою вже існує.');
      const id=Math.max(0,...data.users.map(user=>user.id))+1;
      const user={id,fullName,email,passwordHash,academicProfile,role:'reader',createdAt:new Date().toISOString()};
      data.users.push(user);
      return user;
    });
    auth.start(req,res,user);
    res.status(201).json({user:publicUser(user)});
  }));

  app.post('/api/auth/login',endpoint(async(req,res)=>{
    auth.limit(req);
    const {email,password}=validateCredentials(req.body);
    const user=(await store.read()).users.find(user=>user.email.toLowerCase()===email);
    if(!user||!await verifyPassword(password,user.passwordHash))throw new HttpError(401,'Неправильна електронна пошта або пароль.');
    auth.start(req,res,user);
    res.json({user:publicUser(user)});
  }));

  app.get('/api/auth/me',endpoint(async(req,res)=>{
    const user=await auth.current(req);
    res.json({user:user?publicUser(user):null});
  }));
  app.put('/api/auth/profile',endpoint(async(req,res)=>{
    const current=await auth.requireRole(req,'reader');
    const academicProfile=validateAcademicProfile(req.body?.academicProfile);
    const user=await store.update(data=>{
      const reader=data.users.find(item=>item.id===current.id);
      if(!reader)throw new HttpError(404,'Читача не знайдено.');
      reader.academicProfile=academicProfile;
      return reader;
    });
    res.json({user:publicUser(user)});
  }));
  app.post('/api/auth/logout',(req,res)=>{
    auth.end(req,res);res.json({user:null});
  });

  app.get('/api/librarian/overview',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    const data=await store.read();
    const books=getCatalog(data);
    res.set('Cache-Control','no-store');
    res.json({
      books:books.length,
      copies:books.reduce((sum,book)=>sum+book.totalCopies,0),
      availableCopies:books.reduce((sum,book)=>sum+book.availableCopies,0),
      readers:data.users.filter(user=>user.role==='reader').length,
      pendingReservations:data.reservations.filter(item=>item.status==='pending').length,
      confirmedReservations:data.reservations.filter(item=>item.status==='confirmed').length,
      activeLoans:data.loans.filter(item=>!item.returnedAt).length,
      overdueLoans:data.loans.filter(item=>loanStatus(item)==='overdue').length
    });
  }));

  app.get('/api/librarian/readers',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    res.json(listReaders(await store.read()));
  }));
  app.get('/api/librarian/readers/:id',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    res.json(readerDetails(await store.read(),Number(req.params.id)));
  }));
  app.get('/api/librarian/reports',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    res.json(createReport(await store.read(),req.query));
  }));

  app.get('/api/librarian/books',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    res.json(getCatalog(await store.read(),{includeArchived:true}));
  }));
  app.post('/api/librarian/books',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    res.status(201).json(await store.update(data=>createBook(data,req.body)));
  }));
  app.put('/api/librarian/books/:id',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    res.json(await store.update(data=>updateBook(data,Number(req.params.id),req.body)));
  }));
  app.delete('/api/librarian/books/:id',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    res.json(await store.update(data=>archiveBook(data,Number(req.params.id))));
  }));
  app.post('/api/librarian/books/:id/restore',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    res.json(await store.update(data=>restoreBook(data,Number(req.params.id))));
  }));

  app.get('/api/reservations',endpoint(async(req,res)=>{
    const user=await auth.requireRole(req,'reader');
    res.json(getReservations(await store.read(),user.id));
  }));
  app.post('/api/reservations',endpoint(async(req,res)=>{
    const user=await auth.requireRole(req,'reader');
    const {bookId}=req.body??{};
    const reservation=await store.update(data=>reserveBook(data,user.id,bookId));
    res.status(201).json(reservation);
  }));
  app.post('/api/reservations/:id/cancel',endpoint(async(req,res)=>{
    const user=await auth.requireRole(req,'reader');
    const reservation=await store.update(data=>cancelReservation(data,user.id,Number(req.params.id)));
    res.json(reservation);
  }));
  app.get('/api/librarian/reservations',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    res.json(getReservations(await store.read()));
  }));
  app.post('/api/librarian/reservations/:id/:action',endpoint(async(req,res)=>{
    await auth.requireRole(req,'librarian');
    const reservation=await store.update(data=>processReservation(data,Number(req.params.id),req.params.action));
    res.json(reservation);
  }));

  app.use('/api',(req,res)=>res.status(404).json({message:'Маршрут не знайдено'}));
  if(dist&&existsSync(path.join(dist,'index.html'))){
    app.use(express.static(dist));
    app.get('*',(req,res)=>res.sendFile(path.join(dist,'index.html')));
  }
  app.use((error,req,res,next)=>{
    if(error instanceof HttpError)return res.status(error.status).json({message:error.message});
    if(error.type==='entity.parse.failed')return res.status(400).json({message:'Некоректний JSON.'});
    if(error.type==='entity.too.large')return res.status(413).json({message:'Завеликий запит.'});
    console.error(error);
    res.status(500).json({message:'Помилка сервера'});
  });
  return app;
}
