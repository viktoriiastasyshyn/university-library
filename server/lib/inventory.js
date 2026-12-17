import { HttpError } from './auth.js';
import { getUnavailableCopyIds } from './reservations.js';
import { getCatalog } from './catalog.js';

const key = value => value.trim().toLocaleLowerCase('uk');
const nextId = items => Math.max(0,...items.map(item=>item.id))+1;
const has = (object,property) => Object.hasOwn(object,property);
const invalid = message => { throw new HttpError(400,message); };

function field(body,name,label,max,required=true){
  const value=body[name];
  if(value==null&&!required)return '';
  if(typeof value!=='string'||value.trim().length>max||(required&&!value.trim()))invalid('Перевірте поле «'+label+'».');
  return value.trim();
}
function urlField(body,name,label){
  const value=field(body,name,label,500,false);
  if(value){
    try{if(!['http:','https:'].includes(new URL(value).protocol))throw Error();}
    catch{invalid('Вкажіть коректне HTTP(S)-посилання у полі «'+label+'».');}
  }
  return value;
}
function isbnKey(value){return value.replace(/[\s-]/g,'').toUpperCase();}
function validISBN(value){
  const digits=isbnKey(value);
  if(/^\d{13}$/.test(digits))return [...digits].reduce((sum,digit,i)=>sum+Number(digit)*(i%2?3:1),0)%10===0;
  if(/^\d{9}[\dX]$/.test(digits))return [...digits].reduce((sum,digit,i)=>sum+(digit==='X'?10:Number(digit))*(10-i),0)%11===0;
  return false;
}
export function validateCover(value){
  if(typeof value!=='string'||value.length>410000)invalid('Зображення обкладинки завелике (максимум 300 КБ).');
  const match=value.match(/^data:image\/(jpeg|png|webp);base64,([a-zA-Z0-9+/]+={0,2})$/);
  if(!match)invalid('Оберіть зображення JPG, PNG або WebP.');
  const bytes=Buffer.from(match[2],'base64');
  if(bytes.length>300*1024||bytes.length<12)invalid('Некоректний розмір зображення обкладинки.');
  const isJpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const isPng=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const isWebp=bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
  if(!({jpeg:isJpeg,png:isPng,webp:isWebp})[match[1]])invalid('Файл не відповідає формату зображення.');
  return {type:'image/'+match[1],bytes};
}

function validateBook(data,body,id){
  if(!body||typeof body!=='object'||Array.isArray(body))invalid('Некоректні дані книги.');
  const title=field(body,'title','Назва',250);
  const category=field(body,'category','Категорія',100);
  const authorText=field(body,'authorText','Автори',500);
  const authors=[...new Map(authorText.split(';').map(name=>name.trim()).filter(Boolean).map(name=>[key(name),name])).values()];
  if(!authors.length||authors.length>20||authors.some(name=>name.length>120))invalid('Вкажіть від 1 до 20 авторів, розділених крапкою з комою.');
  const isbn=field(body,'isbn','ISBN',30,false);
  if(isbn&&!validISBN(isbn))invalid('Вкажіть дійсний ISBN-10 або ISBN-13, або залиште поле порожнім.');
  if(isbn&&data.books.some(book=>book.id!==id&&book.isbn&&isbnKey(book.isbn)===isbnKey(isbn)))throw new HttpError(409,'Видання з таким ISBN уже існує (можливо, в архіві).');
  const year=body.year;
  if(!Number.isInteger(year)||year<1000||year>new Date().getFullYear()+1)invalid('Вкажіть коректний рік видання.');
  const totalCopies=body.totalCopies;
  if(!Number.isInteger(totalCopies)||totalCopies<0||totalCopies>500)invalid('Кількість примірників має бути цілим числом від 0 до 500.');
  const publisher=field(body,'publisher','Видавництво',160);
  const language=field(body,'language','Мова',80);
  const description=field(body,'description','Опис',3000,false);
  const sourceUrl=urlField(body,'sourceUrl','Посилання на видання');
  const coverSourceUrl=urlField(body,'coverSourceUrl','Джерело обкладинки');
  if(has(body,'coverImage')&&body.coverImage!=='')validateCover(body.coverImage);
  return {title,category,authors,isbn,year,totalCopies,publisher,language,description,sourceUrl,coverSourceUrl};
}
function findBook(data,id){
  const book=data.books.find(book=>book.id===id);
  if(!book)throw new HttpError(404,'Книгу не знайдено.');
  return book;
}
function activeCopies(data,id){return data.copies.filter(copy=>copy.bookId===id&&!copy.retiredAt);}
function setCopyCount(data,book,count){
  const copies=activeCopies(data,book.id);
  const unavailable=getUnavailableCopyIds(data);
  const free=copies.filter(copy=>!unavailable.has(copy.id));
  if(count<copies.length-free.length)throw new HttpError(409,'Не можна вилучити заброньовані або видані примірники. Спочатку опрацюйте заявки та повернення.');
  // Retain inventory IDs and past reservation relationships.
  if(count<copies.length){
    for(const copy of free.sort((a,b)=>b.id-a.id).slice(0,copies.length-count))copy.retiredAt=new Date().toISOString();
  }
  if(count>copies.length){
    let id=nextId(data.copies);
    for(let i=copies.length;i<count;i++,id++)data.copies.push({id,bookId:book.id,inventoryNumber:'LIB-'+String(id).padStart(4,'0')});
  }
}
function writeBook(data,book,body){
  const values=validateBook(data,body,book.id);
  setCopyCount(data,book,values.totalCopies);
  let category=data.categories.find(item=>key(item.name)===key(values.category));
  if(!category){category={id:nextId(data.categories),name:values.category};data.categories.push(category);}
  const {category:ignoredCategory,authors,totalCopies,...metadata}=values;
  Object.assign(book,metadata,{categoryId:category.id});
  data.bookAuthors=data.bookAuthors.filter(link=>link.bookId!==book.id);
  for(const name of authors){
    let author=data.authors.find(item=>key(item.fullName)===key(name));
    if(!author){author={id:nextId(data.authors),fullName:name};data.authors.push(author);}
    data.bookAuthors.push({bookId:book.id,authorId:author.id});
  }
  if(has(body,'coverImage')){
    if(body.coverImage){
      book.coverData=body.coverImage;
      book.cover='/api/covers/'+book.id;
    }else{delete book.coverData;book.cover='';}
  }
  return getCatalog(data,{includeArchived:true}).find(item=>item.id===book.id);
}
export function createBook(data,body){
  const book={id:nextId(data.books),cover:''};
  data.books.push(book);
  return writeBook(data,book,body);
}
export function updateBook(data,id,body){
  const book=findBook(data,id);
  if(book.archivedAt)throw new HttpError(409,'Спочатку відновіть книгу з архіву.');
  return writeBook(data,book,body);
}
export function archiveBook(data,id){
  const book=findBook(data,id);
  if(book.archivedAt)throw new HttpError(409,'Книга вже в архіві.');
  const unavailable=getUnavailableCopyIds(data);
  if(activeCopies(data,id).some(copy=>unavailable.has(copy.id)))throw new HttpError(409,'Книгу не можна видалити з каталогу, доки є активні бронювання або видачі.');
  book.archivedAt=new Date().toISOString();
  return {id,archivedAt:book.archivedAt};
}
export function restoreBook(data,id){
  const book=findBook(data,id);
  if(!book.archivedAt)throw new HttpError(409,'Книга вже в каталозі.');
  delete book.archivedAt;
  return getCatalog(data,{includeArchived:true}).find(item=>item.id===id);
}
