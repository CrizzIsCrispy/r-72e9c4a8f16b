(function(root){
'use strict';
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
function median(values){const a=[...values].sort((a,b)=>a-b);return a[Math.floor(a.length/2)]||0}
function bands(canvas,x0,x1){
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),w=canvas.width,h=canvas.height,left=Math.round(w*x0),right=Math.round(w*x1),width=right-left;if(width<25||h<20)return[];
 const {data}=ctx.getImageData(left,0,width,h);let tone=0,count=0;
 for(let y=0;y<h;y+=11)for(let x=0;x<width;x+=11){let p=4*(y*width+x);tone+=(data[p]+data[p+1]+data[p+2])/3;count++}
 const dark=tone/count<130,threshold=Math.max(4,Math.floor(width*.007)),raw=[];let start=-1,last=-1;
 const bridge=Math.max(3,Math.round(w/270)),minHeight=Math.max(3,Math.round(w/300));
 for(let y=0;y<h;y++){let ink=0;for(let x=0;x<width;x++){let p=4*(y*width+x),g=(data[p]+data[p+1]+data[p+2])/3;if(dark?g>180:g<175)ink++}
  if(ink>threshold){if(start<0)start=y;else if(y-last>bridge){if(last-start>=minHeight)raw.push({a:start,b:last});start=y}last=y}
 }
 if(start>=0&&last-start>=minHeight)raw.push({a:start,b:last});
 let typical=median(raw.map(r=>r.b-r.a+1));return raw.filter(r=>r.b-r.a>Math.max(2,typical*.32)&&r.b-r.a<Math.max(30,typical*2.6));
}
function crop(canvas,x0,x1,y0,y1,scale=2){
 const w=canvas.width,h=canvas.height,x=Math.round(clamp(x0,0,1)*w),r=Math.round(clamp(x1,0,1)*w),y=Math.floor(clamp(y0,0,h-1)),b=Math.ceil(clamp(y1,y+1,h));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round((r-x)*scale+20));c.height=Math.max(1,Math.round((b-y)*scale+20));let ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(canvas,x,y,r-x,b-y,10,10,(r-x)*scale,(b-y)*scale);return c;
}
function combineRowCandidates(primary,secondary,P){
 let out=primary.map(r=>({...r})),used=new Set(),paired=new Map();
 for(let i=0;i<out.length;i++){let a=out[i],j=secondary.findIndex((b,j)=>!used.has(j)&&b.kind===a.kind&&P.identity(a.kind,a.name)===P.identity(b.kind,b.name));if(j>=0){used.add(j);paired.set(i,j)}}
 const dist=(a,b)=>a.kind===b.kind?P.editDistance(P.identity(a.kind,a.name),P.identity(b.kind,b.name)):Infinity;
 const limit=a=>Math.max(1,Math.min(3,Math.floor(a.name.length/3)));
 for(let i=0;i<out.length;i++){if(paired.has(i))continue;let a=out[i],same=secondary.map((b,j)=>({b,j,d:dist(a,b)})).filter(x=>!used.has(x.j)&&x.d<=limit(a)).sort((x,y)=>x.d-y.d);if(!same.length||same.length>1&&same[0].d===same[1].d)continue;let best=same[0];if(out.some((o,k)=>k!==i&&!paired.has(k)&&dist(o,best.b)<=best.d))continue;used.add(best.j);paired.set(i,best.j)}
 for(let [i,j] of paired){let a=out[i],b=secondary[j],disagree=[];if(a.name!==b.name)disagree.push('name '+b.name);for(let field of a.kind==='player'?['wealth','given','rank']:['members','capacity','wealth','level','visibility']){if((a[field]==null||a[field]==='')&&b[field]!=null&&b[field]!==''){a[field]=b[field];disagree.push(field+' filled from another pass')}else if(b[field]!=null&&b[field]!==''&&a[field]!==b[field])disagree.push(field+' '+b[field]);}// Carry the votes of each independent pass; prefer an amount that two scans agree on.
 a._votes=a._votes||{};
 for(let field of a.kind==='player'?['wealth','given']:['members','capacity','wealth','level']){
   const primaryOriginal=primary[i][field],v=primary[i]._votes?.[field]||((primaryOriginal!=null)?[primaryOriginal]:[]);
   const other=b._votes?.[field]||((b[field]!=null)?[b[field]]:[]);
   const votes=[...v,...other];a._votes[field]=votes;
   const tally=new Map();for(let value of votes)if(Number.isSafeInteger(value))tally.set(value,(tally.get(value)||0)+1);
   let ranked=[...tally.entries()].sort((x,y)=>y[1]-x[1]);if(ranked[0]?.[1]>=2&&(!ranked[1]||ranked[0][1]>ranked[1][1])){if(a[field]!==ranked[0][0])disagree.push(field+' adjusted to two-pass agreement');a[field]=ranked[0][0];}
 }
 if(disagree.length||b.note)a.note=[a.note,b.note,disagree.length?'Other pass: '+disagree.join(', ')+'. Verify.':''].filter(Boolean).join(' ');
 }
 secondary.forEach((b,i)=>{if(!used.has(i)&&!out.some(a=>a.kind===b.kind&&P.identity(a.kind,a.name)===P.identity(b.kind,b.name)))out.push({...b,note:[b.note,'Detected in another pass; verify.'].filter(Boolean).join(' ')})});return out;
}
function inferMoney(rows){
 const likely=rows.filter(r=>r.kind==='player'&&r.wealth!=null&&r.wealth>=1e6).length;
 if(likely>=3){for(const r of rows){if(r.kind==='player'&&r.wealth==null&&/^[$§＄]\s*\d+(?:\.\d+)?$/i.test(r.rawMoney||'')){let plain=Number(r.rawMoney.replace(/[^\d.]/g,''));if(Number.isFinite(plain)&&plain>0&&plain<1e6){r.wealth=Math.round(plain*1e6);r.note=[r.note,'M unit inferred from other rows; confirm amount against image.'].filter(Boolean).join(' ');}}}}
 return rows;
}
async function scanRows(canvas,kind,worker,P,onProgress){
 const w=canvas.width,h=canvas.height;if(w<350||h<220)return [];
 const all=kind==='player'?bands(canvas,.16,.95):bands(canvas,.52,.96);
 if(all.length<2||all.length>90)return [];
 let scans=0;
 const recognize=async(c,psm='7',whitelist='')=>{await worker.setParameters({tessedit_pageseg_mode:psm,preserve_interword_spaces:'0',tessedit_char_whitelist:whitelist});onProgress?.(++scans);const {data}=await worker.recognize(c);return data.text.trim()};
 const scale=w>=1500?1.7:2,rows=[];
 try{
 if(kind==='player'){
   let z=median(all.map(r=>r.b-r.a+1)),step=median(all.slice(1).map((r,i)=>r.a-all[i].a));
   for(let i=0;i<all.length-1&&i<75;i++){
     const a=all[i],b=all[i+1],gap=b.a-a.b;if(gap<1||gap>Math.max(z*3.5,step*.65))continue;
     let nm=await recognize(crop(canvas,.15,.97,a.a-z*.3,a.b+z*.3,scale),'7');
     // A username must be a single plausible token or have an OCR-dropped @.
     let match=nm.match(/@\s*[A-Za-z0-9_][A-Za-z0-9_ ]{1,39}/);
     if(!match&&!/^[A-Za-z0-9_]{3,32}$/.test(nm.trim()))continue;
     let name=match?match[0]:'@'+nm.trim();let info=await recognize(crop(canvas,.15,.97,b.a-z*.3,b.b+z*.3,scale),'7');
     if(!/[\$§＄]|\bgave\b/i.test(info)&&!/(?:[Ss]\d+(?:\.\d+)?[kmbt])/i.test(info))continue;
     // Stylized currency glyph often becomes a leading S.
     info=info.replace(/\b[Ss](?=\d+(?:\.\d+)?[kmbt])/gi,'$');
     let parsed=P.parse(name+'\n'+info,'player');if(parsed.length){rows.push(parsed[0]);i++;}
   }
 }else{
   const centers=all.map(r=>(r.a+r.b)/2),normalGap=median(centers.slice(1).map((c,i)=>c-centers[i]));
   if(!normalGap||normalGap<8)return [];
   for(let i=0;i<all.length&&i<45;i++){
     let band=all[i],c=centers[i],z=band.b-band.a+1,pad=Math.min(normalGap*.38,Math.max(z*2.2,10));
     const nameText=await recognize(crop(canvas,.13,.51,c-pad,c+pad,scale),'6');
     let lines=nameText.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),name=lines.find(s=>/[A-Za-z]{2}/.test(s)&&!/^level\s*\d|^faction$|^members$|^total money$/i.test(s));
     if(!name||/^faction\b/i.test(name))continue;
     name=P.normalizeFaction(name.replace(/^\s*#\d+\s*/,'').replace(/^[FT]\s+(.+?)\s+[J45]$/,'$1').replace(/\s*[|;]+\s*$/,''));
     if(!name)continue;
     const m=await recognize(crop(canvas,.51,.665,band.a-z*.3,band.b+z*.3,scale),'7');
     const amt=await recognize(crop(canvas,.67,.99,band.a-z*.3,band.b+z*.3,scale),'7');
     const pair=m.match(/(\d{1,4})\s*\/\s*(\d{1,4})/),money=amt.replace(/^\s*[S§＄]+/,'$').replace(/\s/g,'').match(/^\$?\d+(?:,\d{3})*(?:\.\d+)?[kmbt]?$/i);
     let level=nameText.match(/Level\s*(\d+)/i),vis=nameText.match(/\b(Public|Private)\b/i),wealth=money?P.money(money[0]):null;
     if(!pair&&wealth===null&&i<all.length-1)continue;
     rows.push({kind:'faction',name,members:pair?Number(pair[1]):null,capacity:pair?Number(pair[2]):null,wealth,level:level?Number(level[1]):null,visibility:vis?vis[1]:'',note:!pair||wealth===null?'Incomplete or clipped row; enter missing values.':''});
   }
 }
 return rows;
 }finally{await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1',tessedit_char_whitelist:''})}
}
const api={bands,scanRows,combineRowCandidates,inferMoney};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AtlasRows=api;
})(typeof self!=='undefined'?self:globalThis);
