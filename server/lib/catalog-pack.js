import { createBook } from './inventory.js';

const compactISBN=value=>(value??'').replace(/[\s-]/g,'').toUpperCase();
const normalized=value=>value.trim().toLocaleLowerCase('uk');

// Packs are imported once. IDs are assigned from the current local data, rather
// than from the seed, to preserve all reader accounts, books and circulation history.
export function applyCatalogPack(data,pack){
  const applied=data.appliedCatalogPacks??[];
  if(applied.includes(pack.id))return {added:0,skipped:pack.books.length,alreadyApplied:true};
  let added=0,skipped=0;
  for(const entry of pack.books){
    const isbn=compactISBN(entry.isbn);
    const duplicate=data.books.some(book=>
      (isbn&&compactISBN(book.isbn)===isbn)||
      (normalized(book.title)===normalized(entry.title)&&(!book.isbn||!entry.isbn)&&
        data.bookAuthors.filter(link=>link.bookId===book.id).some(link=>
          data.authors.some(author=>author.id===link.authorId&&entry.authors.some(name=>normalized(name)===normalized(author.fullName))))));
    if(duplicate){skipped++;continue;}
    const created=createBook(data,{...entry,authorText:entry.authors.join('; ')});
    const book=data.books.find(book=>book.id===created.id);
    book.cover=entry.cover;
    added++;
  }
  data.appliedCatalogPacks=[...applied,pack.id];
  return {added,skipped,alreadyApplied:false};
}
