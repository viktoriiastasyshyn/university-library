import { HttpError,publicUser } from './auth.js';
import { getCatalog } from './catalog.js';
import { getReservations,loanStatus,reservationView } from './reservations.js';

const open = value=>['pending','confirmed'].includes(value);
const active = row=>row.displayStatus==='issued'||row.displayStatus==='overdue';
const compareTitle=(a,b)=>a.title.localeCompare(b.title,'uk');
const dateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Kyiv',year:'numeric',month:'2-digit',day:'2-digit'});
function dayKey(value){
  const parts=Object.fromEntries(dateFormatter.formatToParts(new Date(value)).map(part=>[part.type,part.value]));
  return parts.year+'-'+parts.month+'-'+parts.day;
}
function dateInput(value,label){
  if(value==null||value==='')return '';
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new HttpError(400,'Некоректна дата: '+label+'.');
  const date=new Date(value+'T00:00:00Z');
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)throw new HttpError(400,'Некоректна дата: '+label+'.');
  return value;
}
function readerSummary(user,rows){
  return {...publicUser(user),totalReservations:rows.length,
    openReservations:rows.filter(row=>open(row.status)).length,
    activeLoans:rows.filter(active).length,
    overdueLoans:rows.filter(row=>row.displayStatus==='overdue').length,
    returnedLoans:rows.filter(row=>row.displayStatus==='returned').length};
}

export function listReaders(data){
  const rows=getReservations(data);
  return data.users.filter(user=>user.role==='reader').map(user=>readerSummary(user,rows.filter(row=>row.userId===user.id)))
    .sort((a,b)=>a.fullName.localeCompare(b.fullName,'uk')||a.id-b.id);
}
export function readerDetails(data,id){
  const user=data.users.find(user=>user.id===id&&user.role==='reader');
  if(!user)throw new HttpError(404,'Читача не знайдено.');
  const reservations=getReservations(data,id);
  return {reader:readerSummary(user,reservations),reservations};
}

function inventoryReport(data,categoryId){
  const books=getCatalog(data).filter(book=>!categoryId||book.categoryId===categoryId).sort(compareTitle);
  const reservations=getReservations(data);
  const rows=books.map(book=>{
    const reserved=reservations.filter(row=>row.book?.id===book.id&&open(row.status)).length;
    const loaned=reservations.filter(row=>row.book?.id===book.id&&active(row)).length;
    return {bookId:book.id,title:book.title,authors:book.authors.join(', '),category:book.category,
      totalCopies:book.totalCopies,availableCopies:book.availableCopies,reservedCopies:reserved,loanedCopies:loaned};
  });
  const sum=key=>rows.reduce((n,row)=>n+row[key],0);
  return {rows,summary:{books:rows.length,totalCopies:sum('totalCopies'),availableCopies:sum('availableCopies'),reservedCopies:sum('reservedCopies'),loanedCopies:sum('loanedCopies')}};
}
function loanRows(data,now){
  return data.loans.map(loan=>{
    const reservation=data.reservations.find(item=>item.id===loan.reservationId);
    if(!reservation)return null;
    const row=reservationView(data,reservation,now);
    const status=loanStatus(loan,now);
    return {loanId:loan.id,bookId:row.book?.id??null,title:row.book?.title??'Книга відсутня',
      archived:!!row.book?.archivedAt,inventoryNumber:row.copy?.inventoryNumber??'—',
      readerId:row.reader?.id??null,readerName:row.reader?.fullName??'Читач відсутній',
      issuedAt:loan.issuedAt,dueAt:loan.dueAt,returnedAt:loan.returnedAt,status,
      overdueDays:status==='overdue'?Math.ceil((now-Date.parse(loan.dueAt))/86400000):0};
  }).filter(Boolean).sort((a,b)=>Date.parse(b.issuedAt)-Date.parse(a.issuedAt)||b.loanId-a.loanId);
}
function summarizeLoans(rows){
  return {loans:rows.length,active:rows.filter(row=>row.status!=='returned').length,returned:rows.filter(row=>row.status==='returned').length,overdue:rows.filter(row=>row.status==='overdue').length};
}
export function createReport(data,query={},now=Date.now()){
  const type=query.type??'inventory';
  if(!['inventory','loans','overdue','popular'].includes(type))throw new HttpError(400,'Невідомий тип звіту.');
  const generatedAt=new Date(now).toISOString();
  if(type==='inventory'){
    const categoryId=query.categoryId==null||query.categoryId===''?null:Number(query.categoryId);
    const category=data.categories.find(item=>item.id===categoryId);
    if(categoryId!==null&&(!Number.isSafeInteger(categoryId)||!category))throw new HttpError(400,'Категорію не знайдено.');
    return {type,generatedAt,filters:{categoryId,category:category?.name??'Усі категорії'},...inventoryReport(data,categoryId)};
  }
  let rows=loanRows(data,now);
  if(type==='overdue'){
    rows=rows.filter(row=>row.status==='overdue').sort((a,b)=>Date.parse(a.dueAt)-Date.parse(b.dueAt));
    return {type,generatedAt,filters:{},rows,summary:{overdue:rows.length,readers:new Set(rows.map(row=>row.readerId)).size,maxDays:rows.reduce((m,row)=>Math.max(m,row.overdueDays),0)}};
  }
  const from=dateInput(query.from,'від');
  const to=dateInput(query.to,'до');
  if(from&&to&&from>to)throw new HttpError(400,'Дата початку не може бути пізнішою за дату завершення.');
  rows=rows.filter(row=>{const date=dayKey(row.issuedAt);return (!from||date>=from)&&(!to||date<=to);});
  if(type==='loans'){
    const status=query.status??'all';
    if(!['all','issued','overdue','returned'].includes(status))throw new HttpError(400,'Некоректний статус видачі.');
    rows=rows.filter(row=>status==='all'||row.status===status);
    return {type,generatedAt,filters:{from,to,status},rows,summary:summarizeLoans(rows)};
  }
  const entries=new Map();
  for(const row of rows){
    if(row.bookId==null)continue;
    let entry=entries.get(row.bookId);
    if(!entry){
      const book=data.books.find(book=>book.id===row.bookId);
      const category=data.categories.find(item=>item.id===book?.categoryId);
      entry={bookId:row.bookId,title:row.title,category:category?.name??'Без категорії',archived:row.archived,issues:0,returned:0,active:0};
      entries.set(row.bookId,entry);
    }
    entry.issues++;
    entry[row.status==='returned'?'returned':'active']++;
  }
  const ranked=[...entries.values()].sort((a,b)=>b.issues-a.issues||compareTitle(a,b)).map((item,index)=>({...item,rank:index+1}));
  return {type,generatedAt,filters:{from,to},rows:ranked,summary:{books:ranked.length,loans:ranked.reduce((n,row)=>n+row.issues,0),maxIssues:ranked[0]?.issues??0}};
}
