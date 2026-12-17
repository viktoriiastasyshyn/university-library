import { hashPassword } from './auth.js';
import { DEMO_PASSWORD } from './demo.js';
import { getCatalog } from './catalog.js';
import { reserveBook,processReservation,cancelReservation } from './reservations.js';

// Fictional people, academic records and circulation history, for the coursework only.
const roster=[
  ['Марія Ковальчук','mariia.kovalchuk','student','Факультет інформаційних технологій','Комп’ютерні науки',3,'КН-31'],
  ['Андрій Мельник','andrii.melnyk','student','Факультет економіки','Економіка',2,'ЕК-21'],
  ['Софія Кравець','sofiia.kravets','student','Гуманітарний факультет','Психологія',1,'ПС-12'],
  ['Дмитро Левченко','dmytro.levchenko','student','Факультет інформаційних технологій','Інженерія програмного забезпечення',4,'ІПЗ-41'],
  ['Олена Романюк','olena.romaniuk','teacher','Гуманітарний факультет','Українська філологія',null,''],
  ['Максим Бондар','maksym.bondar','student','Юридичний факультет','Право',2,'ПР-22'],
  ['Ірина Савчук','iryna.savchuk','student','Факультет менеджменту','Менеджмент',3,'МН-32'],
  ['Назар Гнатюк','nazar.hnatiuk','student','Факультет прикладних наук','Прикладна математика',1,'ПМ-11'],
  ['Анна Шевчук','anna.shevchuk','student','Факультет іноземних мов','Філологія',2,'ФЛ-21'],
  ['Олександр Климчук','oleksandr.klymchuk','teacher','Факультет економіки','Облік і оподаткування',null,''],
  ['Юлія Мороз','yuliia.moroz','staff','Навчально-методичний відділ','Організація навчального процесу',null,''],
  ['Богдан Ткаченко','bohdan.tkachenko','student','Факультет інформаційних технологій','Кібербезпека',5,'КБ-51']
];
export async function applyReaderShowcase(data,now=new Date()){
  if(data.readerShowcaseApplied==='named-readers-v1')return {alreadyApplied:true,added:0,migrated:0};
  const daysAgo=days=>new Date(now.getTime()-days*86400000);
  const newReaders=[];
  let nextId=Math.max(0,...data.users.map(u=>u.id))+1;
  let migrated=0;
  for(let i=0;i<roster.length;i++){
    const [fullName,handle,kind,faculty,specialty,course,group]=roster[i];
    const academicProfile={kind,faculty,specialty,course,group};
    const email=handle+'@example.test';
    const old=i<3&&data.demoScenarioApplied===true&&data.users.find(u=>u.role==='reader'&&u.email==='demo-reader-'+(i+1)+'@example.test'&&u.fullName==='Тестовий Читач '+(i+1));
    if(old){Object.assign(old,{fullName,academicProfile,demo:true});migrated++;continue;}
    if(data.users.some(u=>u.email.toLowerCase()===email))continue;
    newReaders.push({id:nextId++,fullName,email,role:'reader',academicProfile,demo:true,createdAt:daysAgo(100-i*3).toISOString()});
  }
  const hashes=await Promise.all(newReaders.map(()=>hashPassword(DEMO_PASSWORD)));
  newReaders.forEach((u,i)=>{u.passwordHash=hashes[i];data.users.push(u);});
  function make(user,offset,age,state){
    const available=getCatalog(data).filter(b=>b.availableCopies>0);
    const used=new Set(data.reservations.filter(r=>r.userId===user.id).map(r=>data.copies.find(c=>c.id===r.copyId)?.bookId));
    const choices=available.filter(b=>!used.has(b.id));
    if(!choices.length)return;
    const date=daysAgo(age);
    const row=reserveBook(data,user.id,choices[offset%choices.length].id,date);
    if(state==='pending')return;
    if(state==='cancelled'){cancelReservation(data,user.id,row.id,daysAgo(age-1));return;}
    if(state==='rejected'){processReservation(data,row.id,'reject',daysAgo(age-1));return;}
    processReservation(data,row.id,'confirm',date);
    if(state==='confirmed')return;
    processReservation(data,row.id,'issue',date);
    if(state==='returned')processReservation(data,row.id,'return',daysAgo(age-5));
  }
  // Start with completed history, then create a mix of current statuses.
  newReaders.forEach((u,i)=>make(u,i*3,49-i*2,'returned'));
  const states=['pending','confirmed','issued','overdue','cancelled','rejected','issued','returned','pending','overdue','returned','confirmed'];
  const ages={pending:1,confirmed:2,issued:4,overdue:21,cancelled:9,rejected:11,returned:25};
  newReaders.forEach((u,i)=>{const state=states[i%states.length];make(u,i*5+7,ages[state],state);});
  data.readerShowcaseApplied='named-readers-v1';
  return {alreadyApplied:false,added:newReaders.length,migrated};
}
