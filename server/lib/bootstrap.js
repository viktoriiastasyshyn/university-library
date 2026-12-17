import { copyFile,readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createStore } from './store.js';
import { applyCatalogPack } from './catalog-pack.js';
import { applyReaderShowcase } from './showcase.js';

export async function initializeLibrary(dataFile){
  try{await copyFile(new URL('../data/library.json',import.meta.url),dataFile,constants.COPYFILE_EXCL);}
  catch(error){if(error.code!=='EEXIST')throw error;}
  const packs=await Promise.all(['catalog-expansion.json','catalog-expansion2.json'].map(async name=>JSON.parse(await readFile(new URL('../data/'+name,import.meta.url),'utf8'))));
  const store=createStore(dataFile);
  const current=await store.read();
  if(packs.every(pack=>current.appliedCatalogPacks?.includes(pack.id))&&current.readerShowcaseApplied==='named-readers-v1')return;
  const result=await store.update(async data=>({
    catalogue:packs.map(pack=>applyCatalogPack(data,pack)),
    showcase:await applyReaderShowcase(data)
  }));
  console.log('Оновлення фонду: '+result.catalogue.reduce((sum,p)=>sum+p.added,0)+' нових книг. Демо-читачі: '+result.showcase.added+' додано, '+result.showcase.migrated+' оновлено.');
}
