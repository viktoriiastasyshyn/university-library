import { readFile, writeFile, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

/**
 * Local JSON storage. Updates are serialized so simultaneous requests do not
 * overwrite one another; a completed write replaces the original file.
 */
export function createStore(file) {
  const filePath=typeof file==='string'?file:fileURLToPath(file);
  const read=async()=>JSON.parse(await readFile(filePath,'utf8'));
  let queue=Promise.resolve();
  function update(mutator) {
    const task=queue.then(async()=>{
      const data=await read();
      const result=await mutator(data);
      const temporary=filePath+'.'+randomUUID()+'.tmp';
      try {
        await writeFile(temporary,JSON.stringify(data,null,2)+'\n','utf8');
        await rename(temporary,filePath);
      } finally {
        await rm(temporary,{force:true}).catch(()=>{});
      }
      return result;
    });
    queue=task.catch(()=>{});
    return task;
  }
  return {read,update};
}
