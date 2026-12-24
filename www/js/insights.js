import { lastDays } from './wear.js';
import { todayStr, diffDays } from './dates.js';

const hour = 3600000;
export function insights(st, period, now=Date.now()) {
  const since=todayStr(new Date(st.wearSince || now));
  const count=Math.max(0,diffDays(since,todayStr(new Date(now))));
  const days=lastDays(st,count+1,now);
  const hours=Math.floor(days.reduce((n,d)=>n+(d.worn||0),0)/hour);
  const goal=st.settings.wearGoal*hour;
  const complete=days.slice(0,-1).filter(d=>!d.partial && d.worn!=null);
  const current=period?complete.slice(-period):complete;
  const previous=period?complete.slice(-2*period,-period):[];
  const average=rows=>rows.length?rows.reduce((n,d)=>n+d.worn,0)/rows.length:null;
  const avg=average(current);
  const delta=previous.length===period && period ? avg-average(previous):null;
  let best=null, sum=0;
  complete.forEach((d,i)=>{
    sum+=d.worn;
    if(i>=7)sum-=complete[i-7].worn;
    if(i>=6 && (!best||sum>best.sum))best={sum,start:complete[i-6].date,end:d.date};
  });
  const starts=Array(24).fill(0);
  for(const o of st.out){
    const date=new Date(o.s), key=todayStr(date);
    if(current.length && key>=current[0].date && key<=current.at(-1).date)starts[date.getHours()]++;
  }
  const peak=Math.max(...starts)?starts.indexOf(Math.max(...starts)):null;
  const bars=[];
  const size=Math.max(1,Math.ceil(current.length/10));
  for(let i=0;i<current.length;i+=size){
    const group=current.slice(i,i+size);
    bars.push({from:group[0].date,to:group.at(-1).date,value:average(group)});
  }
  return {avg,delta,bars,peak,hours,best,met:current.filter(d=>d.worn>=goal).length,total:current.length};
}
