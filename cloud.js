/* Firebase connection for the site: entry code, teacher sign-in, saved games, class list, live rooms.
   firebaseConfig is public by design. Access is decided by the database rules (database.rules.json), not here.
   Never write the entry code, the teacher password or students' names in this repository. */
(() => {
"use strict";
firebase.initializeApp({
  apiKey: "AIzaSyDGTMCWdaNL6OTH8lfhZJkcFJm_4wflWWY",
  authDomain: "zirat-aramit.firebaseapp.com",
  databaseURL: "https://zirat-aramit-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "zirat-aramit",
  storageBucket: "zirat-aramit.firebasestorage.app",
  messagingSenderId: "324796284789",
  appId: "1:324796284789:web:1867adea876e24d13e9d3c"
});
const auth=firebase.auth(), db=firebase.database();
const clone=x=>JSON.parse(JSON.stringify(x));
const rand=()=>Math.random().toString(36).slice(2,10);
const ROOM_MAX_AGE=12*60*60*1000;
const timed=(p,ms=12000)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(Object.assign(new Error("timeout"),{code:"timeout"})),ms))]);
const denied=e=>/permission.denied/i.test(String(e&&(e.code||""))+" "+String(e&&(e.message||"")));

let uid=null, signing=null;
// the identity lives in one tab only, so closing the tab also ends a teacher's access on a shared computer
function signIn(){
  if(uid) return Promise.resolve(uid);
  if(!signing) signing=timed((async()=>{
    await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
    await new Promise(r=>{ const off=auth.onAuthStateChanged(()=>{ off(); r(); }); });
    if(!auth.currentUser) await auth.signInAnonymously();
    return uid=auth.currentUser.uid;
  })()).catch(e=>{ signing=null; throw e; });
  return signing;
}
// true: accepted, false: wrong code. Anything else (no internet) throws.
async function prove(where,secret){
  const id=await signIn();
  try{ await timed(db.ref(where+"/"+id).set(String(secret))); return true; }
  catch(e){ if(denied(e)) return false; throw e; }
}

const gameData=v=>({words:[],settings:{},...v});   // the database drops empty lists
const library={
  doc:id=>({ set:g=>timed(db.ref("library/"+id).set(clone(g))), delete:()=>timed(db.ref("library/"+id).remove()) }),
  async list(){ const v=(await timed(db.ref("library").once("value"))).val()||{}; return Object.entries(v).map(([id,g])=>({...gameData(g),id})); },
  watch(cb,fail){ const r=db.ref("library"), f=s=>cb(Object.entries(s.val()||{}).map(([id,g])=>({...gameData(g),id}))); r.on("value",f,fail); return ()=>r.off("value",f); }
};
const teacher={
  async get(k){ return (await timed(db.ref("teacher/"+k).once("value"))).val(); },
  set:(k,v)=>timed(db.ref("teacher/"+k).set(clone(v))),
  watch(k,cb,fail){ const r=db.ref("teacher/"+k), f=s=>cb(s.val()); r.on("value",f,fail); return ()=>r.off("value",f); }
};

/* rooms/<code>/state             the teacher's page -> everyone
   rooms/<code>/out/<topic>/<key> the teacher's page -> one student (question, result, sign-in answer)
   rooms/<code>/presence/<peer>   a student's page -> the teacher only */
async function join(code,host){
  const id=await signIn(), base=db.ref("rooms/"+code), peer=id+"_"+rand(), offs=[];
  let n=Date.now(), mine={}, gone=false;
  const listen=(ref,ev,f)=>{ ref.on(ev,f,()=>{}); offs.push(()=>ref.off(ev,f)); };
  const meRef=base.child("presence/"+peer), phaseRef=base.child("state/d/phase");
  if(host){
    const all=(await timed(db.ref("rooms").once("value"))).val()||{};
    for(const [c,r] of Object.entries(all)) if(c===code || !(Date.now()-(+r.created||0)<ROOM_MAX_AGE)) await timed(db.ref("rooms/"+c).remove());
    await timed(base.set({host:id,created:firebase.database.ServerValue.TIMESTAMP}));
  }
  // after a lost connection: announce ourselves again
  listen(db.ref(".info/connected"),"value",s=>{
    if(!s.val() || gone) return;
    if(host) phaseRef.onDisconnect().set("setup").catch(()=>{});
    else { meRef.onDisconnect().remove().catch(()=>{}); if(Object.keys(mine).length) meRef.set(clone(mine)).catch(()=>{}); }
  });
  return {
    on(topic,cb){
      if(host) return ()=>{};                       // students speak through presence only
      if(topic==="state"){ listen(base.child("state"),"value",s=>{ const v=s.val(); if(v&&v.d) cb({data:v.d}); }); return ()=>{}; }
      const r=base.child("out/"+topic), f=s=>{ const v=s.val(); if(v&&v.d) cb({data:v.d}); };
      listen(r,"child_added",f); listen(r,"child_changed",f); return ()=>{};
    },
    emit(topic,data){
      if(gone) return Promise.resolve();
      const v={n:++n,d:clone(data)};
      if(topic==="state") return base.child("state").set(v);
      const key = topic==="claimres" ? (String(data.nonce||"").replace(/[^a-z0-9]/gi,"")||"x") : encodeURIComponent(String(data.to||"x")).replace(/\./g,"%2E");
      return base.child("out/"+topic+"/"+key).set(v);
    },
    onPeers(cb){
      let before=new Set();
      listen(base.child("presence"),"value",s=>{
        const peers=Object.entries(s.val()||{}).map(([p,presence])=>({peer:p,isMe:false,kind:"viewer",presence}));
        const joined=peers.filter(p=>!before.has(p.peer)); before=new Set(peers.map(p=>p.peer));
        cb({peers,joined});
      });
      return ()=>{};
    },
    presence(patch){ if(gone) return Promise.resolve(); mine={...mine,...patch}; return meRef.set(clone(mine)); },
    async leave(){
      if(gone) return; gone=true; offs.forEach(f=>f());
      try{
        if(host){ await phaseRef.onDisconnect().cancel(); await timed(base.remove()); }
        else { await meRef.onDisconnect().cancel(); await timed(meRef.remove()); }
      }catch(e){}
    }
  };
}

window.arena={
  signIn, library, teacher, join,
  gate:code=>prove("gates",code),
  enter:code=>prove("members",code),
  adminLogin:pw=>prove("admins",pw),
  async stillAdmin(){ try{ await signIn(); await library.list(); return true; }catch(e){ return false; } },
  async adminLogout(){ try{ if(uid) await timed(db.ref("admins/"+uid).remove()); }catch(e){} }
};
})();
