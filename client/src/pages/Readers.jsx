import { useMemo,useState } from 'react';
import { Link,useParams } from 'react-router-dom';
import { useApi } from '../api.js';
import Notice from '../components/Notice.jsx';
import ReservationList from '../components/ReservationList.jsx';
import { formatDate } from '../components/ReservationStatus.jsx';
import { AcademicDetails,kindLabel } from '../components/AcademicProfile.jsx';

const readerNumber=id=>String(id).padStart(5,'0');
const initial=name=>name.split(/\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()).join('');
const readerMetrics=reader=>[
  ['Активних бронювань',reader.openReservations],
  ['Книг на руках',reader.activeLoans],
  ['Прострочених видач',reader.overdueLoans],
  ['Повернено книг',reader.returnedLoans]
];

export function Readers(){
  const readers=useApi('/api/librarian/readers');
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('all');
  const filtered=useMemo(()=>{
    const term=query.trim().toLocaleLowerCase('uk');
    return (readers.data??[]).filter(reader=>{
      const match=[reader.fullName,reader.email,readerNumber(reader.id),String(reader.id),kindLabel(reader.academicProfile?.kind),reader.academicProfile?.faculty,reader.academicProfile?.specialty,reader.academicProfile?.group].join(' ').toLocaleLowerCase('uk').includes(term);
      return match&&(filter==='all'||(filter==='active'&&reader.activeLoans>0)||(filter==='overdue'&&reader.overdueLoans>0)||(filter==='reserved'&&reader.openReservations>0));
    });
  },[readers.data,query,filter]);
  return <section className="container page-space">
    <Link className="back-link" to="/librarian">← Панель бібліотекаря</Link>
    <div className="section-head mt-3"><div><h1>Читачі бібліотеки</h1><p>Облікові записи, бронювання та історія користування фондом.</p></div><button className="btn btn-outline-library" type="button" onClick={readers.refresh} disabled={readers.loading}>Оновити</button></div>
    <div className="management-filters row g-3">
      <div className="col-md-8"><label className="form-label" htmlFor="reader-search">Пошук читача</label><input id="reader-search" className="form-control" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Ім’я, пошта, номер, факультет або група"/></div>
      <div className="col-md-4"><label className="form-label" htmlFor="reader-filter">Стан</label><select id="reader-filter" className="form-select" value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">Усі читачі</option><option value="reserved">Мають бронювання</option><option value="active">Мають книги на руках</option><option value="overdue">Мають прострочені книги</option></select></div>
    </div>
    <Notice loading={readers.loading} error={readers.error}/>
    {readers.data&&<><p className="result-count mt-3">Знайдено читачів: {filtered.length}</p>
      {filtered.length===0?<div className="empty-panel">За цими параметрами читачів не знайдено. Нові читачі з’являться після реєстрації.</div>:<div className="reader-list">
        {filtered.map(reader=><article className="reader-row" key={reader.id}>
          <div className="reader-identity"><span className="reader-avatar" aria-hidden="true">{initial(reader.fullName)}</span><div className="reader-meta"><h3><Link to={'/librarian/readers/'+reader.id}>{reader.fullName}</Link></h3><p>{reader.email}</p><small>Читач № {readerNumber(reader.id)} · {formatDate(reader.createdAt)}{reader.demo?' · Демо':''}</small>{reader.academicProfile?.kind&&<small className="academic-summary">{[kindLabel(reader.academicProfile.kind),reader.academicProfile.faculty,reader.academicProfile.group].filter(Boolean).join(' · ')}</small>}</div></div>
          <div className="reader-figures"><div><small>Бронювання</small><strong>{reader.openReservations}</strong></div><div><small>На руках</small><strong>{reader.activeLoans}</strong></div><div><small>Прострочено</small><strong className={reader.overdueLoans?'overdue-date':''}>{reader.overdueLoans}</strong></div></div>
          <Link to={'/librarian/readers/'+reader.id} className="btn btn-outline-library">Переглянути</Link>
        </article>)}
      </div>}
    </>}
  </section>;
}

export function ReaderDetail(){
  const {id}=useParams();
  const result=useApi('/api/librarian/readers/'+encodeURIComponent(id));
  const reader=result.data?.reader;
  const [filter,setFilter]=useState('all');
  const rows=(result.data?.reservations??[]).filter(row=>filter==='all'||(filter==='active'&&['pending','confirmed','issued','overdue'].includes(row.displayStatus))||row.displayStatus===filter);
  return <section className="container page-space">
    <Link className="back-link" to="/librarian/readers">← Читачі бібліотеки</Link>
    <div className="section-head mt-3"><div><h1>Картка читача</h1><p>Поточний стан та історія операцій.</p></div><button className="btn btn-outline-library" type="button" onClick={result.refresh} disabled={result.loading}>Оновити</button></div>
    <Notice loading={result.loading} error={result.error}/>
    {reader&&<>
      <div className="profile-card reader-profile">
        <div className="profile-head"><span className="profile-avatar" aria-hidden="true">{initial(reader.fullName)}</span><div><h2>{reader.fullName}</h2><span className="availability available">Читач</span>{reader.demo&&<span className="subtle ms-2">Демо-профіль</span>}</div></div>
        <dl className="detail-data profile-data mb-0"><dt>Номер читача</dt><dd>{readerNumber(reader.id)}</dd><dt>Електронна пошта</dt><dd>{reader.email}</dd><dt>Дата реєстрації</dt><dd>{formatDate(reader.createdAt)}</dd><dt>Усього бронювань</dt><dd>{reader.totalReservations}</dd><AcademicDetails profile={reader.academicProfile}/></dl>
      </div>
      <div className="row g-3 mt-3">{readerMetrics(reader).map(([label,value])=><div className="col-6 col-lg-3" key={label}><article className="metric-card"><p>{label}</p><strong>{value}</strong></article></div>)}</div>
      <section className="management-section">
        <div className="section-head"><div><h2>Історія бронювань та видач</h2><p>Заявки читача та дати повернення примірників.</p></div><Link className="btn btn-primary-library" to={'/librarian?reader='+reader.id}>Опрацювати заявки</Link></div>
        <div className="management-filters row g-3"><div className="col-md-5"><label htmlFor="reader-history-filter" className="form-label">Статус операції</label><select id="reader-history-filter" className="form-select" value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">Усі операції</option><option value="active">Активні операції</option><option value="overdue">Прострочені</option><option value="returned">Повернені</option><option value="cancelled">Скасовані</option><option value="rejected">Відхилені</option></select></div></div>
        <p className="result-count mt-3">Операцій: {rows.length}</p><ReservationList items={rows} mode="history"/>
      </section>
    </>}
  </section>;
}
