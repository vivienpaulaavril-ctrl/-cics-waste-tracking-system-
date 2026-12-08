(function(){
  if(window.claude)return;
  const KEY="cics_local_db_v1",COLS=["submissions","updates","followups"],subs=[];
  let data={};try{data=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){}
  const save=()=>localStorage.setItem(KEY,JSON.stringify(data));
  const notify=c=>subs.filter(s=>s.c==c).forEach(s=>s.f());
  const copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
  const newId=()=>"d"+Date.now()+Math.random().toString(36).slice(2,6);
  const snap=c=>{const o=data[c]||{},docs=Object.keys(o).map(id=>({id,exists:true,data:()=>copy(o[id])}));return{docs,size:docs.length,empty:!docs.length}};
  function docRef(c,id){return{id,path:c+"/"+id,
    async get(){const v=(data[c]||{})[id];return{id,exists:v!==undefined,data:()=>copy(v)}},
    async set(d){const bucket=data[c]=data[c]||{},had=Object.prototype.hasOwnProperty.call(bucket,id),prev=bucket[id];bucket[id]=copy(d);try{save()}catch(e){if(had)bucket[id]=prev;else delete bucket[id];throw e}notify(c)},
    async delete(){const bucket=data[c]||{},had=Object.prototype.hasOwnProperty.call(bucket,id),prev=bucket[id];if(had)delete bucket[id];try{save()}catch(e){if(had)bucket[id]=prev;throw e}notify(c)}}}
  function col(c){return{
    async get(){return snap(c)},
    onSnapshot(f){const s={c,f:()=>f(snap(c))};subs.push(s);setTimeout(s.f,0);return()=>{const i=subs.indexOf(s);if(i>-1)subs.splice(i,1)}},
    doc:id=>docRef(c,id||newId()),
    async add(d){const r=docRef(c,newId());await r.set(d);return r}}}
  const db={collection:col,doc:p=>{const [c,id]=p.split("/");return docRef(c,id)}};
  const user={canEdit:async()=>true};
  const downloads={save:async({filename,data:d})=>{const a=document.createElement("a");a.href=URL.createObjectURL((d instanceof Blob?d:new Blob([d],{type:"text/csv"})));a.download=filename;document.body.appendChild(a);a.click();a.remove()}};
  window.addEventListener("storage",e=>{if(e.key==KEY){try{data=JSON.parse(e.newValue)||{}}catch(x){data={}}COLS.forEach(notify)}});
  const assets={upload:async b=>{const u=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)});return{id:u,url:u,sizeBytes:b.size,contentType:b.type}}};
  window.claude={use:async n=>n=="db"?db:n=="user"?user:n=="downloads"?downloads:n=="assets"?assets:null};
})();

const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const fmt=t=>new Date(t).toLocaleString("en-PH",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});
const CATS=["Overflowing trash bin","Uncollected garbage","Improper segregation","Litter or spills on floor","Missing or broken bin","Foul odor","Other"];
const ROOMS=["CICS Room 101","CICS Room 102","CICS Room 103","CICS Room 201","CICS Room 202","CICS Room 203","CICS Room 301","CICS Room 302","CICS Room 303","CICS Room 401","CICS Room 402","CICS Room 403","CICS Room 501","CICS Room 502","CICS Room 503"];
const ROOM_LABELS={"CICS Room 101":"TESTING ADMISSION","CICS Room 102":"RESOURCE GENERATION OFFICE","CICS Room 103":"OFFICE OF THE VICE CHANCELLOR FOR ACADEMIC AFFAIRS","CICS Room 201":"FACULTY","CICS Room 202":"OFFICE OF THE DEAN","CICS Room 203":"OFFICE OF THE CHANCELLOR"};
const roomLabel=r=>ROOM_LABELS[r]||r.replace("CICS ","");
const STAFF=["Janitorial Staff  -  Mr. Santos","Janitorial Staff  -  Ms. Reyes","Facilities Office","CICS Dept. Head"];
const ST=["Pending","Processing","Resolved","Rejected"],COL={Pending:"#b36b00",Processing:"#1d5fb5",Resolved:"#1b7a4a",Rejected:"#8a8a8a"};
const USR=[['submit','Submit Complaint'],['track','Track Complaint'],['all','All Reports'],['Pending','Pending'],['Processing','Processing'],['Resolved','Resolved'],['Rejected','Rejected']];
const ADM=[["ov","Overview"],["mr","Manage Reports"],["cm","Room Monitoring"],["rp","Reports & Analytics"]],AV=["ov","mr","cm","rp"];
const IC={cm:"\u25a3",submit:"\u270e",track:"\u2315",scan:"\u25a3",all:"\u2637",Pending:"\u25cf",Processing:"\u25f7",Resolved:"\u2713",Rejected:"\u00d7",ov:"\u25a6",mr:"\u2637",mc:"\u25a3",rp:"\u25a5",out:"\u21aa"};
let db=null,user=null,subs=[],ups={},fups=[],loaded=false,canW=true,view="home",admin=false,q="",fl="All",mcf="Pending",trRef="",qrPublic=false,qrSnapshot=null,cur=null,tt,pollTimer=null,pollBusy=false,scanStream=null,scanTimer=null,scanText="";
try{admin=sessionStorage.getItem("cics_adm")=="1"}catch(e){}
let mode="light";try{mode=localStorage.getItem("cics_mode")==="dark"?"dark":"light"}catch(e){}
function syncTheme(){
  document.documentElement.dataset.mode=mode;
  const b=$("#themeBtn");if(b)b.textContent=mode=="dark"?"\u2600 Light mode":"\u263e Dark mode";
}
function toggleMode(){mode=mode=="dark"?"light":"dark";try{localStorage.setItem("cics_mode",mode)}catch(e){}syncTheme()}
$("#themeBtn").onclick=toggleMode;$("#logoutBtn").onclick=()=>$("#logoutDlg").showModal();$("#logoutYes").onclick=()=>{$("#logoutDlg").close();go("out")};$("#logoutNo").onclick=()=>$("#logoutDlg").close();syncTheme();

const SITE=(()=>{const configured=document.querySelector('meta[name="public-base-url"]')?.content.trim();return (configured||location.href.split("#")[0]).replace(/#.*$/,"")})();
const PRI=p=>p=="Urgent"||p=="High"?"Urgent":"Normal";
const tk=s=>{const u=ups[s.ref]||{};return{...s,status:u.status||"Pending",assignee:u.assignee||"",remarks:u.remarks||"",resolved:u.resolved||null,ulog:u.log||[]}};
const all=()=>subs.map(tk).sort((a,b)=>b.created-a.created);
const bd=(s,userSide=false)=>{const label=userSide&&s==="Processing"?"Approved":s;return `<span class="badge ${s}">${label}</span>`};
const evs=t=>[{t:t.created,text:"Complaint submitted"},...t.ulog,...fups.filter(f=>f.ref==t.ref).map(f=>({t:f.t,text:"Follow-up from reporter: "+f.text}))].sort((a,b)=>a.t-b.t);
function toast(m,bad){const t=$("#toast");t.textContent=m;t.className="show"+(bad?" err":"");clearTimeout(tt);tt=setTimeout(()=>t.className="",4500)}

async function init(){
  try{db=await claude.use("db");user=await claude.use("user")}catch(e){}
  if(!db){loaded=true;render();return}
  const t=setTimeout(()=>{loaded=true;render()},10000),er=()=>{loaded=true;render()};
  try{db.collection("submissions").onSnapshot(s=>{clearTimeout(t);subs=s.docs.map(d=>({...d.data(),ref:d.id}));loaded=true;refresh();syncUpdates()},er)}catch(e){er()}
  try{db.collection("updates").onSnapshot(s=>{ups={};s.docs.forEach(d=>ups[d.id]=d.data());refresh()},()=>syncUpdates())}catch(e){}
  db.collection("followups").onSnapshot(s=>{fups=s.docs.map(d=>d.data());refresh()},()=>{});
  if(!pollTimer)pollTimer=setInterval(syncUpdates,2500);
  syncUpdates();
  try{canW=await user.canEdit()}catch(e){}
}
async function syncUpdates(){
  if(!db||pollBusy)return;
  pollBusy=true;let changed=false;
  try{
    const col=db.collection("updates");
    let snap=null;try{if(typeof col.get=="function")snap=await col.get()}catch(e){}
    if(snap&&Array.isArray(snap.docs)){
      const next={};snap.docs.forEach(d=>next[d.id]=d.data());
      changed=JSON.stringify(ups)!==JSON.stringify(next);if(changed)ups=next;
    }else{
      const refs=[...new Set([...subs.map(s=>s.ref),trRef,cur&&cur.ref,...Object.keys(ups)].filter(Boolean))];
      const rows=await Promise.all(refs.map(async ref=>{try{const d=await db.doc("updates/"+ref).get();return{ref,data:d&&d.exists?d.data():null}}catch(e){return{ref,error:true}}}));
      rows.forEach(x=>{if(x.error)return;const prev=ups[x.ref]||null;if(JSON.stringify(prev)!==JSON.stringify(x.data))changed=true;if(x.data)ups[x.ref]=x.data;else delete ups[x.ref]});
    }
    if(changed)refresh();
  }finally{pollBusy=false}
}
function refresh(){
  const d=$("#dlg");
  if(d.open){if(cur&&(cur.m=="u"||cur.m=="t")){const draft=d.querySelector("#fu")?.value||"";dlg(cur.ref,cur.m,1);const fu=d.querySelector("#fu");if(fu)fu.value=draft}return}
  if(view=="home"||view=="submit"||view=="login")return nav();
  if(view=="track"){const draft=$("#fu")?.value||"";showTrack();const fu=$("#fu");if(fu)fu.value=draft;return nav()}
  if(view=="scan")return nav();
  if(view=="mr"||view=="mc"){flt();return nav()}
  render();
}

function nav(){
  const ad=AV.includes(view),c=s=>all().filter(t=>t.status==s).length;
  $("#logoutBtn").hidden=!admin;
  $("#tabs").innerHTML=(ad?ADM:USR).map(([k,l])=>`<button data-v="${k}" class="${view==k?"on":""}">${l}${ST.includes(k)?`<em>${c(k)}</em>`:""}</button>`).join("");
  document.querySelectorAll("#tabs button").forEach(b=>b.onclick=()=>go(b.dataset.v));
}
function go(v){
  stopQrScan();
  qrPublic=false;
  qrSnapshot=null;
  if(v=="out"){admin=false;try{sessionStorage.removeItem("cics_adm")}catch(e){}v="home";toast("You have been logged out securely.")}
  view=v;try{history.replaceState(null,"",v=="login"?"#admin-login":"#")}catch(e){}
  window.scrollTo(0,0);render();
}
function render(){
  if(AV.includes(view)&&!admin)view="login";
  const ad=AV.includes(view),b=$("#sideBtn");
  document.body.classList.toggle("landing",view=="home");
  document.body.classList.toggle("admin-login",view=="login");
  document.body.classList.toggle("qr-public-page",view=="track"&&qrPublic);
  b.textContent=ad?"\u21c4 User Side":"\u21c4 Admin Side";
  b.onclick=()=>go(ad?"submit":admin?"ov":"login");
  $("#homeBtn").onclick=()=>go("home");
  $("#sub").textContent=ad?"Admin Dashboard  |  Manage waste complaints":"BSU Malvar Campus  |  College of Informatics and Computing Sciences";
  nav();
  let h="";
  if(!db&&loaded&&view!="home")h+=`<div class="note">The shared database is not available right now. Please open this page while signed in to claude.ai.</div>`;
  if(ad&&!canW)h+=`<div class="note">Your account has view-only access, so admin changes cannot be saved. Open the page as its owner or an editor.</div>`;
  const V={home:vHome,submit:vSubmit,track:vTrack,scan:vScan,all:()=>vList("All"),Pending:()=>vList("Pending"),Processing:()=>vList("Processing"),Resolved:()=>vList("Resolved"),Rejected:()=>vList("Rejected"),login:vLogin,ov:vOv,mr:()=>vFilter("Manage Reports","Search, filter and review every submitted report. Select one to update its status, add remarks, approve, reject or delete it.",fl),mc:()=>vFilter("Manage Complaints","Approve, reject, update status and add remarks. Select a complaint to manage it.",mcf),cm:vCm,rp:vRp};
  h+=(!loaded&&view!="home"&&view!="submit"&&view!="login")?`<div class="card mut">Loading complaints…</div>`:V[view]();
  $("#view").innerHTML=h;
  const H={home:bindHome,submit:()=>{tried=false;$("#sb").onclick=submit;$("#f_file").onchange=prev;$("#f_anonymous").onchange=()=>{const anonymous=$("#f_anonymous").checked;$("#f_by").disabled=anonymous;if(anonymous)$("#f_by").value="";if(tried)showErr()};REQ.forEach(([id])=>{const e=$("#"+id);if(e){e.addEventListener("input",()=>{if(tried)showErr()});e.addEventListener("change",()=>{if(tried)showErr()})}});$("#f_by").addEventListener("input",()=>{if(tried)showErr()})},track:bindTrack,scan:bindQrScan,all:rows,Pending:rows,Processing:rows,Resolved:rows,Rejected:rows,login:bindLogin,ov:rows,mr:bindF,mc:bindF,cm:bindCm,rp:()=>$("#csv").onclick=csv};
  H[view]();syncTheme();
}

/* ---------- LANDING PAGE ---------- */
const INFO={
"lp-obj":{t:"About",s:"What this system is built to do for the CICS department.",i:[
["\u25ce","Track every complaint","Systematically track all classroom waste complaints from the time they are reported until they are resolved."],
["\u25a6","One organized platform","Give students and teachers a single place to report, monitor and follow up on waste complaints."],
["\u2696","Action and accountability","Give designated personnel a dashboard that documents each status and resolution through visual reports."]]},
"lp-ben":{t:"Benefits",s:"Why use the system.",i:[
["\u26a1","Faster response","Complaints reach the right people right away, so problems are handled sooner."],
["\u25c9","Transparency","Reporters can see live status updates and admin remarks using their reference number."],
["\u2637","Organized records","Every complaint and action is documented in one place, with a full history."],
["\u2728","Cleaner classrooms","Quicker follow-up helps keep learning spaces clean, safe and pleasant."]]},
"lp-how":{t:"How it works",s:"Three simple steps from report to resolution.",i:[
["\u270e","1. Report","Submit a complaint and receive a unique reference number."],
["\u2315","2. Track","Check the status of your complaint at any time."],
["\u2713","3. Resolved","Administrators review, update and resolve it with remarks."]]}};
function setAct(k){document.querySelectorAll(".lx-links button").forEach(b=>b.classList.toggle("on",b.dataset.sc==k))}
function infoDlg(k){
  const d=$("#dlg"),x=INFO[k];if(!x)return;cur=null;
  d.innerHTML=`<h2>${x.t}</h2><p class="mut" style="margin:-4px 0 8px">${x.s}</p>${x.i.map(([ic,t,p])=>`<div class="info-i"><span class="ic">${ic}</span><div><h3>${t}</h3><p>${p}</p></div></div>`).join("")}<div class="row2" style="margin-top:16px"><button class="btn sec cl">Close</button></div>`;
  d.querySelector(".cl").onclick=()=>d.close();d.addEventListener("close",()=>setAct("top"),{once:true});d.showModal();
}
function vHome(){
  const lk=[["top","Home"],["lp-obj","About"],["lp-ben","Benefits"],["lp-how","How it works"]];
  return `<div class="lx-nav"><div class="lx-in"><div class="lx-bar">
<div class="lx-brand"><img class="lx-logo" src="bsu-logo.png" alt="Batangas State University seal" width="42" height="42"><span>Batangas State University  -  Malvar Campus</span></div>
<div class="lx-links" role="navigation" aria-label="Information">${lk.map(([id,t])=>`<button data-sc="${id}">${t}</button>`).join("")}</div>
<div class="lx-cta"><button class="lx-pill fill" data-go="user">User<span class="sd"> Side</span></button><button class="lx-pill" data-go="admin">Admin<span class="sd"> Side</span></button></div></div></div></div>
<section class="lx-top"><div class="lx-in"><div class="lx-hero"><div><p class="lx-eye">BSU Malvar Campus  -  College of Informatics and Computing Sciences</p><h1>CICS Waste Complaint Tracking System</h1></div>
<div class="lx-side"><span class="lx-ico"></span><p>A centralized platform where students and teachers report waste-related concerns in CICS classrooms, and administrators act on them until every complaint is resolved.</p><button class="lx-link" data-sc="lp-obj">Learn more</button></div></div>
</div></section>
`;
}
function bindHome(){
  document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>go(b.dataset.go=="admin"?(admin?"ov":"login"):"submit"));
  document.querySelectorAll("[data-sc]").forEach(b=>b.onclick=()=>{const k=b.dataset.sc;setAct(k);if(k=="top")window.scrollTo({top:0,behavior:"smooth"});else infoDlg(k)});
  setAct("top");
  const x=document.querySelector(".lx-x");if(x)x.onclick=()=>x.parentElement.remove();
}

/* ---------- USER SIDE ---------- */
function vSubmit(){return `<div class="card"><h2>Submit a waste complaint</h2>
<p class="mut">Report a waste problem in a CICS classroom. A unique reference number will be generated so you can track your complaint.</p>
<div class="grid g2">
<div><label for="f_by">Your name</label><input id="f_by" placeholder="Enter your name" autocomplete="name"><label style="display:flex;align-items:center;gap:8px;margin-top:8px"><input type="checkbox" id="f_anonymous" style="width:auto;margin:0"> Anonymous</label></div>
<div><label>I am a</label><select id="f_role" required><option value="" selected disabled hidden>Role</option><option>Student</option><option>Teacher</option></select></div>
<div><label>CICS ROOM</label><select id="f_room" required><option value="" selected disabled hidden>Select Room</option>${ROOMS.map(r=>`<option value="${esc(r)}">${esc(ROOM_LABELS[r]||r)}</option>`).join("")}</select></div>
<div><label>Type of complaint</label><select id="f_cat" required><option value="" selected disabled hidden>Select category</option>${CATS.map(r=>`<option>${r}</option>`).join("")}</select></div>
<div><label>Priority</label><select id="f_pri"><option selected>Normal</option><option>Urgent</option></select></div></div>
<div style="margin-top:14px"><label>Description</label><textarea id="f_desc" placeholder="Describe the problem�"></textarea></div>
<div style="margin-top:14px"><label>Attach file (picture or evidence, optional)</label><input type="file" id="f_file" accept="image/*" multiple><p class="mut" style="margin:6px 0 0">Attach up to 3 pictures as evidence of the waste problem.</p><div class="proofs" id="f_prev"></div></div>
<p class="hide" id="err" style="color:var(--bad)">Please fill in your name, role, classroom, category and description.</p>
<div style="margin-top:14px"><button class="btn" id="sb">Submit complaint</button></div><div id="done"></div></div>`}
let tried=false;
const REQ=[["f_role","role"],["f_room","classroom"],["f_cat","category"]];
const missing=()=>[...($("#f_anonymous")?.checked||$("#f_by")?.value.trim()?[]:["name"]),...REQ.filter(([id])=>!($("#"+id)?.value||"").trim()).map(x=>x[1])];
function showErr(){
  const m=missing(),e=$("#err");if(!e)return;
  if(m.length){e.textContent="Please fill in your "+(m.length>1?m.slice(0,-1).join(", ")+" and "+m[m.length-1]:m[0])+".";e.classList.remove("hide")}
  else e.classList.add("hide");
}
async function submit(){
  const by=$("#f_anonymous").checked?"Anonymous":$("#f_by").value.trim(),desc=$("#f_desc").value.trim();
  if(missing().length){tried=true;showErr();return}
  if(!db){toast("The database is unavailable.",1);return}
  $("#err").classList.add("hide");$("#sb").disabled=true;
  try{
    let ref;
    for(let i=0;i<12;i++){
      const c=Array.from({length:6},()=>"ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.random()*31|0]).join("");
      ref="WM-"+new Date().toISOString().slice(2,10).replace(/-/g,"")+"-"+c;
      if(!(await db.doc("submissions/"+ref).get()).exists)break;
    }
    if(!ref||(await db.doc("submissions/"+ref).get()).exists)throw new Error("Could not create a unique complaint reference.");
    const created=Date.now(),room=$("#f_room").value,cat=$("#f_cat").value;
    const proofs=[],files=[...($("#f_file")?.files||[])].slice(0,3);
    if(files.length){let as=null;try{as=await claude.use("assets")}catch(e){}
      if(!as)toast("Photo upload is not available for your account, so the complaint was sent without photos.",1);
      else{try{for(const f of files)proofs.push((await as.upload(await shrink(f))).id)}catch(e){toast("Some photos could not be uploaded.",1)}}}
    await db.doc("submissions/"+ref).set({id:ref,created,by,role:$("#f_role").value,room,cat,pri:$("#f_pri").value,desc,proofs});
    $("#f_anonymous").checked=false;$("#f_by").disabled=false;$("#f_by").value="";$("#f_desc").value="";$("#f_file").value="";$("#f_prev").innerHTML="";
    $("#done").innerHTML=`<div class="ok"><b>Complaint submitted!</b><br>Your reference number:<br><span class="ref">${ref}</span><br><span class="mut">Keep this number to track your complaint.</span><div class="qrbox" style="margin-top:12px"><div class="qr" data-ref="${ref}" data-room="${esc(room)}" data-cat="${esc(cat)}" data-created="${created}" data-status="Pending"></div><div><b>Documentation QR</b><p class="mut">Save this QR for your records. Scanning it shows the complaint details.</p><button class="btn sec" id="qrdl">Download QR</button></div></div><div class="row2" style="margin-top:10px"><button class="btn" id="gt">Track this complaint</button></div></div>`;
    const qr=$("#done .qr");drawQR(qr);$("#gt").onclick=()=>{trRef=ref;go("track")};$("#qrdl").onclick=()=>saveQR(ref,$("#done"));
  }catch(e){toast("Could not submit. Your account needs contributor access to the shared database.",1)}
  $("#sb").disabled=false;
}
function vTrack(){return qrPublic?`<div class="card qr-public"><img class="qr-public-logo" src="bsu-logo.png" alt="Batangas State University official seal"><h1>CICS Waste Complaint Tracking System</h1><div id="trres"><p class="mut">Loading complaint information…</p></div></div>`:`<div class="card"><h2>Track your complaint</h2><div class="row2"><input id="tr" style="flex:1;min-width:200px" placeholder="Enter reference number, e.g. WM-261121-AB3K" value="${esc(trRef)}"><button class="btn" id="trb">Track</button></div></div><div id="trres"></div>`}
function bindTrack(){
  if(!qrPublic){$("#trb").onclick=()=>{trRef=$("#tr").value.replace(/\s+/g,"").toUpperCase();$("#tr").value=trRef;showTrack()};$("#tr").onkeydown=e=>{if(e.key=="Enter")$("#trb").click()}}
  showTrack();
}
function vScan(){return `<div class="card"><h2>Scan a QR code</h2><p class="mut">Point your camera at a complaint QR code. You can copy or save the complete scanned text.</p><video id="qrCamera" playsinline muted style="display:block;width:100%;max-width:520px;max-height:55vh;object-fit:cover;background:#171717;border-radius:12px;margin:12px auto"></video><p id="qrScanMsg" class="mut" role="status">Starting camera�</p><div id="qrScanResult" class="hide"><h3>Scanned text</h3><pre id="qrScanText" style="white-space:pre-wrap;overflow-wrap:anywhere;background:var(--pri2);padding:14px;border-radius:10px"></pre><div class="row2"><button class="btn" id="qrCopy">Copy</button><button class="btn sec" id="qrSave">Save</button></div></div></div>`}
function stopQrScan(){
  if(scanTimer){clearTimeout(scanTimer);scanTimer=null}
  if(scanStream){scanStream.getTracks().forEach(t=>t.stop());scanStream=null}
  const video=$("#qrCamera");if(video)video.srcObject=null;
}
async function bindQrScan(){
  scanText="";const msg=$("#qrScanMsg"),video=$("#qrCamera"),result=$("#qrScanResult");result.classList.add("hide");
  if(!("BarcodeDetector" in window)&&!window.jsQR){msg.textContent="QR scanning could not load. Check your internet connection and open Scan QR again.";return}
  if(!navigator.mediaDevices?.getUserMedia){msg.textContent="Camera access requires a secure connection (HTTPS) and a supported browser.";return}
  try{
    const detector="BarcodeDetector" in window?new BarcodeDetector({formats:["qr_code"]}):null,canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
    scanStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    video.srcObject=scanStream;await video.play();msg.textContent="Camera ready. Hold a complaint QR code in view.";
    const scan=async()=>{
      if(!scanStream)return;
      if(!video.videoWidth){scanTimer=setTimeout(scan,180);return}
      try{let value="";if(detector){const codes=await detector.detect(video);value=codes[0]?.rawValue||""}else{canvas.width=video.videoWidth;canvas.height=video.videoHeight;ctx.drawImage(video,0,0,canvas.width,canvas.height);value=window.jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,{inversionAttempts:"dontInvert"})?.data||""}if(value){scanText=value;$("#qrScanText").textContent=scanText;result.classList.remove("hide");msg.textContent="QR code scanned.";stopQrScan();return}}catch(e){}
      scanTimer=setTimeout(scan,180);
    };scan();
  }catch(e){stopQrScan();msg.textContent=e.name==="NotAllowedError"?"Camera permission was denied. Allow camera access and open Scan QR again.":"Could not start the camera. Check camera access and try again."}
  const copy=$("#qrCopy");copy.onclick=async()=>{try{await navigator.clipboard.writeText(scanText)}catch(e){const box=document.createElement("textarea");box.value=scanText;box.style.position="fixed";box.style.opacity="0";document.body.appendChild(box);box.select();document.execCommand("copy");box.remove()}};
  $("#qrSave").onclick=()=>{const blob=new Blob([scanText],{type:"text/plain;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="scanned-complaint.txt";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
}
function showTrack(){
  const r=$("#trres");if(!r)return;
  const ref=trRef;if(!ref){r.innerHTML="";return}
  const fail=m=>`<div class="card">${m}</div>`;
  let s=subs.find(x=>x.ref==ref);
  if(s){draw(s)}
  else if(!db){if(qrPublic&&qrSnapshot)drawSnapshot();else r.innerHTML=fail("The database is not available right now, so complaints cannot be searched.")}
  else{
    r.innerHTML=fail('<span class="mut">Searching\u2026</span>');
    db.doc("submissions/"+ref).get().then(d=>{
      if(trRef!==ref)return;
      if(d&&d.exists)draw({ref,...d.data()});
      else if(qrPublic&&qrSnapshot)drawSnapshot();else r.innerHTML=fail(`No complaint found for <b>${esc(ref)}</b>. Please check the reference number and try again.`);
    }).catch(()=>{if(trRef===ref){if(qrPublic&&qrSnapshot)drawSnapshot();else r.innerHTML=fail("Something went wrong while searching. Please try again.")}});
  }
  function drawSnapshot(){const s=qrSnapshot;if(!s||s.ref!==ref)return;r.innerHTML=`<div class="qr-details"><div><b>Complaint Type</b><span>CICS Waste Complaint</span></div><div><b>Reference Number</b><span>${esc(s.ref)}</span></div><div><b>Complaint ID</b><span>${esc(s.id||s.ref)}</span></div><div><b>Room</b><span>${esc(s.room||"")}</span></div><div><b>Category</b><span>${esc(s.category||"")}</span></div><div><b>Date Filed</b><span>${esc(s.filed?fmt(s.filed):"Unavailable")}</span></div><div><b>Current Status</b><span>${bd(s.status||"Pending",true)}</span></div></div>`}
  function draw(s){
    const show=()=>{if(trRef!==ref)return;try{const t=tk(s);if(qrPublic){r.innerHTML=`<div class="qr-details"><div><b>Complaint Type</b><span>CICS Waste Complaint</span></div><div><b>Reference Number</b><span>${esc(t.ref)}</span></div><div><b>Complaint ID</b><span>${esc(t.id||t.ref)}</span></div><div><b>Room</b><span>${esc(t.room||"")}</span></div><div><b>Category</b><span>${esc(t.cat||"")}</span></div><div><b>Date Filed</b><span>${esc(fmt(t.created))}</span></div><div><b>Current Status</b><span>${bd(t.status,true)}</span></div></div>`;return}r.innerHTML=`<div class="card" id="trc">${dHTML(t,"t")}</div>`;bindD($("#trc"),t,"t")}catch(e){r.innerHTML=fail("This complaint could not be displayed. Please try again.")}};
    if(!ups[ref]&&db)db.doc("updates/"+ref).get().then(u=>{if(u&&u.exists)ups[ref]=u.data()}).catch(()=>{}).then(show);else show();
  }
}
function vList(f){
  const l=all().filter(t=>f=="All"||t.status==f);
  return `<div class="card"><h2>${f=="All"?"All reports":f+" complaints"} (${l.length})</h2><p class="mut">Select a complaint to see its status and the admin’s updates. This list updates automatically.</p>${tbl(l)}</div>`;
}

/* ---------- SHARED ---------- */
function tbl(l,adm){return `<div class="scroll"><table><tr><th>Reference</th><th>Room</th><th>Type</th><th>Status</th><th>Filed</th>${adm?"":"<th>Admin update</th>"}</tr>${l.map(t=>`<tr class="row" data-ref="${t.ref}"><td><b>${t.ref}</b>${(t.proofs||[]).length?" ??":""}</td><td>${esc(t.room)}</td><td>${esc(t.cat)}</td><td>${bd(t.status,!adm&&!AV.includes(view))}</td><td>${fmt(t.created)}</td>${adm?"":`<td class="trunc">${esc(t.remarks||" - ")}</td>`}</tr>`).join("")||`<tr><td colspan="6" class="mut">No complaints found.</td></tr>`}</table></div>`}
function rows(){document.querySelectorAll("tr.row").forEach(r=>r.onclick=()=>dlg(r.dataset.ref,view=="mc"||view=="cm"?"m":AV.includes(view)?"r":"u"))}
function dHTML(t,m){
  return `<div class="row2" style="justify-content:space-between"><h2 style="margin:0">${t.ref}</h2>${bd(t.status,!AV.includes(view))}</div>
<p style="margin:8px 0"><b>${esc(t.cat)}</b>  |  ${esc(t.room)}  |  ${PRI(t.pri)=="Urgent"?'<b style="color:var(--bad)">Urgent</b>':"Normal"} priority</p><p>${esc(t.desc)}</p>
<p class="mut">Filed ${fmt(t.created)}${m=="m"||m=="r"?`<br>Reporter: ${esc(t.by)} (${esc(t.role)})`:""}${t.assignee?`<br>Assigned to: ${esc(t.assignee)}`:""}</p>
${t.remarks?`<div class="rem"><b>Admin remarks</b><br>${esc(t.remarks)}</div>`:""}
${(t.proofs||[]).length?`<b>Proof of complaint</b><div class="proofs">${t.proofs.map(id=>`<img src="${purl(id)}" alt="Proof photo" title="Click to enlarge">`).join("")}</div>`:""}
<b>Status history</b><div class="tl">${evs(t).filter(l=>!(l.text==="Complaint rejected"&&(m==="m"||m==="r"))).map(l=>`<div>${esc(l.text)}<small>${fmt(l.t)}</small></div>`).join("")}</div>
${m=="t"?`<label>Add a follow-up</label><textarea id="fu" style="min-height:60px" placeholder="Add details or ask for an update�"></textarea><div class="row2" style="margin-top:10px"><button class="btn" id="fub">Send follow-up</button></div>`:m=="u"?`<div class="row2" style="margin-top:10px"><button class="btn sec cl">Close</button></div>`
:m=="m"?`<hr><div class="grid g2"><div><label>Status</label><select id="ms">${ST.filter(s=>s!="Rejected").map(s=>`<option ${s==t.status?"selected":""}>${s}</option>`).join("")}</select></div></div><label style="margin-top:10px">Remarks (visible to the reporter)</label><textarea id="mrk" style="min-height:70px">${esc(t.remarks)}</textarea><div class="row2" style="margin-top:12px;align-items:center;gap:8px"><button class="btn sec" id="msv">Save update</button><button class="btn bad" id="mno">Reject</button><button class="btn sec cl">Close</button></div>`
:`<div class="row2" style="margin-top:12px">${view=="ov"?"":`<button class="btn" id="mgo">Manage this complaint</button><button class="btn bad" id="mdel">Delete</button>`}<button class="btn sec cl">Close</button></div>`}`;
}
const purl=id=>String(id).startsWith("data:")?id:"/_blob/"+id;
function prev(){
  const f=[...$("#f_file").files];if(f.length>3)toast("Only the first 3 photos will be attached.");
  $("#f_prev").innerHTML=f.slice(0,3).map(x=>`<img src="${URL.createObjectURL(x)}" alt="Selected photo">`).join("");
}
function shrink(file){return new Promise((ok,no)=>{const u=URL.createObjectURL(file),im=new Image();
  im.onload=()=>{const k=Math.min(1,1280/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext("2d").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>b?ok(b):no(),"image/jpeg",.82)};
  im.onerror=()=>{URL.revokeObjectURL(u);no()};im.src=u})}
function qrText(el){
  const ref=el.dataset.ref||"",t=all().find(x=>x.ref==ref)||{};
  const filed=t.created?new Date(t.created).toISOString():new Date(Number(el.dataset.created)||Date.now()).toISOString();
  const params=new URLSearchParams({ref,id:t.id||ref,room:t.room||el.dataset.room||"",category:t.cat||el.dataset.cat||"",filed,status:t.status||el.dataset.status||"Pending"});
  return `${SITE}#track?${params}`;
}
function drawQR(el){
  el.innerHTML="";
  try{el.dataset.qrText=qrText(el);new QRCode(el,{text:el.dataset.qrText,width:220,height:220,colorDark:"#40101f",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.Q})}catch(e){el.innerHTML='<span class="mut" style="line-height:1.4">QR unavailable</span>'}
}
async function saveQR(ref,root){
  const src=root.querySelector(".qr canvas")||root.querySelector(".qr img");
  if(!src){toast("The QR is not ready yet.",1);return}
  const n=src.naturalWidth||src.width||220,k=4,c=document.createElement("canvas");c.width=(n+40)*k;c.height=c.width+80;
  const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.imageSmoothingEnabled=false;x.drawImage(src,20*k,20*k,n*k,n*k);
  x.fillStyle="#5a1d2f";x.font="bold 44px sans-serif";x.textAlign="center";x.fillText(ref,c.width/2,c.height-28);
  c.toBlob(async b=>{if(!b){toast("Could not create the QR image.",1);return}const filename="complaint-"+ref+"-qr.png";let dl=null;try{dl=await claude.use("downloads")}catch(e){}
    if(dl){try{await dl.save({filename,data:b});return}catch(e){}}
    try{const url=URL.createObjectURL(b),a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){toast("Could not download the QR image.",1)}},"image/png");
}
function dlg(ref,m,keep){
  const s=subs.find(x=>x.ref==ref);if(!s)return;const t=tk(s),d=$("#dlg");
  cur={ref,m};d.innerHTML=dHTML(t,m);bindD(d,t,m);if(!keep)d.showModal();
}
$("#dlg").onclose=()=>cur=null;
function bindD(r,t,m){
  const g=s=>r.querySelector(s);
  r.querySelectorAll(".cl").forEach(b=>b.onclick=()=>$("#dlg").close());
  r.querySelectorAll(".qr").forEach(drawQR);
  r.querySelectorAll("[data-qr]").forEach(b=>b.onclick=()=>saveQR(b.dataset.qr,r));
  r.querySelectorAll(".proofs img").forEach(i=>i.onclick=()=>i.classList.toggle("big"));
  if(g("#fub"))g("#fub").onclick=async()=>{const x=g("#fu").value.trim();if(!x)return;try{await db.collection("followups").add({ref:t.ref,t:Date.now(),text:x});g("#fu").value="";toast("Follow-up sent.");if(view=="track")showTrack()}catch(e){toast("Could not send the follow-up.",1)}};
  if(g("#mno"))g("#mno").onclick=()=>upd(t,"Rejected");
  if(g("#msv"))g("#msv").onclick=()=>upd(t);
  if(g("#mgo"))g("#mgo").onclick=()=>{$("#dlg").close();dlg(t.ref,"m")};
  if(g("#mdel"))g("#mdel").onclick=async e=>{
    if(!e.target.dataset.arm){e.target.dataset.arm=1;e.target.textContent="Confirm delete?";return}
    const b=e.currentTarget,id=String(t.ref||"");
    if(!id||!db){toast("Delete failed. The complaint could not be identified.",1);return}
    b.disabled=true;
    try{
      await db.collection("submissions").doc(id).delete();
      try{await db.collection("updates").doc(id).delete()}catch(x){}
      subs=subs.filter(s=>s.ref!==id);delete ups[id];fups=fups.filter(f=>f.ref!==id);
      $("#dlg").close();refresh();toast("Complaint deleted.");
    }catch(x){b.disabled=false;toast("Delete failed. The complaint is still listed; only admins can delete.",1)}
  };
}
async function upd(t,fs){
  if(!db){toast("The database is unavailable. The complaint was not updated.",1);return}
  if(!canW){toast("This account cannot save admin changes.",1);return}
  const st=fs||$("#ms").value,as=t.assignee||"",rm=$("#mrk")?.value.trim()||"";
  const u=ups[t.ref]||{},n=Date.now(),log=[...(u.log||[])];
  if(st!=t.status)log.push({t:n,text:fs=="Processing"?"Status set to Processing":fs=="Rejected"?"Complaint rejected":"Status changed to "+st});
  if(rm&&rm!=t.remarks)log.push({t:n,text:"Admin remark: "+rm});
  const saved={status:st,assignee:as,remarks:rm,resolved:st=="Resolved"?(u.resolved||n):null,log};
  try{await db.doc("updates/"+t.ref).set(saved);ups[t.ref]=saved;$("#dlg").close();toast(st=="Rejected"?"Complaint rejected and saved.":"Complaint updated and saved. The reporter sees this right away.");refresh()}
  catch(e){toast("Update failed. Only the page owner or editors can save admin changes.",1)}
}

/* ---------- ADMIN SIDE ---------- */
function vLogin(){
  if(admin)return `<div class="card" style="max-width:420px;margin:20px auto"><h2>Admin login</h2><p>You are already logged in.</p><button class="btn" id="toA">Go to dashboard</button></div>`;
  return `<div class="card" style="max-width:420px;margin:20px auto"><h2>Admin login</h2><p class="mut">Sign in with your administrator account to open the dashboard.</p>
<label for="lu">Email or username</label><input id="lu" autocomplete="username" placeholder="admin@bsu.edu.ph or admin">
<label for="lp" style="margin-top:12px">Password</label><div style="position:relative"><input id="lp" type="password" autocomplete="current-password" placeholder="Enter password" style="padding-right:76px"><button type="button" id="lshow" class="btn sec" style="position:absolute;right:4px;top:4px;padding:6px 10px;font-size:.8rem">Show</button></div>
<p class="hide" id="lerr" style="color:var(--bad);margin:8px 0 0">Incorrect email/username or password.</p>
<div class="row2" style="margin-top:14px"><button class="btn" id="lgo">Login</button></div>
<p class="mut" style="margin-top:12px">Demo account: username <b>admin</b>, password <b>admin123</b></p></div>`}
function bindLogin(){
  if($("#toA")){$("#toA").onclick=()=>go("ov");return}
  const tryL=()=>{const u=$("#lu").value.trim().toLowerCase(),p=$("#lp").value;
    if((u=="admin"||u=="admin@bsu.edu.ph")&&p=="admin123"){admin=true;try{sessionStorage.setItem("cics_adm","1")}catch(e){}go("ov")}else $("#lerr").classList.remove("hide")};
  $("#lgo").onclick=tryL;$("#lp").onkeydown=$("#lu").onkeydown=e=>{if(e.key=="Enter")tryL()};
  $("#lshow").onclick=()=>{const i=$("#lp"),h=i.type=="password";i.type=h?"text":"password";$("#lshow").textContent=h?"Hide":"Show"};
  
}
function stats(l){const c=s=>l.filter(t=>t.status==s).length,x=(n,t,k)=>`<div class="stat" style="--k:${k||"#8c2f42"}"><b ${k?`style="color:${k}"`:""}>${n}</b><span>${t}</span></div>`;
  return `<div class="grid g5" style="margin-bottom:16px">${x(l.length,"Total complaints")}${x(c("Pending"),"Pending",COL.Pending)}${x(c("Processing"),"Processing",COL.Processing)}${x(c("Resolved"),"Resolved",COL.Resolved)}${x(c("Rejected"),"Rejected",COL.Rejected)}</div>`}
function vOv(){const l=all();return stats(l)+`<div class="card"><h2>Recent complaints</h2>${tbl(l.slice(0,8),1)}</div>`}
function vFilter(t,d,f){return `<div class="card"><h2>${t} (<span id="cnt">0</span>)</h2><p class="mut">${d}</p>
<div class="row2" style="margin-bottom:12px"><input id="q" style="flex:2;min-width:180px" placeholder="Search reference, room, name, description�" value="${esc(q)}"><select id="fl" style="flex:1;min-width:130px">${["All",...ST].map(s=>`<option ${s==f?"selected":""}>${s}</option>`).join("")}</select></div><div id="tb"></div></div>`}
function flt(){
  const f=view=="mc"?mcf:fl,l=all().filter(t=>(f=="All"||t.status==f)&&(!q||(t.ref+t.room+t.cat+t.by+t.desc).toLowerCase().includes(q.toLowerCase())));
  if(!$("#tb"))return;$("#tb").innerHTML=tbl(l,1);$("#cnt").textContent=l.length;rows();
}
function bindF(){$("#q").oninput=e=>{q=e.target.value;flt()};$("#fl").onchange=e=>{if(view=="mc")mcf=e.target.value;else fl=e.target.value;flt()};flt()}
let cmRoom="",cmFl="All";
function roomStats(){
  const l=all(),rs=[...ROOMS,...new Set(l.map(t=>t.room).filter(r=>!ROOMS.includes(r)))];
  return rs.map(r=>{const a=l.filter(t=>t.room==r),o=a.filter(t=>t.status=="Pending"||t.status=="Processing"),u=o.filter(t=>PRI(t.pri)=="Urgent");
    return{r,a,o,u,last:a[0]?a[0].created:0,lv:u.length?"Urgent":o.length?"Attention":"Clear"}});
}
function vCm(){
  const A=roomStats(),rs=A.filter(x=>cmFl=="All"||x.r.startsWith("CICS Room "+cmFl)),sel=A.find(x=>x.r==cmRoom);
  const k=(n,t,c)=>`<div class="stat" style="--k:${c}"><b>${n}</b><span>${t}</span></div>`,att=A.filter(x=>x.lv!="Clear").length;
  const fl=["All",...[1,2,3,4,5]];
  return `<div class="grid g5" style="margin-bottom:16px">${k(A.length,"Classrooms monitored","#8c2f42")}${k(att,"Need attention",COL.Pending)}${k(A.filter(x=>x.lv=="Urgent").length,"With urgent complaints","#b3261e")}${k(A.length-att,"Clear classrooms",COL.Resolved)}${k(A.reduce((s,x)=>s+x.o.length,0),"Open complaints",COL.Processing)}</div>
<div class="card"><div class="row2" style="justify-content:space-between;margin-bottom:14px"><div><h2 style="margin:0">Classroom monitoring</h2><p class="mut" style="margin:2px 0 0">Live status of every classroom. Select a room to see and manage its complaints.</p></div>
<select id="cmfl" style="width:auto;min-width:150px">${fl.map(f=>`<option value="${f}" ${f==cmFl?"selected":""}>${f=="All"?"All floors":["","1st","2nd","3rd","4th","5th"][f]+" floor"}</option>`).join("")}</select></div>
<div class="rg">${rs.map(x=>`<button class="room ${x.lv}${x.r==cmRoom?" sel":""}" data-room="${esc(x.r)}"><b>${esc(roomLabel(x.r))}</b><span class="badge ${x.lv=="Clear"?"Resolved":x.lv=="Attention"?"Pending":"Urgent"}">${x.lv=="Attention"?"Needs attention":x.lv}</span><small>${x.o.length} open  |  ${x.a.length} total</small><small>${x.last?"Last: "+fmt(x.last):"No complaints yet"}</small></button>`).join("")||'<p class="mut">No classrooms on this floor.</p>'}</div></div>
${sel?`<div class="card" id="cmp"><div class="row2" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">${esc(roomLabel(sel.r))}  -  complaints (${sel.a.length})</h2><button class="btn sec" id="cmx">Close</button></div>${tbl(sel.a,1)}</div>`:""}`;
}
function bindCm(){
  $("#cmfl").onchange=e=>{cmFl=e.target.value;render()};
  document.querySelectorAll(".room").forEach(b=>b.onclick=()=>{cmRoom=cmRoom==b.dataset.room?"":b.dataset.room;render();const p=$("#cmp");if(p)p.scrollIntoView({behavior:"smooth",block:"start"})});
  const x=$("#cmx");if(x)x.onclick=()=>{cmRoom="";render()};
  document.querySelectorAll("#cmp tr.row").forEach(r=>r.style.cursor="default");
}
function vRp(){
  const l=all(),c=s=>l.filter(t=>t.status==s).length,tot=l.length||1;
  const done=l.filter(t=>t.resolved),avg=done.length?done.reduce((a,t)=>a+(t.resolved-t.created),0)/done.length/36e5:0;
  let a=0;const seg=ST.map(s=>{const p=c(s)/tot*100,r=`${COL[s]} ${a}% ${a+p}%`;a+=p;return r}).join(",");
  const bc=CATS.map(k=>[k,l.filter(t=>t.cat==k).length]).filter(x=>x[1]),mx=Math.max(1,...bc.map(x=>x[1]));
  const br=[...new Set(l.map(t=>t.room))].map(k=>[k,l.filter(t=>t.room==k).length]).sort((x,y)=>y[1]-x[1]).slice(0,6);
  const days=[...Array(7)].map((_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-6+i);return d});
  const tr=days.map(d=>[d.toLocaleDateString("en-PH",{weekday:"short"}),l.filter(t=>{const x=new Date(t.created);x.setHours(0,0,0,0);return +x==+d}).length]),tm=Math.max(1,...tr.map(x=>x[1]));
  return `<div class="card"><h2>Summary report</h2><p>As of ${fmt(Date.now())}, <b>${l.length}</b> complaints have been filed: <b>${c("Pending")}</b> pending, <b>${c("Processing")}</b> processing, <b>${c("Resolved")}</b> resolved and <b>${c("Rejected")}</b> rejected. The resolution rate is <b>${Math.round(c("Resolved")/tot*100)}%</b>${avg?` and the average resolution time is <b>${avg.toFixed(1)} hours</b>`:""}.</p>
<button class="btn" id="csv">Download CSV report</button><textarea id="csvo" class="hide" readonly style="margin-top:12px;min-height:120px"></textarea></div>
<div class="grid g2"><div class="card"><h2>Status distribution</h2><div class="donutbox"><div class="donut" style="background:conic-gradient(${seg})"></div><div class="leg">${ST.map(s=>`<div><i style="background:${COL[s]}"></i>${s}: ${c(s)}</div>`).join("")}</div></div></div>
<div class="card"><h2>Complaints in the last 7 days</h2><div class="trend">${tr.map(x=>`<div>${x[1]}<i style="height:${x[1]/tm*70+2}px"></i>${x[0]}</div>`).join("")}</div></div>
<div class="card"><h2>By complaint type</h2>${bc.map(x=>`<div class="bar"><span>${x[0]}</span><i style="width:${x[1]/mx*100}%"></i><b>${x[1]}</b></div>`).join("")||`<p class="mut">No data yet.</p>`}</div>
<div class="card"><h2>Most affected locations</h2>${br.map(x=>`<div class="bar"><span>${x[0]}</span><i style="width:${x[1]/br[0][1]*100}%"></i><b>${x[1]}</b></div>`).join("")||`<p class="mut">No data yet.</p>`}</div></div>`;
}
async function csv(){
  const h=["Reference","Filed","Room","Type","Priority","Status","Assigned to","Reporter","Role","Description","Admin remarks"];
  const out=[h,...all().map(t=>[t.ref,new Date(t.created).toISOString(),t.room,t.cat,PRI(t.pri),t.status,t.assignee,t.by,t.role,t.desc,t.remarks])].map(r=>r.map(c=>'"'+String(c??"").replace(/"/g,'""')+'"').join(",")).join("\n");
  let dl=null;try{dl=await claude.use("downloads")}catch(e){}
  if(dl){try{await dl.save({filename:"cics-waste-complaints-report.csv",data:out});return}catch(e){}}
  const o=$("#csvo");o.value=out;o.classList.remove("hide");o.select();toast("Copy the CSV text from the box below.");
}
if(location.hash=="#admin-login")view="login";const qrHash=location.hash.match(/^#track\?(.*)$/i),legacyHash=location.hash.match(/^#track-(.+)$/i);if(qrHash){const p=new URLSearchParams(qrHash[1]);trRef=(p.get("ref")||p.get("id")||"").toUpperCase();qrSnapshot=trRef?{ref:trRef,id:p.get("id")||trRef,room:p.get("room")||"",category:p.get("category")||"",filed:p.get("filed")||"",status:p.get("status")||"Pending"}:null;qrPublic=!!trRef;view="track"}else if(legacyHash){trRef=legacyHash[1].toUpperCase();view="track"}
render();init();

