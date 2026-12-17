import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getCatalog } from '../server/lib/catalog.js';
const data = JSON.parse(await readFile(new URL('../server/data/library.json', import.meta.url),'utf8'));

test('Каталог поєднує книжку, авторів, категорію і примірники', () => {
  const book = getCatalog(data).find(book => book.id === 1);
  assert.equal(book.availableCopies, 2);
  assert.equal(book.totalCopies, 2);
  assert.deepEqual(book.authors, ['Jon Duckett']);
  assert.equal(book.category, 'Інформаційні технології');
});

test('Заброньований примірник недоступний', () => {
  const copied = structuredClone(data);
  copied.reservations.push({id:1,copyId:1,status:'confirmed'});
  assert.equal(getCatalog(copied)[0].availableCopies,1);
});

test('Після повернення примірник знову доступний', () => {
  const copied = structuredClone(data);
  copied.reservations.push({id:1,copyId:1,status:'fulfilled'});
  copied.loans.push({id:1,reservationId:1,returnedAt:null});
  assert.equal(getCatalog(copied)[0].availableCopies,1);
  copied.loans[0].returnedAt='2026-12-17';
  assert.equal(getCatalog(copied)[0].availableCopies,2);
});

test('Кожна книга має локальну обкладинку, ISBN та джерело', async () => {
  for (const book of data.books) {
    assert.match(book.isbn,/^97[89]/);
    assert.ok(book.sourceUrl);
    assert.ok(book.cover.startsWith('/covers/'));
    const bytes=await readFile(new URL('../client/public'+book.cover,import.meta.url));
    assert.ok(bytes.length>1000);
  }
});
