import { tr } from './i18n.js';

export const jaws=['upper','lower'];
export const zones=Array.from({length:14},(_,i)=>11+i);
export const jawName=jaw=>jaw==='lower'?tr('Underkäke','Lower jaw'):tr('Överkäke','Upper jaw');
export function zoneName(id){
  const n=id<18?18-id:id-17;
  return tr('Tand','Tooth')+' '+n+' · '+(id<18?tr('höger','right'):tr('vänster','left'));
}
export function toothMarks(areas={}){
  const result={};
  for(const id of zones){
    const n=id<18?18-id:id-17;
    const legacy=n<=2?1:(id<18?0:3)+(n===3?2:n<=5?3:4);
    const mark=areas[id] ?? areas[legacy];
    if(mark)result[id]=mark;
  }
  return result;
}
export const kinds=['pain','gap','pressure','rub'];
export const kindName=k=>({
  pain:tr('Ömhet','Pain'),gap:tr('Glapp','Gap'),pressure:tr('Tryck','Pressure'),rub:tr('Skav','Rubbing')
})[k];
export function tint(mark){
  const rgb={pain:[255,67,81],gap:[43,124,255],pressure:[255,175,35],rub:[182,88,242]}[mark?.kind];
  return Array.isArray(rgb)?[...rgb,.45+.065*(mark.level||1)]:null;
}
export function entries(note,jaw){
  return zones.flatMap(id=>{
    const mark=toothMarks(note?.marks?.[jaw])[id];
    return kinds.includes(mark?.kind) && [1,2,3,4,5].includes(mark.level) ? [{jaw,id,kind:mark.kind,level:mark.level}] : [];
  });
}
export const allMarks=note=>jaws.flatMap(jaw=>entries(note,jaw));
export const describe=m=>jawName(m.jaw)+' · '+zoneName(m.id)+' · '+kindName(m.kind)+' '+m.level+'/5';
export function changeMark(note,jaw,id,kind,level){
  const marks={...note?.marks};
  const areas=toothMarks(marks[jaw]);
  if(kinds.includes(kind))areas[id]={kind,level};
  else delete areas[id];
  if(Object.keys(areas).length)marks[jaw]=areas;
  else delete marks[jaw];
  return marks;
}
