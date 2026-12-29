(function(root){
'use strict';
const localKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const validDate=v=>{if(!v)return null;let d=new Date(v);return Number.isFinite(+d)?d:null};
function events(rows){
 let result=[];
 for(const row of rows){let snapshots=(Array.isArray(row.history)?row.history:[]).map(h=>({date:validDate(h.date||h.updated),wealth:h.wealth,members:h.members}));snapshots.push({date:validDate(row.updated),wealth:row.wealth,members:row.members});snapshots=snapshots.filter(s=>s.date).sort((a,b)=>a.date-b.date);
 for(let i=0;i<snapshots.length;i++){let s=snapshots[i],prev=snapshots[i-1];let delta=prev&&Number.isFinite(s.wealth)&&Number.isFinite(prev.wealth)?s.wealth-prev.wealth:null;result.push({date:s.date,name:row.name,kind:i?'changed':'added',money:delta,wealth:s.wealth});}
 }return result.sort((a,b)=>b.date-a.date)
}
function buckets(rows,days=7,now=new Date()){
 days=[7,30].includes(Number(days))?Number(days):7;let end=new Date(now);end.setHours(0,0,0,0);let bins=[];for(let n=days-1;n>=0;n--){let d=new Date(end);d.setDate(d.getDate()-n);bins.push({key:localKey(d),date:d,added:0,changed:0,money:0,moneyCount:0})}
 const map=new Map(bins.map(b=>[b.key,b]));let list=events(rows);for(let e of list){if(e.date>now)continue;let b=map.get(localKey(e.date));if(!b)continue;b[e.kind]++;if(e.money!=null){b.money+=e.money;b.moneyCount++}}
 return {bins,events:list.filter(e=>e.date<=now&&map.has(localKey(e.date))),added:bins.reduce((s,b)=>s+b.added,0),changed:bins.reduce((s,b)=>s+b.changed,0),money:bins.reduce((s,b)=>s+b.money,0),moneyCount:bins.reduce((s,b)=>s+b.moneyCount,0)}
}
const api={events,buckets,localKey};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GPADActivity=api;
})(typeof self!=='undefined'?self:globalThis);
