import { tr } from './i18n.js';

export const jaws=['upper','lower'];
export const zones=[4,3,2,1,5,6,7];
export const jawName=jaw=>jaw==='lower'?tr('Underkäke','Lower jaw'):tr('Överkäke','Upper jaw');
export function zoneName(id){
  if(id===1)return tr('Framtänder','Incisors');
  const tooth=[tr('Hörntand','Canine'),tr('Främre kindtänder','Premolars'),tr('Bakre kindtänder','Molars')][(id-2)%3];
  // Front view: the patient's right is on the viewer's left.
  return tooth+' · '+(id<5?tr('höger','right'):tr('vänster','left'));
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
    const mark=note?.marks?.[jaw]?.[id];
    return kinds.includes(mark?.kind) && [1,2,3,4,5].includes(mark.level) ? [{jaw,id,kind:mark.kind,level:mark.level}] : [];
  });
}
export const allMarks=note=>jaws.flatMap(jaw=>entries(note,jaw));
export const describe=m=>jawName(m.jaw)+' · '+zoneName(m.id)+' · '+kindName(m.kind)+' '+m.level+'/5';
export function changeMark(note,jaw,id,kind,level){
  const marks={...note?.marks};
  const areas={...marks[jaw]};
  if(kinds.includes(kind))areas[id]={kind,level};
  else delete areas[id];
  if(Object.keys(areas).length)marks[jaw]=areas;
  else delete marks[jaw];
  return marks;
}
