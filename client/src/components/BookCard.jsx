import { useState } from 'react';
import { Link } from 'react-router-dom';

export function BookCover({book}) {
  const [failed,setFailed]=useState(null);
  const hasCover=Boolean((book.cover?.startsWith('/covers/')||book.cover?.startsWith('/api/covers/'))&&failed!==book.cover);
  if (hasCover) return <div className="book-cover photo-cover">
    <img src={book.cover} alt={`Обкладинка книги ${book.title}`} onError={()=>setFailed(book.cover)} />
  </div>;
  return <div className={'book-cover cover-teal'+(book.title.length>28?' cover-long':'')} aria-hidden="true">
    <div className="cover-category">{book.category}</div>
    <div className="cover-title">{book.title}</div>
    <div className="cover-author">{book.authors.join(' · ')}</div>
  </div>;
}
export function Availability({book}) {
  return <span className={'availability '+(book.availableCopies ? 'available' : 'unavailable')}>
    {book.availableCopies ? 'Доступно: '+book.availableCopies+' з '+book.totalCopies : 'Наразі недоступно'}
  </span>;
}
export default function BookCard({book}) {
  return <article className="book-card h-100">
    <Link to={'/catalog/'+book.id} className="cover-link" aria-label={'Переглянути книгу: '+book.title}><BookCover book={book}/></Link>
    <div className="book-meta">
      <p className="book-category">{book.category}</p>
      <h3><Link to={'/catalog/'+book.id}>{book.title}</Link></h3>
      <p className="book-author">{book.authors.join(', ')} · {book.year}</p>
      <Availability book={book}/>
    </div>
  </article>;
}
