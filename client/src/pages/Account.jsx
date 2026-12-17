import { useState } from 'react';
import { Link } from 'react-router-dom';
import { request,useAuth } from '../auth.jsx';
import { useApi } from '../api.js';
import Notice from '../components/Notice.jsx';
import ReservationList from '../components/ReservationList.jsx';
import { AcademicDetails,AcademicFields,emptyProfile } from '../components/AcademicProfile.jsx';

export default function Account(){
  const {user,updateProfile}=useAuth();
  const [editing,setEditing]=useState(false);
  const [profile,setProfile]=useState(user.academicProfile??emptyProfile);
  const [profileBusy,setProfileBusy]=useState(false);
  const [profileError,setProfileError]=useState('');
  const [profileMessage,setProfileMessage]=useState('');
  async function saveProfile(event){
    event.preventDefault();setProfileError('');setProfileMessage('');setProfileBusy(true);
    try{await updateProfile(profile);setEditing(false);setProfileMessage('Навчальні дані збережено.');}
    catch(error){setProfileError(error.message);}
    finally{setProfileBusy(false);}
  }
  const reservations=useApi('/api/reservations');
  const [busyId,setBusyId]=useState(null);
  const [feedback,setFeedback]=useState('');
  const [actionError,setActionError]=useState('');
  const initials=user.fullName.split(/\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()).join('');
  async function cancel(id){
    setBusyId(id);setFeedback('');setActionError('');
    try{
      await request('/api/reservations/'+id+'/cancel',{method:'POST',body:'{}'});
      setFeedback('Бронювання скасовано.');reservations.refresh();
    }catch(error){setActionError(error.message);reservations.refresh();}
    finally{setBusyId(null);}
  }
  return <section className="container page-space">
    <h1>Особистий кабінет</h1>
    <div className="profile-card mt-4">
      <div className="profile-head">
        <span className="profile-avatar" aria-hidden="true">{initials}</span>
        <div><h2>{user.fullName}</h2><span className="availability available">Читач</span>{user.demo&&<span className="subtle ms-2">Демо-профіль</span>}</div>
      </div>
      <dl className="detail-data profile-data">
        <dt>Електронна пошта</dt><dd>{user.email}</dd>
        <dt>Номер читача</dt><dd>{String(user.id).padStart(5,'0')}</dd>
        <dt>Дата реєстрації</dt><dd>{user.createdAt?new Date(user.createdAt).toLocaleDateString('uk-UA'):'—'}</dd>
        <AcademicDetails profile={user.academicProfile}/>
      </dl>
      {editing&&<form onSubmit={saveProfile} className="academic-edit mb-3">
        <h3>Навчальні дані</h3>
        <AcademicFields value={profile} onChange={setProfile} prefix="account"/>
        {profileError&&<p className="notice error mt-3" role="alert">{profileError}</p>}
        <div className="d-flex flex-wrap gap-2 mt-3"><button type="submit" className="btn btn-primary-library" disabled={profileBusy}>{profileBusy?'Збереження…':'Зберегти'}</button><button type="button" className="btn btn-outline-library" disabled={profileBusy} onClick={()=>setEditing(false)}>Скасувати</button></div>
      </form>}
      {profileMessage&&<p className="booking-feedback" role="status">{profileMessage}</p>}
      <div className="d-flex flex-wrap gap-2">
      {!editing&&<button type="button" className="btn btn-outline-library" onClick={()=>{setProfile({...user.academicProfile});setProfileError('');setProfileMessage('');setEditing(true);}}>Редагувати дані</button>}
      <Link className="btn btn-primary-library" to="/catalog">Перейти до каталогу</Link>
      </div>
    </div>
    <section className="management-section">
      <div className="section-head"><div><h2>Мої бронювання та книги</h2><p>Переглядайте статус заявок і терміни повернення.</p></div><button type="button" className="btn btn-outline-library" onClick={reservations.refresh} disabled={reservations.loading}>Оновити</button></div>
      {feedback&&<p className="booking-feedback" role="status">{feedback}</p>}
      {actionError&&<p className="notice error" role="alert">{actionError}</p>}
      <Notice loading={reservations.loading} error={reservations.error}/>
      {reservations.data&&<ReservationList items={reservations.data} mode="reader" busyId={busyId} onAction={cancel}/>}
    </section>
  </section>;
}
