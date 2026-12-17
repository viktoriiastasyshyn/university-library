import { Link } from 'react-router-dom';
import ReservationStatus,{formatDate} from './ReservationStatus.jsx';

export default function ReservationList({items,mode,busyId,onAction}){
  const librarian=mode==='librarian';
  const reader=mode==='reader';
  if(!items.length)return <div className="empty-panel"><p>{reader?'У вас поки немає бронювань. Перейдіть до каталогу, щоб обрати книгу.':'За вибраними параметрами заявок не знайдено.'}</p>{reader&&<Link className="btn btn-primary-library" to="/catalog">Перейти до каталогу</Link>}</div>;
  return <div className="reservation-list">
    {items.map(item=>{
      const busy=busyId===item.id;
      return <article className="reservation-item" key={item.id}>
        <div className="reservation-book">
          {item.book?.cover&&<img className="reservation-cover" src={item.book.cover} alt=""/>}
          <div className="reservation-book-info">
            <span className="reservation-number">Бронювання №{String(item.id).padStart(4,'0')}</span>
            <h3>{item.book?(item.book.archivedAt?item.book.title:<Link to={'/catalog/'+item.book.id}>{item.book.title}</Link>):'Книга відсутня'}</h3>
            <p>{item.copy?.inventoryNumber?'Примірник '+item.copy.inventoryNumber:''}</p>
            {librarian&&item.reader&&<div className="reservation-reader"><strong>{item.reader.fullName}</strong><span>{item.reader.email}</span></div>}
          </div>
        </div>
        <div className="reservation-dates">
          <ReservationStatus status={item.displayStatus}/>
          <span>Заброньовано: {formatDate(item.createdAt)}</span>
          {item.loan&&<><span>Видано: {formatDate(item.loan.issuedAt)}</span><span className={item.displayStatus==='overdue'?'overdue-date':''}>Повернути до: {formatDate(item.loan.dueAt)}</span>{item.loan.returnedAt&&<span>Повернено: {formatDate(item.loan.returnedAt)}</span>}</>}
        </div>
        <div className="reservation-actions">
          {librarian&&item.status==='pending'&&<>
            <button type="button" disabled={busyId!=null} className="btn btn-primary-library" onClick={()=>onAction(item.id,'confirm')}>{busy?'Зачекайте…':'Підтвердити'}</button>
            <button type="button" disabled={busyId!=null} className="btn btn-outline-danger" onClick={()=>onAction(item.id,'reject')}>Відхилити</button>
          </>}
          {librarian&&item.status==='confirmed'&&<button type="button" disabled={busyId!=null} className="btn btn-primary-library" onClick={()=>onAction(item.id,'issue')}>{busy?'Зачекайте…':'Видати книгу'}</button>}
          {librarian&&item.loan&&!item.loan.returnedAt&&<button type="button" disabled={busyId!=null} className="btn btn-primary-library" onClick={()=>onAction(item.id,'return')}>{busy?'Зачекайте…':'Прийняти повернення'}</button>}
          {reader&&['pending','confirmed'].includes(item.status)&&<button type="button" disabled={busyId!=null} className="btn btn-outline-danger" onClick={()=>onAction(item.id,'cancel')}>{busy?'Зачекайте…':'Скасувати бронювання'}</button>}
        </div>
      </article>;
    })}
  </div>;
}
