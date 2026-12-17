import { useMemo,useState } from 'react';
import { Link,useLocation } from 'react-router-dom';
import { useApi } from '../api.js';
import { request } from '../auth.jsx';
import { BookCover,Availability } from '../components/BookCard.jsx';
import Notice from '../components/Notice.jsx';

export default function ManageCatalog(){
  const books=useApi('/api/librarian/books');
  const location=useLocation();
  const [query,setQuery]=useState('');
  const [showArchive,setShowArchive]=useState(false);
  const [busy,setBusy]=useState(null);
  const [confirm,setConfirm]=useState(null);
  const [feedback,setFeedback]=useState(location.state?.feedback??'');
  const [error,setError]=useState('');
  const filtered=useMemo(()=>{
    const term=query.trim().toLocaleLowerCase('uk');
    return (books.data??[]).filter(book=>Boolean(book.archivedAt)===showArchive&&
      [book.title,...book.authors,book.isbn,book.category].join(' ').toLocaleLowerCase('uk').includes(term))
      .sort((a,b)=>a.title.localeCompare(b.title,'uk'));
  },[books.data,query,showArchive]);

  async function change(book,restore=false){
    setBusy(book.id);setError('');setFeedback('');
    try{
      await request('/api/librarian/books/'+book.id+(restore?'/restore':''),restore?{method:'POST',body:'{}'}:{method:'DELETE'});
      setConfirm(null);setFeedback(restore?'Книгу відновлено в каталозі.':'Книгу вилучено з каталогу та перенесено до архіву.');books.refresh();
    }catch(error){setConfirm(null);setError(error.message);books.refresh();}
    finally{setBusy(null);}
  }

  return <section className="container page-space">
    <Link className="back-link" to="/librarian">← Панель бібліотекаря</Link>
    <div className="section-head mt-3">
      <div><h1>Управління каталогом</h1><p>Додавайте видання та ведіть облік бібліотечного фонду.</p></div>
      <Link to="/librarian/catalog/new" className="btn btn-primary-library">+ Додати книгу</Link>
    </div>
    <div className="management-filters row g-3 align-items-end">
      <div className="col-md-8"><label className="form-label" htmlFor="book-search">Пошук книги</label><input id="book-search" className="form-control" placeholder="Назва, автор, ISBN або категорія" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      <div className="col-md-4"><label className="form-label" htmlFor="book-archive">Стан каталогу</label><select id="book-archive" className="form-select" value={showArchive?'archive':'active'} onChange={e=>{setShowArchive(e.target.value==='archive');setConfirm(null);}}><option value="active">Книги в каталозі</option><option value="archive">Архів книг</option></select></div>
    </div>
    {feedback&&<p role="status" className="booking-feedback">{feedback}</p>}
    {error&&<p role="alert" className="notice error mt-3">{error}</p>}
    <Notice loading={books.loading} error={books.error}/>
    {books.data&&<><p className="result-count mt-3">Знайдено книг: {filtered.length}</p>
      {!filtered.length&&<div className="empty-panel">{showArchive?'В архіві немає книг за цими параметрами.':'За цими параметрами книг не знайдено.'}</div>}
      <div className="inventory-list">
        {filtered.map(book=><article className="inventory-item" key={book.id}>
          <div className="inventory-cover"><BookCover book={book}/></div>
          <div className="inventory-meta"><p className="book-category">{book.category}</p><h3>{book.archivedAt?book.title:<Link to={'/catalog/'+book.id}>{book.title}</Link>}</h3><p>{book.authors.join(', ')} · {book.year}</p>{book.isbn&&<p className="inventory-isbn">ISBN {book.isbn}</p>}</div>
          <div className="inventory-stock">{book.archivedAt?<span className="reservation-status status-closed">В архіві</span>:<><Availability book={book}/><small>Усього: {book.totalCopies}</small></>}</div>
          <div className="inventory-actions">
            {book.archivedAt?<button type="button" className="btn btn-outline-library" disabled={busy!==null} onClick={()=>change(book,true)}>Відновити</button>:<>
              <Link to={'/librarian/catalog/'+book.id+'/edit'} className="btn btn-outline-library">Редагувати</Link>
              <button type="button" className="btn btn-outline-danger" disabled={busy!==null} onClick={()=>{setConfirm(book.id);setError('');setFeedback('');}}>Видалити</button>
            </>}
          </div>
          {confirm===book.id&&<div className="inventory-confirm"><p>Вилучити це видання з каталогу? Книгу буде перенесено до архіву; історія бронювань залишиться.</p><div className="d-flex gap-2 flex-wrap"><button type="button" className="btn btn-danger" disabled={busy!==null} onClick={()=>change(book)}>{busy===book.id?'Зачекайте…':'Так, вилучити'}</button><button type="button" className="btn btn-outline-library" disabled={busy!==null} onClick={()=>setConfirm(null)}>Скасувати</button></div></div>}
        </article>)}
      </div>
    </>}
  </section>;
}
