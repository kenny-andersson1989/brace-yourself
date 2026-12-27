// The last received aligner is one-based; schedule indexes are zero-based.
export function supplyStatus(state,sched){
  const last=state.supply?.last;
  if(!sched||!Number.isInteger(last)||last<1||last>sched.total)return null;
  const first=sched.curIdx+1;
  return {last,first,left:Math.max(0,last-first),has:idx=>!sched.finished&&idx>=sched.curIdx&&idx<last};
}
