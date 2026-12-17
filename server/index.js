import { createApp } from './app.js';
import { initializeLibrary } from './lib/bootstrap.js';

const dataFile=new URL('./data/library.local.json',import.meta.url);
await initializeLibrary(dataFile);
const port=Number(process.env.PORT||3001);
createApp({dataFile}).listen(port,'127.0.0.1',()=>console.log('Library API: http://localhost:'+port));
