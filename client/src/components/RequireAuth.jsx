import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth,homeFor } from '../auth.jsx';

export default function RequireAuth({role}){
  const {user,loading,error}=useAuth();
  const location=useLocation();
  if(loading)return <section className="container page-space"><p role="status">Перевірка входу…</p></section>;
  if(error&&!user)return <section className="container page-space"><p className="notice error" role="alert">{error}</p></section>;
  if(!user)return <Navigate to="/login" replace state={{from:location.pathname}}/>;
  if(role&&user.role!==role)return <Navigate to={homeFor(user)} replace/>;
  return <Outlet/>;
}
