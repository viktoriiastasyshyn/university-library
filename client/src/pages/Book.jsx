import { useState } from 'react';
import { Link,useParams,useLocation } from 'react-router-dom';
import { useApi } from '../api.js';
import { request,useAuth } from '../auth.jsx';
import { BookCover, Availability } from '../components/BookCard.jsx';
import Notice from '../components/Notice.jsx';

export default function Book() {
  const {id}=useParams();
  const location=useLocation();
  const {user,loading:authLoading}=useAuth();
  const {data:book,error,loading,refresh}=useApi('/api/books/'+encodeURIComponent(id));
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [actionError,setActionError]=useState('');
  async function reserve(){
    setBusy(true);setMessage('');setActionError('');
    try{
      await request('/api/reservations',{method:'POST',body:JSON.stringify({bookId:book.id})});
      setMessage('Книгу заброньовано. Очікуйте підтвердження бібліотекаря.');refresh();
    }catch(error){setActionError(error.message);refresh();}
    finally{setBusy(false);}
  }
  return <section className="container page-space">
    <Link className="back-link" to="/catalog">← До каталогу</Link>
    <Notice loading={loading} error={error}/>
    {book&&<div className="row g-5 mt-2 detail">
      <div className="col-md-4"><BookCover book={book}/></div>
      <div className="col-md-8">
        <p className="book-category">{book.category}</p><h1>{book.title}</h1>
        <p className="detail-author">{book.authors.join(', ')}</p>
        <Availability book={book}/>
        {!authLoading&&user?.role!=='librarian'&&<div className="booking-panel mt-3">
          {!user&&book.availableCopies>0&&<Link to="/login" state={{from:location.pathname}} className="btn btn-primary-library">Увійти для бронювання</Link>}
          {user?.role==='reader'&&<button type="button" className="btn btn-primary-library" disabled={busy||book.availableCopies===0||Boolean(message)} onClick={reserve}>{message?'Бронювання створено':busy?'Зачекайте…':book.availableCopies===0?'Немає вільних примірників':'Забронювати книгу'}</button>}
          {message&&<div className="booking-feedback" role="status"><p>{message}</p><Link to="/account">Мої бронювання</Link></div>}
          {actionError&&<p className="notice error mt-3 mb-0" role="alert">{actionError}</p>}
        </div>}
        <p className="detail-description">{book.description}</p>
        <dl className="detail-data">
          <dt>Рік видання</dt><dd>{book.year}</dd>
          <dt>Видавництво</dt><dd>{book.publisher}</dd>
          <dt>ISBN</dt><dd>{book.isbn||"Не зазначено"}</dd>
          <dt>Мова</dt><dd>{book.language}</dd>
          <dt>Примірників</dt><dd>{book.availableCopies} доступно з {book.totalCopies}</dd>
        </dl>
        {book.sourceUrl&&<a className="source-link" href={book.sourceUrl} target="_blank" rel="noreferrer">Інформація про видання</a>}
      </div>
    </div>}
  </section>;
}
