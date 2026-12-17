import { Link } from 'react-router-dom';
import { useApi } from '../api.js';
import BookGrid from '../components/BookGrid.jsx';
import { BookCover } from '../components/BookCard.jsx';
import Notice from '../components/Notice.jsx';
export default function Home() {
  const {data:books,loading,error}=useApi('/api/books');
  const featured=[];
  const categories=new Set();
  for(const book of [...(books??[])].reverse()){
    if(!categories.has(book.categoryId)){featured.push(book);categories.add(book.categoryId);}
    if(featured.length>=6)break;
  }
  for(const book of books??[]){if(featured.length>=6)break;if(!featured.some(item=>item.id===book.id))featured.push(book);}
  return <>
    <section className="hero">
      <div className="container hero-layout">
        <div>
          <p className="eyebrow">Електронний каталог університету</p>
          <h1>Світ знань у ваших руках.</h1>
          <p className="hero-text">Навчальна література, підручники та посібники в єдиному каталозі. Знайдіть потрібне видання та перевірте його наявність у бібліотеці.</p>
          <Link className="btn btn-library" to="/catalog">Перейти до каталогу <span aria-hidden="true">→</span></Link>
        </div>
        {books?.length>0&&<div className="hero-display" aria-hidden="true">
          {[books[4],books[1],books[0]].filter(Boolean).map((book,i)=><div className={'hero-book hero-book-'+i} key={book.id}><BookCover book={book}/></div>)}
        </div>}
      </div>
    </section>
    <section className="container page-space">
      <div className="section-head"><div><h2>Книги в каталозі</h2><p>Оберіть видання, щоб дізнатися більше.</p></div><Link to="/catalog">Усі книги →</Link></div>
      <Notice loading={loading} error={error}/>
      {books&&<BookGrid books={featured}/>}
    </section>
  </>;
}
