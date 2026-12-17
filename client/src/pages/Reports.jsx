import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../api.js';
import Notice from '../components/Notice.jsx';
import ReservationStatus,{STATUS_OPTIONS} from '../components/ReservationStatus.jsx';

const TYPES=[
  {id:'inventory',name:'Бібліотечний фонд',title:'Звіт про бібліотечний фонд'},
  {id:'loans',name:'Видача книг',title:'Звіт про видачу книг'},
  {id:'overdue',name:'Прострочення',title:'Звіт про прострочені повернення'},
  {id:'popular',name:'Популярність',title:'Звіт про популярність видань'}
];
const statusLabel=status=>STATUS_OPTIONS[status]?.text??'—';
const reportDate=value=>value?new Intl.DateTimeFormat('uk-UA',{timeZone:'Europe/Kyiv'}).format(new Date(value)):'—';
const inputDate=value=>value?value.split('-').reverse().join('.'):'';
const generated=value=>new Intl.DateTimeFormat('uk-UA',{timeZone:'Europe/Kyiv',dateStyle:'short',timeStyle:'short'}).format(new Date(value));
const readerNumber=id=>id==null?'—':String(id).padStart(5,'0');

function reportColumns(type){
  if(type==='inventory')return [
    ['title','Назва / автори',row=> <><strong>{row.title}</strong><small>{row.authors}</small></>,row=>row.title+' / '+row.authors],
    ['category','Категорія'],['totalCopies','Усього'],['availableCopies','Доступно'],['reservedCopies','Заброньовано'],['loanedCopies','На руках']
  ];
  if(type==='loans')return [
    ['loanId','№ видачі'],['title','Видання / примірник',row=><><strong>{row.title}</strong><small>{row.inventoryNumber}</small></>,row=>row.title+' / '+row.inventoryNumber],
    ['readerName','Читач',row=><>{row.readerName}<small>№ {readerNumber(row.readerId)}</small></>,row=>row.readerName+' № '+readerNumber(row.readerId)],
    ['issuedAt','Видано',row=>reportDate(row.issuedAt),row=>reportDate(row.issuedAt)],
    ['dueAt','Повернути до',row=>reportDate(row.dueAt),row=>reportDate(row.dueAt)],
    ['returnedAt','Повернено',row=>reportDate(row.returnedAt),row=>reportDate(row.returnedAt)],
    ['status','Статус',row=><ReservationStatus status={row.status}/>,row=>statusLabel(row.status)]
  ];
  if(type==='overdue')return [
    ['title','Видання / примірник',row=><><strong>{row.title}</strong><small>{row.inventoryNumber}</small></>,row=>row.title+' / '+row.inventoryNumber],
    ['readerName','Читач',row=><>{row.readerName}<small>№ {readerNumber(row.readerId)}</small></>,row=>row.readerName+' № '+readerNumber(row.readerId)],
    ['issuedAt','Видано',row=>reportDate(row.issuedAt),row=>reportDate(row.issuedAt)],
    ['dueAt','Повернути до',row=>reportDate(row.dueAt),row=>reportDate(row.dueAt)],
    ['overdueDays','Днів прострочення',row=><strong className="overdue-date">{row.overdueDays}</strong>,row=>row.overdueDays]
  ];
  return [
    ['rank','Місце'],['title','Назва видання',row=><strong>{row.title}{row.archived&&<small>Архівне видання</small>}</strong>,row=>row.title+(row.archived?' (архів)':'')],
    ['category','Категорія'],['issues','Видач'],['returned','Повернено'],['active','На руках']
  ];
}
function summaryFields(type,s){
  if(type==='inventory')return [['Видань',s.books],['Примірників',s.totalCopies],['Доступно',s.availableCopies],['Заброньовано',s.reservedCopies],['На руках',s.loanedCopies]];
  if(type==='loans')return [['Видач',s.loans],['На руках',s.active],['Повернено',s.returned],['Прострочено',s.overdue]];
  if(type==='overdue')return [['Прострочених примірників',s.overdue],['Читачів',s.readers],['Макс. днів прострочення',s.maxDays]];
  return [['Видань, які видавалися',s.books],['Загалом видач',s.loans],['Найбільше видач однієї книги',s.maxIssues]];
}
function filterDescription(data){
  const {filters,type}=data;
  if(type==='inventory')return 'Категорія: '+filters.category;
  if(type==='overdue')return 'Станом на '+generated(data.generatedAt)+' (Київ)';
  const period=filters.from&&filters.to?'Період видач: '+inputDate(filters.from)+' – '+inputDate(filters.to):filters.from?'Видано від '+inputDate(filters.from):filters.to?'Видано до '+inputDate(filters.to):'Період видач: за весь час';
  return period+(type==='loans'?'; стан: '+(filters.status==='all'?'усі':statusLabel(filters.status)):'');
}
function csvCell(value){
  let s=String(value??'');
  // Prevent spreadsheet programs from evaluating text provided by readers.
  if(/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
function downloadCsv(report,columns,title){
  const rows=[
    [title],
    ['Сформовано',generated(report.generatedAt)+' (Київ)'],
    [filterDescription(report)],
    ...summaryFields(report.type,report.summary),
    columns.map(column=>column[1]),
    ...report.rows.map(row=>columns.map(([key,label,render,exportValue])=>exportValue?exportValue(row):row[key]))
  ];
  const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
  const link=document.createElement('a');link.href=url;link.download='library-'+report.type+'-'+new Date(report.generatedAt).toISOString().slice(0,10)+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const emptyText={inventory:'За вибраною категорією видань немає.',loans:'За вибраними умовами видач не знайдено.',overdue:'Прострочених повернень немає.',popular:'За вибраний період книги ще не видавалися.'};

export default function Reports(){
  const [type,setType]=useState('inventory');
  const [category,setCategory]=useState('');
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [status,setStatus]=useState('all');
  const categories=useApi('/api/categories');
  const params=new URLSearchParams({type});
  if(type==='inventory'&&category)params.set('categoryId',category);
  if(type==='loans'||type==='popular'){
    if(from)params.set('from',from);
    if(to)params.set('to',to);
    if(type==='loans')params.set('status',status);
  }
  const report=useApi('/api/librarian/reports?'+params.toString());
  const data=report.data;
  const title=TYPES.find(item=>item.id===type).title;
  const columns=reportColumns(type);
  const dataMatches=data&&data.type===type&&(
    type==='inventory'?String(data.filters.categoryId??'')===category:
    type==='overdue'||(data.filters.from===from&&data.filters.to===to&&(type!=='loans'||data.filters.status===status))
  );
  const valid=!!dataMatches&&!report.loading&&!report.error;
  return <section className="container page-space reports-page">
    <div className="report-controls">
      <Link className="back-link" to="/librarian">← Панель бібліотекаря</Link>
      <div className="section-head mt-3"><div><h1>Звіти та статистика</h1><p>Формуйте звіти за даними бібліотечного фонду та видач.</p></div></div>
      <div className="report-types" role="group" aria-label="Тип звіту">{TYPES.map(item=><button key={item.id} type="button" className={'report-tab'+(type===item.id?' selected':'')} aria-pressed={type===item.id} onClick={()=>setType(item.id)}>{item.name}</button>)}</div>
      <div className="report-filter-panel">
        {type==='inventory'&&<div><label htmlFor="report-category" className="form-label">Категорія</label><select id="report-category" className="form-select" value={category} onChange={event=>setCategory(event.target.value)} disabled={!categories.data}><option value="">Усі категорії</option>{categories.data?.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></div>}
        {(type==='loans'||type==='popular')&&<>
          <div><label htmlFor="report-from" className="form-label">Дата видачі від</label><input id="report-from" type="date" className="form-control" value={from} max={to||undefined} onChange={event=>setFrom(event.target.value)}/></div>
          <div><label htmlFor="report-to" className="form-label">Дата видачі до</label><input id="report-to" type="date" className="form-control" value={to} min={from||undefined} onChange={event=>setTo(event.target.value)}/></div>
          {type==='loans'&&<div><label htmlFor="report-status" className="form-label">Стан видачі</label><select id="report-status" className="form-select" value={status} onChange={event=>setStatus(event.target.value)}><option value="all">Усі стани</option><option value="issued">На руках (без прострочення)</option><option value="overdue">Прострочено</option><option value="returned">Повернено</option></select></div>}
        </>}
        {type==='overdue'&&<p className="subtle">Показано неповернені примірники, строк повернення яких минув.</p>}
        <div className="report-filter-actions"><button className="btn btn-outline-library" type="button" onClick={report.refresh} disabled={report.loading}>Оновити</button>{(type==='loans'||type==='popular')&&<button className="btn btn-outline-library" type="button" onClick={()=>{setFrom('');setTo('');setStatus('all');}}>Скинути</button>}</div>
      </div>
      <div className="report-toolbar"><p className="result-count mb-0">{valid?'Записів: '+data.rows.length:''}</p><div className="d-flex flex-wrap gap-2"><button className="btn btn-outline-library" type="button" disabled={!valid} onClick={()=>downloadCsv(data,columns,title)}>Експорт CSV</button><button className="btn btn-primary-library" type="button" disabled={!valid} onClick={()=>window.print()}>Друк / PDF</button></div></div>
    </div>
    <Notice loading={report.loading} error={report.error||categories.error}/>
    {valid&&<article className="report-sheet" aria-label={title}>
      <header className="report-sheet-header"><p className="report-university">Університетська бібліотека</p><h2>{title}</h2><p>{filterDescription(data)}</p><p className="report-timestamp">Сформовано: {generated(data.generatedAt)} (Київ)</p></header>
      <div className="report-summary">{summaryFields(type,data.summary).map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      <div className="report-table-wrap"><table className="report-table"><thead><tr>{columns.map(([key,label])=><th scope="col" key={key}>{label}</th>)}</tr></thead><tbody>
        {data.rows.length===0?<tr><td colSpan={columns.length} className="report-empty">{emptyText[type]}</td></tr>:data.rows.map(row=><tr key={row.loanId??row.bookId}>{columns.map(([key,label,render])=><td key={key}>{render?render(row):row[key]}</td>)}</tr>)}
      </tbody></table></div>
      <p className="report-note">{type==='popular'?'Популярність визначено кількістю фактичних видач за вибраний період.':type==='overdue'?'Кількість днів прострочення округлено в більший бік від моменту завершення строку видачі.':type==='loans'?'Період фільтрується за датою видачі; стан зазначено на час формування звіту.':'Ураховано діючі видання й примірники. Архівні видання та вилучені примірники не включено.'}</p>
    </article>}
  </section>;
}
