import { createContext,useContext,useEffect,useState } from 'react';

const AuthContext=createContext(null);

export async function request(path,options={}){
  const response=await fetch(path,{
    credentials:'same-origin',
    ...options,
    headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers}
  });
  let data;
  try{data=await response.json();}catch{throw new Error('Не вдалося отримати відповідь від сервера.');}
  if(!response.ok)throw new Error(data.message||'Не вдалося виконати запит.');
  return data;
}
export function AuthProvider({children}){
  const [user,setUser]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    request('/api/auth/me',{signal:controller.signal})
      .then(data=>setUser(data.user))
      .catch(error=>{if(error.name!=='AbortError')setError('Не вдалося перевірити стан входу. Оновіть сторінку.');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[]);
  async function authenticate(path,values){
    const data=await request(path,{method:'POST',body:JSON.stringify(values)});
    setUser(data.user);setError('');
    return data.user;
  }
  async function updateProfile(academicProfile){
    const data=await request('/api/auth/profile',{method:'PUT',body:JSON.stringify({academicProfile})});
    setUser(data.user);return data.user;
  }
  async function logout(){
    await request('/api/auth/logout',{method:'POST',body:'{}'});
    setUser(null);setError('');
  }
  return <AuthContext.Provider value={{user,loading,error,updateProfile,login:values=>authenticate('/api/auth/login',values),register:values=>authenticate('/api/auth/register',values),logout}}>{children}</AuthContext.Provider>;
}
export function useAuth(){return useContext(AuthContext);}
export function homeFor(user){return user.role==='librarian'?'/librarian':'/account';}
