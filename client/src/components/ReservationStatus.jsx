export const STATUS_OPTIONS={
  pending:{text:'Очікує підтвердження',style:'pending'},
  confirmed:{text:'Підтверджено',style:'confirmed'},
  rejected:{text:'Відхилено',style:'closed'},
  cancelled:{text:'Скасовано',style:'closed'},
  fulfilled:{text:'Видано',style:'issued'},
  issued:{text:'На руках',style:'issued'},
  overdue:{text:'Прострочено',style:'overdue'},
  returned:{text:'Повернено',style:'returned'}
};
export function formatDate(value){
  return value?new Date(value).toLocaleDateString('uk-UA'):'—';
}
export default function ReservationStatus({status}){
  const {text,style}=STATUS_OPTIONS[status]??{text:'Невідомий статус',style:'closed'};
  return <span className={'reservation-status status-'+style}>{text}</span>;
}
