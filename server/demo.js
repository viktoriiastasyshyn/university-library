import { initializeLibrary } from './lib/bootstrap.js';
try{
  await initializeLibrary(new URL('./data/library.local.json',import.meta.url));
  console.log('Демонстраційний каталог і читачі готові.');
}catch(error){console.error(error.message);process.exitCode=1;}
