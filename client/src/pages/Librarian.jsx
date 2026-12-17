import { useMemo,useState } from 'react';
import { Link,useSearchParams } from 'react-router-dom';
import { useApi } from '../api.js';
import { request,useAuth } from '../auth.jsx';
import Notice from '../components/Notice.jsx';
import ReservationList from '../components/ReservationList.jsx';

const actionFeedback={confirm:'Заявку підтверджено.',reject:'Заявку відхилено.',issue:'Видачу книги зафіксовано. Термін повернення — 14 днів.',return:'Повернення зафіксовано. Примірник знову доступний.'};
export default function Librarian(){
  const {user}=useAuth();
  const [params,setParams]=useSearchParams();
  const readerFilter=params.get('reader')??'';
  const overview=useApi('/api/librarian/overview');
  const reservations=useApi('/api/librarian/reservations');
  const data=overview.data;
  const [filter,setFilter]=useState('');
  const [query,setQuery]=useState('');
  const [busyId,setBusyId]=useState(null);
  const [feedback,setFeedback]=useState('');
  const [actionError,setActionError]=useState('');
  function refresh(){overview.refresh();reservations.refresh();}
  async function perform(id,action){
    setBusyId(id);setFeedback('');setActionError('');
    try{
      await request('/api/librarian/reservations/'+id+'/'+action,{method:'POST',body:'{}'});
      setFeedback(actionFeedback[action]||'Дані оновлено.');refresh();
    }catch(error){setActionError(error.message);refresh();}
    finally{setBusyId(null);}
  }
  const filtered=useMemo(()=>{
    const needle=query.trim().toLocaleLowerCase('uk');
    return (reservations.data??[]).filter(item=>{
      const statusMatches=!filter||(filter==='closed'?['cancelled','rejected'].includes(item.displayStatus):item.displayStatus===filter);
      const content=[item.book?.title,item.reader?.fullName,item.reader?.email,item.copy?.inventoryNumber,String(item.id)].filter(Boolean).join(' ').toLocaleLowerCase('uk');
      return statusMatches&&(!readerFilter||String(item.userId)===readerFilter)&&(!needle||content.includes(needle));
    });
  },[reservations.data,filter,query,readerFilter]);
  const metrics=data?[
    ['Книг у каталозі',data.books],
    ['Примірників',data.copies],
    ['Доступних примірників',data.availableCopies],
    ['Зареєстрованих читачів',data.readers],
    ['Очікують підтвердження',data.pendingReservations],
    ['Підтверджено бронювань',data.confirmedReservations],
    ['Книг на руках',data.activeLoans],
    ['Прострочених видач',data.overdueLoans]
  ]:[];
  return <section className="container page-space">
    <div className="section-head"><div><h1>Панель бібліотекаря</h1><p>Вітаємо, {user.fullName}.</p></div><Link className="btn btn-outline-library" to="/catalog">Переглянути каталог</Link></div>
    <div className="librarian-links"><Link to="/librarian/catalog"><span>Каталог</span><small>Видання та примірники</small><span aria-hidden="true" className="librarian-arrow">→</span></Link><Link to="/librarian/readers"><span>Читачі</span><small>Облікові записи та історія</small><span aria-hidden="true" className="librarian-arrow">→</span></Link><Link to="/librarian/reports"><span>Звіти</span><small>Облік та статистика</small><span aria-hidden="true" className="librarian-arrow">→</span></Link></div>
    <Notice loading={overview.loading} error={overview.error}/>
    {data&&<div className="row g-3 mt-3">
      {metrics.map(([label,value])=><div className="col-6 col-lg-3" key={label}><article className="metric-card"><p>{label}</p><strong>{value}</strong></article></div>)}
    </div>}
    <section className="management-section" id="reservations">
      <div className="section-head"><div><h2>Бронювання та видача книг</h2><p>Опрацьовуйте заявки читачів і фіксуйте рух примірників.</p></div><button type="button" className="btn btn-outline-library" onClick={refresh} disabled={busyId!=null||reservations.loading}>Оновити</button></div>
      {readerFilter&&<div className="reader-filter-note"><span>Заявки читача № {readerFilter.padStart(5,'0')}</span><button className="btn btn-outline-library btn-sm" type="button" onClick={()=>setParams({})}>Усі читачі</button></div>}
      <div className="row g-3 management-filters">
        <div className="col-md-7"><label className="form-label" htmlFor="reservation-search">Пошук заявки</label><input id="reservation-search" className="form-control" placeholder="Книга, ім’я читача або інвентарний номер" value={query} onChange={event=>setQuery(event.target.value)}/></div>
        <div className="col-md-5"><label className="form-label" htmlFor="reservation-filter">Статус</label><select id="reservation-filter" className="form-select" value={filter} onChange={event=>setFilter(event.target.value)}>
          <option value="">Усі заявки</option><option value="pending">Очікують підтвердження</option><option value="confirmed">Підтверджені</option><option value="issued">На руках</option><option value="overdue">Прострочені</option><option value="returned">Повернені</option><option value="closed">Скасовані та відхилені</option>
        </select></div>
      </div>
      {feedback&&<p className="booking-feedback mt-3" role="status">{feedback}</p>}
      {actionError&&<p className="notice error mt-3" role="alert">{actionError}</p>}
      <Notice loading={reservations.loading} error={reservations.error}/>
      {reservations.data&&<><p className="result-count mt-3">Заявок: {filtered.length}</p><ReservationList items={filtered} mode="librarian" busyId={busyId} onAction={perform}/></>}
    </section>
  </section>;
}
