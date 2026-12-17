import { getUnavailableCopyIds } from './reservations.js';

export function getCatalog(data,{includeArchived=false}={}) {
  const unavailable=getUnavailableCopyIds(data);

  return data.books.filter(book=>includeArchived||!book.archivedAt).map(book => {
    const {coverData,...publicBook}=book;
    const copies = data.copies.filter(copy => copy.bookId === book.id && !copy.retiredAt);
    const authors = data.bookAuthors.filter(link => link.bookId === book.id)
      .map(link => data.authors.find(author => author.id === link.authorId)?.fullName).filter(Boolean);
    return {
      ...publicBook,
      authors,
      category: data.categories.find(category => category.id === book.categoryId)?.name ?? 'Без категорії',
      totalCopies: copies.length,
      availableCopies: copies.filter(copy => !unavailable.has(copy.id)).length,
    };
  });
}
