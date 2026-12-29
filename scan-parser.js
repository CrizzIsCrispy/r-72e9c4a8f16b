(function (root) {
'use strict';
const clean=s=>String(s||'').replace(/[|]/g,' ').replace(/\s+/g,' ').trim();
const normalizePlayer=s=>clean(s).replace(/^@+/,'').replace(/\s*_\s*/g,'_').replace(/\s+/g,'_');
const normalizeFaction=s=>clean(s).replace(/^[「『⌈]+|[」』⌋]+$/g,'').trim();
const identity=(kind,s)=> (kind==='player'?normalizePlayer(s):normalizeFaction(s)).toLowerCase();
function money(s){
 let raw=clean(s).replace(/^[\$§＄]\s*/,'').replace(/\s/g,'');
 if(!/^\d+(?:,\d{3})*(?:\.\d+)?[kmbt]?$/i.test(raw))return null;
 let suffix=raw.match(/[kmbt]$/i)?.[0].toLowerCase();
 let n=Number(raw.replace(/,/g,'').replace(/[kmbt]$/i,''))*(suffix?({k:1e3,m:1e6,b:1e9,t:1e12})[suffix]:1);
 return Number.isSafeInteger(Math.round(n))&&n>=0?Math.round(n):null;
}
const cashPattern=/[\$§＄]\s*\d+(?:,\d{3})*(?:\.\d+)?\s*[kmbt]?(?![\d,.])/gi;
function tokens(s){return [...String(s).matchAll(cashPattern)].map(m=>({raw:m[0].trim(),value:money(m[0]),index:m.index}));}
function type(text){
 if(/\bfaction\b/i.test(text)&&/\bmembers\b|total money/i.test(text)|| (text.match(/\d{1,4}\s*\/\s*\d{1,4}/g)||[]).length>=2)return 'faction';
 if(/@\s*[a-z0-9_]/i.test(text)||(/\bgave\s*[$§]/i.test(text)&&/[$§]/.test(text)))return 'player';
 return 'legacy';
}
function players(text){
 let out=[], current=null;
 const flush=()=>{if(current){if(current.wealth===null&&!current.note)current.note='Money missing or unclear; enter the exact amount.';out.push(current)}current=null;};
 for(let line of String(text).split(/\r?\n/)){
   line=clean(line);if(!line)continue;
   let at=line.match(/@\s*([A-Za-z0-9_][A-Za-z0-9_ ]{1,39})(?=\s*[$§]|$)/);
   if(at&&!/[$§]/.test(line)){flush();current={kind:'player',name:normalizePlayer(at[1]),rank:'',wealth:null,given:null,note:''};continue}
   if(at&&/[$§]/.test(line)){flush();let nm=at[1].trim().split(/\s+/)[0];current={kind:'player',name:normalizePlayer(nm),rank:'',wealth:null,given:null,note:''};line=line.slice(line.indexOf(nm)+nm.length).trim();}
   if(!current)continue;
   let cs=tokens(line);
   if(cs.length){let gaveAt=line.search(/\bgave\b/i), balance=cs.find(c=>gaveAt<0||c.index<gaveAt),donation=cs.find(c=>gaveAt>=0&&c.index>gaveAt);
      if(balance){let rank=clean(line.slice(0,balance.index)).replace(/^[^A-Za-z0-9]+|[\s·:;»«+\-–—.]+$/g,'').replace(/^(?:oe|ce?\s(?=Protectorate)|[€&])\s*/i,'').trim();if(rank)current.rank=rank;
        // Small unsuffixed values in this abbreviated-money screen are often missing a unit.
        if(/^[$§＄]\s*\d{1,6}(?:\.\d+)?$/i.test(balance.raw)){current.wealth=null;current.note='Unit unclear: '+balance.raw+'. Enter K/M/B or full amount.';current.rawMoney=balance.raw;}
        else current.wealth=balance.value;
      }
      if(donation){current.given=donation.value;if(/^[$§＄]\s*\d{1,6}(?:\.\d+)?$/i.test(donation.raw)){current.given=null;current.note=(current.note?current.note+' ':'')+'Donation unit unclear.';}}
   }else if(!current.rank&&/^[A-Za-z]/.test(line)&&!/@/.test(line))current.rank=line;
 }
 flush();return out;
}
function factionName(s){
 s=clean(s).replace(/^#?\d+\s+/,'').replace(/^[;:.,\-–—]+\s*/,'');
 // OCR frequently reads the decorative corner brackets as F/J or T/4.
 s=s.replace(/^[FT]\s+(.+?)\s+[J45]$/,'$1');
 return normalizeFaction(s);
}
function factions(text){
 let out=[], pending='', current=null;
 for(let line of String(text).split(/\r?\n/)){
   line=clean(line);if(!line||/^(?:#\s*)?faction\b/i.test(line)||/^members$|^total money$/i.test(line))continue;
   const lv=line.match(/\bLevel\s*(\d+)\b.*?\b(Public|Private)\b/i);
   if(lv&&current){current.level=Number(lv[1]);current.visibility=lv[2][0].toUpperCase()+lv[2].slice(1).toLowerCase();continue;}
   const pair=line.match(/\b(\d{1,4})\s*\/\s*(\d{1,4})\b/);
   if(pair){
      let prefix=clean(line.slice(0,pair.index)).replace(/^#\s*\d+\b\s*/,'').replace(/^[;:.,\-–—]+\s*/,'').trim();
      let candidate=prefix.replace(/^(?:#|\d+|[A-Z])$/,'');
      let name=factionName(candidate||pending);let cash=tokens(line.slice(pair.index+pair[0].length))[0];
      const count=Number(pair[1]),capacity=Number(pair[2]);
      if(name&&count<=capacity&&capacity>0){current={kind:'faction',name,members:count,capacity,wealth:cash?.value??null,level:null,visibility:'',note:cash?.value==null?'Money unclear; enter exact amount.':''};out.push(current);}
      else current=null;
      pending='';continue;
   }
   if(current&&current.wealth===null&&tokens(line).length){current.wealth=tokens(line)[0].value;current.note='';continue}
   if(!/^(?:#\s*\d+|\d+\s*\/|Level\b)/i.test(line)&&!tokens(line).length&&/[A-Za-z]{2}/.test(line))pending=line;
 }
 return out;
}
function legacy(text){
 let out=[];for(let line of String(text).split(/\r?\n/)){let cols=line.trim().replace(/[|]/g,' ').split(/\t+|\s{2,}|\s*;\s*/).filter(Boolean);if(cols.length<5||/^username|^total/i.test(cols[0]))continue;let wealth=money(cols.at(-2)),strength=money(cols.at(-1));if(wealth!==null&&strength!==null)out.push({kind:'player',name:normalizePlayer(cols[0]),rank:cols[1],promoted:cols[2],wealth,strength,given:null,note:''});}
 return out;
}
function parse(text,mode='auto'){const t=mode==='auto'?type(text):mode;return t==='faction'?factions(text):t==='player'?players(text):legacy(text)}
function editDistance(a,b){let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=0;i<a.length;i++){let next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,prev[j+1]+1,prev[j]+(a[i]===b[j]?0:1)));prev=next;}return prev[b.length]}
const api={money,type,parse,identity,normalizePlayer,normalizeFaction,editDistance};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AtlasParser=api;
})(typeof self!=='undefined'?self:globalThis);
