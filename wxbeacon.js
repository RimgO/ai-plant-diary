// WxBeacon2 (OMRON 2JCIE-BL01) の測定履歴を Web Bluetooth で読む。
{
const U=n=>`0c4c${n.toString(16)}-7700-46f4-aa96-d5e974e32a54`,sleep=t=>new Promise(r=>setTimeout(r,t)),
p2=n=>String(n).padStart(2,'0'),stamp=t=>{const d=new Date(t*1e3);return`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`};
let rows=new Map,stop=false;
const dec=v=>({row:v.getUint8(0),temp:v.getInt16(1,true)/100,rh:v.getInt16(3,true)/100,lux:v.getInt16(5,true),hpa:v.getInt16(9,true)/10,mv:v.getUint16(17,true)});
async function page(c,n,last){for(let k=0;k<3;k++){const b=new DataView(new ArrayBuffer(3));b.setUint16(0,n,true);b.setUint8(2,last);await c[0x3003].writeValue(b.buffer);let f,i=0;
  do{f=await c[0x3004].readValue();if(f.getUint8(0))break;await sleep(50)}while(++i<50);
  if(f.getUint8(0)===1){const r=[];for(let j=0;j<=last;j++)r.push(dec(await c[0x3005].readValue()));return{ts:f.getUint32(1,true),r}}}return null}
async function run({days,all,onProgress}){
 const f={optionalServices:[U(0x3000),U(0x3010),U(0x3030)]};
 if(all)f.acceptAllDevices=true;else f.filters=[{namePrefix:'Env'},{namePrefix:'WxBeacon'},{services:[U(0x3000)]}];
 const dev=await navigator.bluetooth.requestDevice(f);onProgress('接続しています');const g=await dev.gatt.connect();
 try{const c={};for(const s of await g.getPrimaryServices())for(const x of await s.getCharacteristics())c[parseInt(x.uuid.slice(4,8),16)]=x;
  if(!c[0x3001])throw Error('WxBeacon2ではない機器のようです。');
  const n=dec(await c[0x3001].readValue()),t=Math.floor(Date.now()/1e3);rows.set(stamp(t),n);
  if(c[0x3031]&&(await c[0x3031].readValue()).getUint32(0,true)===0){const b=new DataView(new ArrayBuffer(4));b.setUint32(0,t,true);await c[0x3031].writeValue(b.buffer);return'本体の時計が未設定だったので設定し、記録を開始しました。今回は現在の値だけです。履歴は次回から読めます。'}
  const L=await c[0x3002].readValue(),iv=L.getUint16(4,true),pg=L.getUint16(6,true),row=L.getUint8(8),d0=new Date;d0.setHours(0,0,0,0);d0.setDate(d0.getDate()-Math.min(85,Math.max(1,days))+1);const since=d0/1e3;
  let prev=Infinity;
  for(let i=0;i<2048&&!stop;i++){const q=await page(c,(pg-i+2048)%2048,i?12:row);if(!q)continue;if(!q.ts||q.ts>=prev)break;prev=q.ts;
   for(const x of q.r){const a=q.ts+x.row*iv;if(a>=since&&x.temp>-30&&x.temp<60)rows.set(stamp(a),x)}
   onProgress(`${stamp(q.ts).slice(0,16)}まで読みました (${rows.size}件)`);if(q.ts<=since)break}
  return''
 }finally{g.disconnect()}}
const csv=()=>'time,temp,rh,lux,pressure,battery_mv\n'+[...rows].sort((a,b)=>a[0]<b[0]?-1:1).map(([t,x])=>[t,x.temp,x.rh,x.lux,x.hpa,x.mv].join()).join('\n')+'\n';
window.wxbeacon={stop(){stop=true},
 // 途中で切れても、読めた分は csv で返す
 async read(o){rows=new Map;stop=false;let message='';
  try{message=await run(o)}catch(e){message=e.name==='NotFoundError'?'機器が選ばれませんでした。本体を近づけ、スマホのウェザーニュースアプリを閉じてから、もう一度押してください。':`読み取りが途中で止まりました。もう一度つなぐと取り直せます。(${e.message})`}
  return{csv:rows.size?csv():'',message}}};
}
