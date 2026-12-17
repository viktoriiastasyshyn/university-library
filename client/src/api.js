import { useCallback,useEffect,useState } from 'react';

export function useApi(url) {
  const [state,setState]=useState({data:null,error:null,loading:true});
  const [revision,setRevision]=useState(0);
  const refresh=useCallback(()=>setRevision(value=>value+1),[]);
  useEffect(()=>{
    const abort=new AbortController();
    setState({data:null,error:null,loading:true});
    fetch(url,{signal:abort.signal,credentials:'same-origin'})
      .then(async response=>{
        const data=await response.json();
        if(!response.ok)throw new Error(data.message||'Не вдалося завантажити дані.');
        return data;
      })
      .then(data=>{if(!abort.signal.aborted)setState({data,error:null,loading:false});})
      .catch(error=>{
        if(error.name!=='AbortError'&&!abort.signal.aborted)setState({data:null,error:error.message,loading:false});
      });
    return ()=>abort.abort();
  },[url,revision]);
  return {...state,refresh};
}
