export const emptyProfile={kind:'',faculty:'',specialty:'',course:null,group:''};
const kinds={student:'Студент / студентка',teacher:'Викладач / викладачка',staff:'Працівник / працівниця університету'};
export const kindLabel=kind=>kinds[kind]??'Не вказано';

export function AcademicFields({value,onChange,prefix='academic'}){
  const change=(key,val)=>onChange({...value,[key]:val,...(key==='kind'&&val!=='student'?{course:null,group:''}:{})});
  return <div className="row g-3">
    <div className="col-12"><label className="form-label" htmlFor={prefix+'-kind'}>Тип читача</label><select id={prefix+'-kind'} className="form-select" value={value.kind} onChange={e=>change('kind',e.target.value)}><option value="">Не вказано</option>{Object.entries(kinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div>
    <div className="col-12"><label className="form-label" htmlFor={prefix+'-faculty'}>Факультет / підрозділ</label><input id={prefix+'-faculty'} className="form-control" maxLength={120} value={value.faculty} onChange={e=>change('faculty',e.target.value)}/></div>
    <div className="col-12"><label className="form-label" htmlFor={prefix+'-specialty'}>Спеціальність / напрям</label><input id={prefix+'-specialty'} className="form-control" maxLength={150} value={value.specialty} onChange={e=>change('specialty',e.target.value)}/></div>
    {value.kind==='student'&&<>
      <div className="col-sm-6"><label className="form-label" htmlFor={prefix+'-course'}>Курс</label><select id={prefix+'-course'} className="form-select" value={value.course??''} onChange={e=>change('course',e.target.value?Number(e.target.value):null)}><option value="">Не вказано</option>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n}</option>)}</select></div>
      <div className="col-sm-6"><label className="form-label" htmlFor={prefix+'-group'}>Академічна група</label><input id={prefix+'-group'} className="form-control" maxLength={30} value={value.group} onChange={e=>change('group',e.target.value)}/></div>
    </>}
  </div>;
}
export function AcademicDetails({profile=emptyProfile}){
  return <>
    <dt>Тип читача</dt><dd>{kindLabel(profile.kind)}</dd>
    <dt>Факультет / підрозділ</dt><dd>{profile.faculty||'—'}</dd>
    <dt>Спеціальність / напрям</dt><dd>{profile.specialty||'—'}</dd>
    {profile.kind==='student'&&<><dt>Курс</dt><dd>{profile.course??'—'}</dd><dt>Академічна група</dt><dd>{profile.group||'—'}</dd></>}
  </>;
}
