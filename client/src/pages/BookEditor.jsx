import { useRef,useState } from 'react';
import { Link,useNavigate,useParams } from 'react-router-dom';
import { useApi } from '../api.js';
import { request } from '../auth.jsx';
import Notice from '../components/Notice.jsx';

const blank={title:'',authorText:'',category:'',year:String(new Date().getFullYear()),isbn:'',publisher:'',language:'Українська',description:'',sourceUrl:'',coverSourceUrl:'',totalCopies:'1'};
const loadForm=book=>book?{title:book.title,authorText:book.authors.join('; '),category:book.category,year:String(book.year),isbn:book.isbn??'',publisher:book.publisher??'',language:book.language??'',description:book.description??'',sourceUrl:book.sourceUrl??'',coverSourceUrl:book.coverSourceUrl??'',totalCopies:String(book.totalCopies)}:blank;

async function prepareCover(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Оберіть зображення у форматі JPG, PNG або WebP.');
  if(file.size>12*1024*1024)throw new Error('Файл має бути меншим за 12 МБ.');
  const objectUrl=URL.createObjectURL(file);
  try{
    const image=new Image();
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('Не вдалося прочитати зображення.'));image.src=objectUrl;});
    const scale=Math.min(1,900/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.88,.75,.6,.45]){
      const data=canvas.toDataURL('image/jpeg',quality);
      if(data.length<=400000)return data;
    }
    throw new Error('Не вдалося зменшити розмір обкладинки. Оберіть менше зображення.');
  }finally{URL.revokeObjectURL(objectUrl);}
}

function Editor({book,categories}){
  const [values,setValues]=useState(()=>loadForm(book));
  const [coverImage,setCoverImage]=useState(undefined);
  const [busy,setBusy]=useState(false);
  const [imageBusy,setImageBusy]=useState(false);
  const [error,setError]=useState('');
  const fileRef=useRef(null);
  const navigate=useNavigate();
  const cover=coverImage===undefined?book?.cover:coverImage;
  const change=e=>setValues(old=>({...old,[e.target.name]:e.target.value}));
  async function chooseImage(e){
    const file=e.target.files?.[0];
    if(!file)return;
    setImageBusy(true);setError('');
    try{setCoverImage(await prepareCover(file));}
    catch(error){setError(error.message);e.target.value='';}
    finally{setImageBusy(false);}
  }
  async function save(e){
    e.preventDefault();setBusy(true);setError('');
    try{
      const body={...values,year:Number(values.year),totalCopies:Number(values.totalCopies),...(coverImage===undefined?{}:{coverImage})};
      await request('/api/librarian/books'+(book?'/'+book.id:''),{method:book?'PUT':'POST',body:JSON.stringify(body)});
      navigate('/librarian/catalog',{state:{feedback:book?'Зміни збережено.':'Книгу додано до каталогу.'},replace:true});
    }catch(error){setError(error.message);document.getElementById('editor-feedback')?.scrollIntoView({block:'center'});}
    finally{setBusy(false);}
  }
  const input=(name,label,props={})=><div><label className="form-label" htmlFor={'edit-'+name}>{label}</label><input className="form-control" id={'edit-'+name} name={name} value={values[name]} onChange={change} {...props}/></div>;
  const held=book?book.totalCopies-book.availableCopies:0;
  return <form className="editor-card" onSubmit={save}>
    <fieldset disabled={busy||imageBusy}>
      <div className="editor-layout">
        <div className="editor-cover-panel">
          <div className="editor-cover-preview">{cover?<img src={cover} alt="Попередній перегляд обкладинки"/>:<div className="cover-empty"><span>Обкладинка книги</span><small>Зображення не вибрано</small></div>}</div>
          <label htmlFor="cover-file" className="form-label mt-3">Файл обкладинки</label>
          <input ref={fileRef} type="file" className="form-control" id="cover-file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage}/>
          <p className="form-text">JPG, PNG або WebP, до 12 МБ. Зображення стискається автоматично.</p>
          {cover&&<button type="button" className="btn btn-outline-library btn-sm" onClick={()=>{setCoverImage('');if(fileRef.current)fileRef.current.value='';}}>Прибрати обкладинку</button>}
          {imageBusy&&<p role="status" className="form-text">Обробка зображення…</p>}
        </div>
        <div className="editor-fields">
          <div className="editor-wide">{input('title','Назва книги',{required:true,maxLength:250})}</div>
          <div className="editor-wide">{input('authorText','Автори',{required:true,maxLength:500,placeholder:'Ім’я автора; Ім’я другого автора'})}<p className="form-text mb-0">Кількох авторів розділяйте крапкою з комою.</p></div>
          <div>{input('category','Категорія',{required:true,maxLength:100,list:'editor-categories'})}<datalist id="editor-categories">{categories.map(item=><option key={item.id} value={item.name}/>)}</datalist><p className="form-text mb-0">Оберіть наявну або введіть нову.</p></div>
          {input('year','Рік видання',{required:true,type:'number',min:1000,max:new Date().getFullYear()+1})}
          {input('isbn','ISBN (необов’язково)',{maxLength:30,placeholder:'978-...'})}
          {input('language','Мова',{required:true,maxLength:80})}
          <div className="editor-wide">{input('publisher','Видавництво',{required:true,maxLength:160})}</div>
          <div>{input('totalCopies','Кількість примірників',{required:true,type:'number',min:held,max:500})}{held>0&&<p className="form-text mb-0">Заброньовано або видано: {held}. Мінімум {held}.</p>}</div>
          <div className="editor-wide"><label htmlFor="edit-description" className="form-label">Опис видання</label><textarea id="edit-description" className="form-control" name="description" value={values.description} onChange={change} rows={4} maxLength={3000}/></div>
          <div className="editor-wide">{input('sourceUrl','Посилання на інформацію про видання (необов’язково)',{type:'url',maxLength:500,placeholder:'https://...'})}</div>
          <div className="editor-wide">{input('coverSourceUrl','Джерело обкладинки (необов’язково)',{type:'url',maxLength:500,placeholder:'https://...'})}</div>
        </div>
      </div>
      <div className="editor-footer" id="editor-feedback">{error&&<p role="alert" className="notice error">{error}</p>}<div className="d-flex flex-wrap gap-2 justify-content-end"><Link className="btn btn-outline-library" to="/librarian/catalog">Скасувати</Link><button type="submit" className="btn btn-primary-library" disabled={busy||imageBusy}>{busy?'Збереження…':book?'Зберегти зміни':'Додати книгу'}</button></div></div>
    </fieldset>
  </form>;
}

export default function BookEditor(){
  const {id}=useParams();
  const categories=useApi('/api/categories');
  const books=useApi('/api/librarian/books');
  const book=id?books.data?.find(item=>item.id===Number(id)):null;
  const ready=categories.data&&books.data;
  const missing=id&&ready&&(!book||book.archivedAt);
  return <section className="container page-space">
    <Link className="back-link" to="/librarian/catalog">← Управління каталогом</Link>
    <h1 className="mt-3 mb-3">{id?'Редагування книги':'Додавання книги'}</h1>
    <Notice loading={categories.loading||books.loading} error={categories.error||books.error}/>
    {missing&&<p className="notice error">Книгу не знайдено або вона в архіві.</p>}
    {ready&&!missing&&<Editor key={id??'new'} book={book} categories={categories.data}/>}
  </section>;
}
