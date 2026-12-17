import BookCard from './BookCard.jsx';
export default function BookGrid({books}) {
  return <div className="row g-4">
    {books.map(book=><div className="col-12 col-sm-6 col-lg-4" key={book.id}><BookCard book={book}/></div>)}
  </div>;
}
