import { HttpError } from './auth.js';

const openReservations=new Set(['pending','confirmed']);
export const LOAN_DAYS=14;
const nextId=items=>Math.max(0,...items.map(item=>item.id))+1;
const activeLoan=loan=>!loan.returnedAt;

/** One copy is unavailable if it has an open reservation or an active loan. */
export function getUnavailableCopyIds(data){
  const activeReservationIds=new Set(data.loans.filter(activeLoan).map(loan=>loan.reservationId));
  return new Set(data.reservations.filter(item=>openReservations.has(item.status)||activeReservationIds.has(item.id)).map(item=>item.copyId));
}

export function loanStatus(loan,now=Date.now()){
  if(loan.returnedAt)return 'returned';
  return new Date(loan.dueAt).getTime()<now?'overdue':'issued';
}

export function reservationView(data,reservation,now=Date.now()){
  const copy=data.copies.find(item=>item.id===reservation.copyId);
  const book=data.books.find(item=>item.id===copy?.bookId);
  const user=data.users.find(item=>item.id===reservation.userId);
  const loan=data.loans.find(item=>item.reservationId===reservation.id);
  const displayStatus=loan?loanStatus(loan,now):reservation.status;
  return {
    ...reservation,
    displayStatus,
    book:book?{id:book.id,title:book.title,cover:book.cover,archivedAt:book.archivedAt}:null,
    copy:copy?{id:copy.id,inventoryNumber:copy.inventoryNumber}:null,
    reader:user?{id:user.id,fullName:user.fullName,email:user.email}:null,
    loan:loan?{...loan,status:loanStatus(loan,now)}:null
  };
}

export function getReservations(data,userId=null){
  return data.reservations.filter(item=>userId===null||item.userId===userId)
    .sort((a,b)=>b.id-a.id).map(item=>reservationView(data,item));
}

/** Must run in createStore.update() to select a free copy atomically. */
export function reserveBook(data,userId,bookId,now=new Date()){
  if(!Number.isSafeInteger(bookId)||bookId<1)throw new HttpError(400,'Некоректний ідентифікатор книги.');
  if(!data.books.some(book=>book.id===bookId&&!book.archivedAt))throw new HttpError(404,'Книгу не знайдено.');
  const copies=data.copies.filter(copy=>copy.bookId===bookId&&!copy.retiredAt);
  const copyIds=new Set(copies.map(copy=>copy.id));
  const unavailable=getUnavailableCopyIds(data);
  const alreadyReserved=data.reservations.some(item=>item.userId===userId&&copyIds.has(item.copyId)&&
    (openReservations.has(item.status)||data.loans.some(loan=>loan.reservationId===item.id&&activeLoan(loan))));
  if(alreadyReserved)throw new HttpError(409,'У вас уже є активне бронювання або виданий примірник цієї книги.');
  const copy=copies.find(copy=>!unavailable.has(copy.id));
  if(!copy)throw new HttpError(409,'Наразі немає вільних примірників цієї книги.');
  const reservation={id:nextId(data.reservations),userId,copyId:copy.id,createdAt:now.toISOString(),updatedAt:now.toISOString(),status:'pending'};
  data.reservations.push(reservation);
  return reservationView(data,reservation);
}
function findReservation(data,reservationId){
  const item=data.reservations.find(item=>item.id===reservationId);
  if(!item)throw new HttpError(404,'Бронювання не знайдено.');
  return item;
}

export function cancelReservation(data,userId,reservationId,now=new Date()){
  const item=findReservation(data,reservationId);
  if(item.userId!==userId)throw new HttpError(404,'Бронювання не знайдено.');
  if(!openReservations.has(item.status))throw new HttpError(409,'Це бронювання вже не можна скасувати.');
  item.status='cancelled';
  item.updatedAt=now.toISOString();
  return reservationView(data,item);
}

export function processReservation(data,reservationId,action,now=new Date()){
  const reservation=findReservation(data,reservationId);
  const loan=data.loans.find(item=>item.reservationId===reservation.id);
  const stamp=now.toISOString();
  if(action==='confirm'){
    if(reservation.status!=='pending')throw new HttpError(409,'Підтвердити можна лише нову заявку.');
    reservation.status='confirmed';
  }else if(action==='reject'){
    if(reservation.status!=='pending')throw new HttpError(409,'Відхилити можна лише нову заявку.');
    reservation.status='rejected';
  }else if(action==='issue'){
    if(reservation.status!=='confirmed'||loan)throw new HttpError(409,'Спочатку підтвердьте заявку. Книгу не можна видати повторно.');
    const copy=data.copies.find(item=>item.id===reservation.copyId);
    if(!copy)throw new HttpError(409,'Примірник відсутній.');
    data.loans.push({
      id:nextId(data.loans),reservationId:reservation.id,issuedAt:stamp,
      dueAt:new Date(now.getTime()+LOAN_DAYS*24*60*60*1000).toISOString(),returnedAt:null
    });
    reservation.status='fulfilled';
  }else if(action==='return'){
    if(reservation.status!=='fulfilled'||!loan||loan.returnedAt)throw new HttpError(409,'Книгу не видано або її вже повернуто.');
    loan.returnedAt=stamp;
  }else{
    throw new HttpError(400,'Невідома операція.');
  }
  reservation.updatedAt=stamp;
  return reservationView(data,reservation,now.getTime());
}
