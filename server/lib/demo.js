import { HttpError,hashPassword } from './auth.js';
import { getCatalog } from './catalog.js';
import { reserveBook,processReservation } from './reservations.js';

export const DEMO_PASSWORD='ReaderDemo2026!';
const accounts=[
  {fullName:'Тестовий Читач 1',email:'demo-reader-1@example.test'},
  {fullName:'Тестовий Читач 2',email:'demo-reader-2@example.test'},
  {fullName:'Тестовий Читач 3',email:'demo-reader-3@example.test'}
];

// Explicit, optional dataset for the coursework demonstration. No real readers
// are modified; existing reservations, accounts and inventory are preserved.
export async function addDemoScenario(data,now=new Date()){
  if(data.demoScenarioApplied)return {alreadyApplied:true};
  if(accounts.some(account=>data.users.some(user=>user.email.toLowerCase()===account.email)))throw new HttpError(409,'Один із демонстраційних облікових записів уже існує. Дані не змінено.');
  const candidates=getCatalog(data).filter(book=>book.availableCopies>0);
  if(candidates.length<5)throw new HttpError(409,'Для демонстрації потрібно щонайменше 5 різних видань із вільним примірником. Дані не змінено.');
  // Prefer the more plentiful titles, leaving other live/catalog entries intact.
  candidates.sort((a,b)=>b.availableCopies-a.availableCopies||a.id-b.id);
  const [first,second,third,fourth,fifth]=candidates;
  const daysAgo=days=>new Date(now.getTime()-days*86400000);
  const hashes=await Promise.all(accounts.map(()=>hashPassword(DEMO_PASSWORD)));
  let next=Math.max(0,...data.users.map(user=>user.id))+1;
  const users=accounts.map((account,i)=>({...account,id:next++,passwordHash:hashes[i],role:'reader',createdAt:daysAgo(40).toISOString()}));
  data.users.push(...users);
  function make(user,book,age,state){
    const date=daysAgo(age);
    const reservation=reserveBook(data,user.id,book.id,date);
    if(state==='pending')return;
    processReservation(data,reservation.id,'confirm',date);
    if(state==='confirmed')return;
    processReservation(data,reservation.id,'issue',date);
    if(state==='returned')processReservation(data,reservation.id,'return',daysAgo(age-5));
  }
  make(users[0],first,32,'returned');
  make(users[1],first,20,'returned');
  make(users[0],second,18,'overdue');
  make(users[1],third,3,'issued');
  make(users[2],fourth,2,'confirmed');
  make(users[0],fifth,1,'pending');
  data.demoScenarioApplied=true;
  return {alreadyApplied:false,readers:3,reservations:6,loans:4};
}
