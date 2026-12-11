export const weekdaySlots=['11:00-13:00','13:00-15:00','15:00-17:00','17:00-19:00'];
export const slots=['10:00-12:00','12:00-14:00','14:00-16:00','16:00-18:00','18:00-20:00'];
export function clock(){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return {today:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`};}
export function fail(message,status=400){throw Object.assign(new Error(message),{status});}
export const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function selectTickets(input,types){
 const {date,slot}=input||{};const counts=input?.quantities??(types.some(t=>t.id===input?.type)?{[input.type]:1}:null);
 if(!counts||typeof counts!=='object'||Array.isArray(counts)||Object.keys(counts).some(id=>!types.some(t=>t.id===id&&t.available))||types.some(t=>!Number.isInteger(counts[t.id]??0)||(counts[t.id]??0)<0||(counts[t.id]??0)>100))fail('Choose valid ticket quantities.');
 const selected=types.map(t=>({...t,quantity:counts[t.id]??0})).filter(t=>t.quantity>0);
 const count=selected.reduce((n,t)=>n+t.quantity,0);if(count<1||count>100)fail('Choose between 1 and 100 tickets.');
 if(selected.some(t=>t.audience==='child')&&!selected.some(t=>t.audience==='adult'))fail('Children under 12 must be accompanied by a non-child ticket holder for the same visit.');
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||typeof slot!=='string')fail('Choose a valid visit date and time.');
 const parsed=new Date(date+'T00:00:00Z');if(Number.isNaN(parsed.valueOf())||parsed.toISOString().slice(0,10)!==date)fail('Invalid date.');
 const day=parsed.getUTCDay(),allowed=day===1?[]:day===0||day===6?slots:weekdaySlots;
 if(!allowed.includes(slot))fail('The gallery is closed at this date or time.');
 const {today,time}=clock();if(date<today||(date===today&&slot.slice(0,5)<time))fail('Choose a future visit date and time.');
 return {date,slot,selected,count,cents:selected.reduce((n,t)=>n+Math.round(Number(t.price)*100)*t.quantity,0)};
}
