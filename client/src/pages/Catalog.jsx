import { useMemo,useState } from 'react';
import { useApi } from '../api.js';
import BookGrid from '../components/BookGrid.jsx';
import Notice from '../components/Notice.jsx';
export default function Catalog() {
  const books=useApi('/api/books');
  const categories=useApi('/api/categories');
  const [query,setQuery]=useState('');
  const [category,setCategory]=useState('');
  const [sort,setSort]=useState('title');
  const [available,setAvailable]=useState(false);
  const filtered=useMemo(()=>{
    const needle=query.trim().toLocaleLowerCase('uk');
    return (books.data??[]).filter(book=>
      (!category||String(book.categoryId)===category)&&
      (!available||book.availableCopies>0)&&
      (!needle||[book.title,...book.authors,book.category,book.isbn].join(' ').toLocaleLowerCase('uk').includes(needle))
    ).sort((a,b)=>sort==='year'?b.year-a.year:a.title.localeCompare(b.title,'uk'));
  },[books.data,query,category,available,sort]);
  return <section className="container page-space">
    <h1>Каталог книг</h1>
    <p className="subtle">Шукайте за назвою, автором, ISBN або категорією видання.</p>
    <div className="filter-panel row g-3 align-items-end">
      <div className="col-md-5"><label htmlFor="search" className="form-label">Пошук</label><input className="form-control" id="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Назва, автор або ISBN"/></div>
      <div className="col-md-4"><label htmlFor="category" className="form-label">Категорія</label><select disabled={categories.loading||!!categories.error} className="form-select" id="category" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Усі категорії</option>{categories.data?.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></div>
      <div className="col-md-3"><label htmlFor="sort" className="form-label">Сортування</label><select className="form-select" id="sort" value={sort} onChange={e=>setSort(e.target.value)}><option value="title">За назвою</option><option value="year">За роком видання</option></select></div>
      <div className="col-12"><div className="form-check"><input id="available" className="form-check-input" type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/><label className="form-check-label" htmlFor="available">Тільки доступні книги</label></div></div>
    </div>
    <Notice loading={books.loading} error={books.error||categories.error}/>
    {books.data&&<><p className="result-count">Знайдено книг: {filtered.length}</p>{filtered.length?<BookGrid books={filtered}/>:<div className="notice">За цими параметрами книг не знайдено. <button className="btn btn-link" onClick={()=>{setQuery('');setCategory('');setAvailable(false);}}>Скинути фільтри</button></div>}</>}
  </section>;
}
