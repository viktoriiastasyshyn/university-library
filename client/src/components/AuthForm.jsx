import { useState } from 'react';
import { Link,Navigate,useLocation,useNavigate } from 'react-router-dom';
import { useAuth,homeFor } from '../auth.jsx';
import { AcademicFields,emptyProfile } from './AcademicProfile.jsx';

export default function AuthForm({mode}){
  const registration=mode==='register';
  const {user,loading,register,login}=useAuth();
  const navigate=useNavigate();
  const location=useLocation();
  const [fullName,setFullName]=useState('');
  const [academicProfile,setAcademicProfile]=useState(emptyProfile);
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [showPassword,setShowPassword]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  if(!loading&&user)return <Navigate to={homeFor(user)} replace/>;
  async function handleSubmit(event){
    event.preventDefault();
    setError('');setBusy(true);
    try{
      const values=registration?{fullName,email,password,academicProfile}:{email,password};
      const account=await (registration?register(values):login(values));
      const from=location.state?.from;
      const destination=from?.startsWith('/catalog/')?from:homeFor(account);
      navigate(destination,{replace:true});
    }catch(error){setError(error.message);}
    finally{setBusy(false);}
  }
  return <section className="container page-space auth-page">
    <div className="auth-card">
      <span className="auth-emblem" aria-hidden="true">УБ</span>
      <h1>{registration?'Створення облікового запису':'Вхід до бібліотеки'}</h1>
      <p className="subtle">{registration?'Зареєструйтеся, щоб отримати доступ до особистого кабінету.':'Увійдіть, щоб користуватися особистим кабінетом.'}</p>
      <form className="auth-form" onSubmit={handleSubmit}>
        {registration&&<div>
          <label className="form-label" htmlFor="full-name">Ім’я та прізвище</label>
          <input id="full-name" className="form-control" autoComplete="name" minLength={3} maxLength={100} value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="Введіть ім’я та прізвище" required/>
        </div>}
        <div>
          <label className="form-label" htmlFor="auth-email">Електронна пошта</label>
          <input id="auth-email" className="form-control" type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" required/>
        </div>
        <div>
          <label className="form-label" htmlFor="auth-password">Пароль</label>
          <div className="input-group">
            <input id="auth-password" className="form-control" type={showPassword?'text':'password'} autoComplete={registration?'new-password':'current-password'} minLength={registration?8:1} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} placeholder={registration?'Щонайменше 8 символів':'Введіть пароль'} required/>
            <button type="button" className="btn btn-outline-secondary password-toggle" onClick={()=>setShowPassword(!showPassword)} aria-label={showPassword?'Приховати пароль':'Показати пароль'}>{showPassword?'Приховати':'Показати'}</button>
          </div>
        </div>
        {registration&&<details className="academic-form-details"><summary>Навчальні дані (необов’язково)</summary><div className="mt-3"><AcademicFields value={academicProfile} onChange={setAcademicProfile} prefix="register"/></div></details>}
        {error&&<p className="notice error mb-0" role="alert">{error}</p>}
        <button className="btn btn-primary-library w-100" type="submit" disabled={busy||loading}>{busy?'Зачекайте…':registration?'Зареєструватися':'Увійти'}</button>
      </form>
      <div className="auth-footer">
        {registration?<>Вже маєте обліковий запис? <Link to="/login">Увійти</Link></>:<>Немає облікового запису? <Link to="/register">Зареєструватися</Link></>}
      </div>
    </div>
  </section>;
}
