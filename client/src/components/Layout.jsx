import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth,homeFor } from '../auth.jsx';
export default function Layout() {
  const {user,loading,logout,error}=useAuth();
  const [logoutError,setLogoutError]=useState('');
  const [busy,setBusy]=useState(false);
  const navigate=useNavigate();
  async function handleLogout(){
    setBusy(true);setLogoutError('');
    try{await logout();navigate('/',{replace:true});}
    catch(error){setLogoutError(error.message);}
    finally{setBusy(false);}
  }
  return <>
    <header className="site-header">
      <div className="container header-inner py-3">
        <Link to="/" className="brand"><span className="brand-mark" aria-hidden="true">УБ</span><span>Університетська<br/><strong>бібліотека</strong></span></Link>
        <nav className="site-nav" aria-label="Основна навігація">
          <NavLink to="/" end>Головна</NavLink>
          <NavLink to="/catalog">Каталог книг</NavLink>
          {!loading&&!user&&<><NavLink to="/login">Увійти</NavLink><NavLink className="nav-register" to="/register">Реєстрація</NavLink></>}
          {!loading&&user&&<><NavLink to={homeFor(user)}>{user.role==='librarian'?'Панель бібліотекаря':'Мій кабінет'}</NavLink><button className="nav-logout" type="button" disabled={busy} onClick={handleLogout}>Вийти</button></>}
        </nav>
      </div>
      {(error||logoutError)&&<div className="container"><p className="notice error" role="alert">{error||logoutError}</p></div>}
    </header>
    <main><Outlet/></main>
    <footer className="site-footer"><div className="container d-flex flex-wrap gap-2 justify-content-between"><span>Університетська бібліотека</span><span>Демонстраційна система · Курсова робота</span></div></footer>
  </>;
}
