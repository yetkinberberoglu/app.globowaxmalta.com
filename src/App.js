import { useState, useRef, useEffect } from "react";
import { supabase } from "./supabase";
import BUSINESS_CONFIG from "./config";

const { name: BIZ_NAME, nameShort, nameHighlight, tagline, phone: BIZ_PHONE,
  website: BIZ_WEBSITE, address: BIZ_ADDRESS, addressSub: BIZ_ADDRESS_SUB,
  primaryColor: PRIMARY, primaryDark: PRIMARY_DARK, managerPin: MANAGER_PIN,
  currency: CURRENCY, reportFooter: REPORT_FOOTER,
  readyMessage: READY_MSG, promoMessage: PROMO_MSG } = BUSINESS_CONFIG;

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const VEHICLE_CATEGORIES = [
  { id: "small",   label: "Small Car",          examples: "Hatchback, Mini, City Car" },
  { id: "sedan",   label: "Sedan / SUV",         examples: "Sedan, Big Sedan, SUV" },
  { id: "big_suv", label: "Big SUV / Small Van", examples: "Big SUV, Small Van" },
  { id: "big_van", label: "Big Van / Pick-Up",   examples: "Big Van, Pick-Up Truck" },
  { id: "luxury",  label: "Luxury Car",          examples: "Ferrari, Lamborghini, Bentley, Porsche" },
];
const VEHICLE_TYPES_BY_CAT = {
  small:   ["Hatchback","Mini","City Car"],
  sedan:   ["Sedan","Big Sedan","SUV"],
  big_suv: ["Big SUV","Small Van"],
  big_van: ["Big Van","Pick-Up Truck"],
  luxury:  ["Ferrari","Lamborghini","Bentley","Porsche","Maserati","Rolls Royce","McLaren","Aston Martin"],
};
const DEFAULT_SERVICES = [
  { id:"premium_wash", name:"In-Out Premium Wash", duration:60, pricingMode:"by_category_sub",
    subOptions:[
      {id:"inout",  label:"In & Out",    pricing:{small:35,sedan:40,big_suv:50,big_van:60,luxury:80}},
      {id:"inside", label:"Inside Only", pricing:{small:25,sedan:30,big_suv:30,big_van:60,luxury:60}},
      {id:"outside",label:"Outside Only",pricing:{small:25,sedan:30,big_suv:30,big_van:60,luxury:60}},
    ]},
  {id:"engine_cleaning",  name:"Engine Cleaning",       duration:30,  pricingMode:"flat", pricing:20},
  {id:"quick_wax",        name:"Quick Wax",            duration:45,  pricingMode:"by_category", pricing:{small:15,sedan:15,big_suv:15,big_van:20,luxury:30}},
  {id:"hand_wax",         name:"Hand Wax",             duration:90,  pricingMode:"by_category", pricing:{small:50,sedan:50,big_suv:50,big_van:75,luxury:100}},
  {id:"interior_clean",   name:"Interior Cleaning",    duration:90,  pricingMode:"flat", pricing:100, note:"Excluding seat wash"},
  {id:"seat_wash",        name:"Seat Wash",            duration:60,  pricingMode:"flat", pricing:25,  note:"Per seat"},
  {id:"headlight_restore",name:"Headlight Restoration",duration:45,  pricingMode:"flat", pricing:30,  note:"Per headlight"},
  {id:"pet_hair_removal", name:"Pet Hair Removal",     duration:60,  pricingMode:"flat", pricing:30},
];
const STATUS_CONFIG = {
  waiting:    {label:"Waiting",    color:"#f59e0b",bg:"rgba(245,158,11,0.15)", icon:"⏳"},
  in_progress:{label:"In Progress",color:"#3b82f6",bg:"rgba(59,130,246,0.15)", icon:"🔧"},
  ready:      {label:"Ready",      color:"#22c55e",bg:"rgba(34,197,94,0.15)",  icon:"✅"},
  delivered:  {label:"Delivered",  color:"#8b5cf6",bg:"rgba(139,92,246,0.15)",icon:"🏁"},
};
const PAYMENT_METHODS = [
  {id:"cash", label:"Cash",       icon:"💵"},
  {id:"card", label:"Card (POS)", icon:"💳"},
  {id:"split",label:"Cash + Card",icon:"💵💳"},
];
const DEFAULT_STAFF = [
  {id:"s1",name:"Martin",hourlyRate:10,active:true,pin:"1111"},
  {id:"s2",name:"Franco",hourlyRate:8, active:true,pin:"2222"},
];
// MANAGER_PIN from config
const DEFAULT_EXPENSE_CATEGORIES = ["Rent","Supplies","Utilities","Equipment","Other"];

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const toHHMM = iso => { if(!iso)return""; try{const d=new Date(iso);if(isNaN(d))return"";return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");}catch{return"";} };
const hhmmToISO = (hhmm,base) => { if(!hhmm)return null;const d=base?new Date(base):new Date();const[h,m]=hhmm.split(":");d.setHours(+h,+m,0,0);return d.toISOString(); };
const formatTime = v => { if(!v)return"—";if(/^\d{2}:\d{2}$/.test(v))return v;try{return new Date(v).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});}catch{return"—";} };
const formatDate = iso => { if(!iso)return"—";return new Date(iso).toLocaleDateString("en-GB",{day:"2-digit",month:"short"}); };
const timeAgo = iso => { const d=Math.floor((Date.now()-new Date(iso))/60000);if(d<1)return"just now";if(d<60)return d+"m ago";return Math.floor(d/60)+"h "+d%60+"m ago"; };
const genId = () => "GW-"+String(Math.floor(Math.random()*900)+100);
const todayKey = () => new Date().toISOString().slice(0,10);
const dateKey = d => new Date(d).toISOString().slice(0,10);
const getSvcPrice = (svc,catId,services) => {
  const def=services.find(s=>s.id===svc.id); if(!def)return null;
  if(def.pricingMode==="flat")return def.pricing;
  if(def.pricingMode==="by_category")return def.pricing[catId]||null;
  if(def.pricingMode==="by_category_sub"){const sub=def.subOptions?.find(s=>s.id===svc.subOption);return sub?sub.pricing[catId]:null;}
  if(def.pricingMode==="ceramic_tiers")return def.pricing[svc.tier]||null;
  return null;
};
const getSvcLabel = (svc,services) => {
  const def=services.find(s=>s.id===svc.id); if(!def)return svc.id;
  let l=def.name;
  if(svc.subOption){const sub=def.subOptions?.find(s=>s.id===svc.subOption);if(sub)l+=" ("+sub.label+")";}
  if(svc.tier)l+=" – "+svc.tier;
  if(svc.qty&&svc.qty>1)l+=" ×"+svc.qty;
  return l;
};
const calcVTotal = (v,services) => {
  if(v.price!=null)return v.price;
  const sv=v.services.reduce((s,svc)=>{const p=getSvcPrice(svc,v.vehicleCategory,services);return s+(p?p*(svc.qty||1):0);},0);
  const ex=(v.extras||[]).reduce((s,e)=>s+(parseFloat(e.price)||0),0);
  return sv+ex;
};

// ─── SMALL COMPONENTS ─────────────────────────────────────────────────────────
const StatusBadge = ({status,size}) => {
  const c=STATUS_CONFIG[status]||STATUS_CONFIG.waiting;
  return <span style={{background:c.bg,color:c.color,border:"1px solid "+c.color+"40",borderRadius:20,padding:size==="sm"?"2px 8px":"4px 12px",fontSize:size==="sm"?11:12,fontWeight:700,whiteSpace:"nowrap",display:"inline-flex",alignItems:"center",gap:4}}>{c.icon} {c.label}</span>;
};
const ProgressBar = ({status}) => {
  const steps=["waiting","in_progress","ready","delivered"]; const idx=steps.indexOf(status);
  return <div style={{display:"flex",alignItems:"center",marginTop:8}}>{steps.map((s,i)=>{const c=STATUS_CONFIG[s];const a=i<=idx;return(<div key={s} style={{display:"flex",alignItems:"center",flex:1}}><div style={{width:20,height:20,borderRadius:"50%",flexShrink:0,background:a?c.color:"#1f2937",border:"2px solid "+(a?c.color:"#374151"),display:"flex",alignItems:"center",justifyContent:"center",fontSize:9,color:"#000",boxShadow:a?"0 0 8px "+c.color+"60":"none"}}>{a&&"✓"}</div>{i<steps.length-1&&<div style={{height:2,flex:1,background:i<idx?STATUS_CONFIG[steps[i]].color:"#1f2937"}}/>}</div>);})}</div>;
};

// ─── PRICE MANAGER ────────────────────────────────────────────────────────────
function PriceManager({services,onSave,onClose}){
  const [draft,setDraft]=useState(JSON.parse(JSON.stringify(services)));
  const iS={background:"#0d1117",border:"1px solid #21262d",borderRadius:6,padding:"6px 10px",color:"#84cc16",fontSize:13,fontWeight:700,width:72,outline:"none",fontFamily:"inherit",textAlign:"right"};
  const cats={small:"Small",sedan:"Sedan/SUV",big_suv:"Big SUV/Van",big_van:"Big Van/PU",luxury:"Luxury"};
  const upFlat=(id,v)=>setDraft(d=>d.map(s=>s.id===id?{...s,pricing:v===""?"":Number(v)}:s));
  const upCat=(id,cat,v)=>setDraft(d=>d.map(s=>s.id===id?{...s,pricing:{...s.pricing,[cat]:v===""?null:Number(v)}}:s));
  const upSub=(id,sid,cat,v)=>setDraft(d=>d.map(s=>s.id!==id?s:{...s,subOptions:s.subOptions.map(sub=>sub.id!==sid?sub:{...sub,pricing:{...sub.pricing,[cat]:v===""?null:Number(v)}})}));
  const upCer=(id,tier,v)=>setDraft(d=>d.map(s=>s.id===id?{...s,pricing:{...s.pricing,[tier]:v===""?null:Number(v)}}:s));
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",zIndex:2000,display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,width:"100%",maxWidth:620,maxHeight:"90vh",overflow:"auto",padding:24}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
          <div style={{fontSize:17,fontWeight:800,color:"#e6edf3"}}>💰 Manage Prices</div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#7d8590",fontSize:22,cursor:"pointer"}}>✕</button>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:12}}>
          {draft.map(svc=>(
            <div key={svc.id} style={{background:"#0d1117",border:"1px solid #21262d",borderRadius:10,padding:14}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10,gap:8}}>
                <input style={{flex:1,background:"#161b22",border:"1px solid #21262d",borderRadius:6,padding:"6px 10px",color:"#e6edf3",fontSize:13,fontWeight:700,outline:"none",fontFamily:"inherit"}} value={svc.name} onChange={e=>setDraft(d=>d.map(s=>s.id===svc.id?{...s,name:e.target.value}:s))}/>
                <button onClick={()=>setDraft(d=>d.filter(s=>s.id!==svc.id))} style={{background:"rgba(239,68,68,0.1)",border:"1px solid rgba(239,68,68,0.2)",borderRadius:6,padding:"4px 8px",color:"#f87171",cursor:"pointer",fontSize:12,flexShrink:0}}>✕</button>
              </div>
              {svc.note&&<div style={{fontSize:11,color:"#7d8590",marginBottom:8}}>({svc.note})</div>}
              {svc.pricingMode==="flat"&&<div style={{display:"flex",alignItems:"center",gap:8}}><span style={{fontSize:12,color:"#7d8590"}}>€</span><input style={iS} type="number" value={svc.pricing??""} onChange={e=>upFlat(svc.id,e.target.value)}/></div>}
              {svc.pricingMode==="by_category"&&<div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:6}}>{Object.entries(cats).map(([cat,label])=>(<div key={cat} style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:"#161b22",borderRadius:6,padding:"6px 10px"}}><span style={{fontSize:11,color:"#7d8590"}}>{label}</span><div style={{display:"flex",alignItems:"center",gap:4}}><span style={{fontSize:11,color:"#7d8590"}}>€</span><input style={iS} type="number" value={svc.pricing[cat]??""} onChange={e=>upCat(svc.id,cat,e.target.value)}/></div></div>))}</div>}
              {svc.pricingMode==="by_category_sub"&&svc.subOptions.map(sub=>(<div key={sub.id} style={{marginBottom:8}}><div style={{fontSize:11,color:"#84cc16",fontWeight:700,marginBottom:5}}>{sub.label}</div><div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:5}}>{Object.entries(cats).map(([cat,label])=>(<div key={cat} style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:"#161b22",borderRadius:6,padding:"5px 10px"}}><span style={{fontSize:11,color:"#7d8590"}}>{label}</span><div style={{display:"flex",alignItems:"center",gap:4}}><span style={{fontSize:11,color:"#7d8590"}}>€</span><input style={iS} type="number" value={sub.pricing[cat]??""} onChange={e=>upSub(svc.id,sub.id,cat,e.target.value)}/></div></div>))}</div></div>))}
              {svc.pricingMode==="ceramic_tiers"&&<div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{[["1yr","1 Year"],["3yr","3 Years"],["5yr","5 Years"]].map(([tier,label])=>(<div key={tier} style={{display:"flex",alignItems:"center",gap:6,background:"#161b22",borderRadius:6,padding:"6px 10px"}}><span style={{fontSize:11,color:"#7d8590"}}>{label} €</span><input style={iS} type="number" value={svc.pricing[tier]??""} onChange={e=>upCer(svc.id,tier,e.target.value)}/></div>))}</div>}
            </div>
          ))}
        </div>
        <div style={{display:"flex",gap:10,marginTop:20}}>
          <button onClick={()=>setDraft(d=>[...d,{id:"custom_"+Date.now(),name:"New Service",duration:30,pricingMode:"flat",pricing:0}])} style={{flex:1,padding:"11px 0",background:"rgba(132,204,22,0.1)",border:"1px dashed rgba(132,204,22,0.4)",borderRadius:8,color:"#84cc16",cursor:"pointer",fontWeight:700,fontSize:13}}>+ Add Service</button>
          <button onClick={()=>{onSave(draft);onClose();}} style={{flex:2,padding:"11px 0",background:"#84cc16",border:"none",borderRadius:8,color:"#000",cursor:"pointer",fontWeight:800,fontSize:14}}>💾 Save Prices</button>
        </div>
      </div>
    </div>
  );
}

// ─── STAFF MANAGER ────────────────────────────────────────────────────────────
function StaffManager({staff,onSave,managerPin,onSaveManagerPin,onClose}){
  const [list,setList]=useState(JSON.parse(JSON.stringify(staff)));
  const [showPin,setShowPin]=useState({});
  const [mgrPin,setMgrPin]=useState(managerPin||"1234");
  const [showMgrPin,setShowMgrPin]=useState(false);

  const add=()=>setList(l=>[...l,{id:"s"+Date.now(),name:"",hourlyRate:10,active:true,pin:""}]);
  const upd=(id,k,v)=>setList(l=>l.map(s=>s.id===id?{...s,[k]:v}:s));
  const remove=id=>setList(l=>l.filter(s=>s.id!==id));
  const toggleShowPin=(id)=>setShowPin(p=>({...p,[id]:!p[id]}));

  const iS={background:"#0d1117",border:"1px solid #21262d",borderRadius:7,padding:"9px 12px",color:"#e6edf3",fontSize:13,outline:"none",fontFamily:"inherit"};

  const handleSave=()=>{
    onSave(list);
    if(onSaveManagerPin && mgrPin!==managerPin) onSaveManagerPin(mgrPin);
    onClose();
  };

  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",zIndex:2000,display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,width:"100%",maxWidth:480,maxHeight:"92vh",overflow:"auto",padding:24}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
          <div style={{fontSize:17,fontWeight:800,color:"#e6edf3"}}>👷 Staff Management</div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#7d8590",fontSize:22,cursor:"pointer"}}>✕</button>
        </div>

        {/* Manager PIN */}
        <div style={{background:"rgba(245,158,11,0.08)",border:"1px solid rgba(245,158,11,0.25)",borderRadius:10,padding:14,marginBottom:16}}>
          <div style={{fontSize:11,color:"#f59e0b",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em",marginBottom:8}}>🔑 Manager Password</div>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <input
              style={{...iS,flex:1,fontWeight:800,fontSize:15,letterSpacing:"0.1em",color:"#f59e0b"}}
              type={showMgrPin?"text":"password"}
              value={mgrPin}
              onChange={e=>setMgrPin(e.target.value)}
              placeholder="Enter manager password"
            />
            <button onClick={()=>setShowMgrPin(!showMgrPin)} style={{background:"none",border:"1px solid #21262d",borderRadius:7,padding:"8px 12px",color:"#7d8590",cursor:"pointer",fontSize:14}}>
              {showMgrPin?"🙈":"👁"}
            </button>
          </div>
          <div style={{fontSize:11,color:"#7d8590",marginTop:6}}>Letters and numbers allowed. Full system access.</div>
        </div>

        <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em",marginBottom:10}}>Staff Members</div>

        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          {list.map(s=>(
            <div key={s.id} style={{background:"#0d1117",border:"1px solid #21262d",borderRadius:12,padding:16}}>
              {/* Name + rate row */}
              <div style={{display:"grid",gridTemplateColumns:"1fr auto",gap:10,marginBottom:10}}>
                <input style={{...iS,fontWeight:700,fontSize:14}} value={s.name} onChange={e=>upd(s.id,"name",e.target.value)} placeholder="Staff name"/>
                <div style={{display:"flex",alignItems:"center",gap:4,background:"#161b22",border:"1px solid #21262d",borderRadius:7,padding:"0 10px"}}>
                  <span style={{fontSize:12,color:"#7d8590"}}>€</span>
                  <input style={{width:52,background:"none",border:"none",color:"#84cc16",fontWeight:800,fontSize:14,outline:"none",fontFamily:"inherit",textAlign:"center"}} type="number" value={s.hourlyRate} onChange={e=>upd(s.id,"hourlyRate",parseFloat(e.target.value)||0)}/>
                  <span style={{fontSize:11,color:"#7d8590"}}>/hr</span>
                </div>
              </div>

              {/* PIN row — now editable */}
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
                <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em",flexShrink:0,width:52}}>PASS</div>
                <input
                  style={{...iS,flex:1,fontWeight:800,fontSize:14,letterSpacing:"0.1em",color:"#84cc16"}}
                  type={showPin[s.id]?"text":"password"}
                  value={s.pin}
                  onChange={e=>upd(s.id,"pin",e.target.value)}
                  placeholder="Enter password"
                />
                <button onClick={()=>toggleShowPin(s.id)} style={{background:"none",border:"1px solid #21262d",borderRadius:7,padding:"8px 12px",color:"#7d8590",cursor:"pointer",fontSize:14}}>
                  {showPin[s.id]?"🙈":"👁"}
                </button>
              </div>

              {/* Status + delete row */}
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                <button onClick={()=>upd(s.id,"active",!s.active)} style={{flex:1,padding:"6px 0",background:s.active?"rgba(34,197,94,0.12)":"rgba(107,114,128,0.1)",border:"1px solid "+(s.active?"#22c55e":"#374151"),borderRadius:6,color:s.active?"#22c55e":"#7d8590",fontSize:12,fontWeight:700,cursor:"pointer"}}>
                  {s.active?"✅ Active":"⭕ Inactive"}
                </button>
                <button onClick={()=>remove(s.id)} style={{background:"rgba(239,68,68,0.1)",border:"1px solid rgba(239,68,68,0.2)",borderRadius:6,padding:"6px 12px",color:"#f87171",cursor:"pointer",fontSize:12,fontWeight:700}}>
                  🗑 Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        <button onClick={add} style={{width:"100%",marginTop:12,padding:"11px 0",background:"rgba(132,204,22,0.08)",border:"1px dashed rgba(132,204,22,0.4)",borderRadius:10,color:"#84cc16",cursor:"pointer",fontWeight:700,fontSize:13}}>
          ➕ Add New Staff Member
        </button>

        <div style={{display:"flex",gap:10,marginTop:14}}>
          <button onClick={onClose} style={{flex:1,padding:"11px 0",background:"transparent",border:"1px solid #21262d",borderRadius:8,color:"#7d8590",cursor:"pointer",fontWeight:600,fontSize:14}}>Cancel</button>
          <button onClick={handleSave} style={{flex:2,padding:"11px 0",background:"#84cc16",border:"none",borderRadius:8,color:"#000",cursor:"pointer",fontWeight:800,fontSize:14}}>💾 Save</button>
        </div>
      </div>
    </div>
  );
}

// ─── STAFF CLOCK VIEW (personel giriş/çıkış) ──────────────────────────────────
function StaffClockView({staffMember,timesheets,onSave,onBack,onDayClose}){
  const [now,setNow]=useState(new Date());
  const [confirm,setConfirm]=useState(null); // "in" | "out"

  // Live clock
  useState(()=>{ const t=setInterval(()=>setNow(new Date()),1000); return()=>clearInterval(t); });

  const today = todayKey();
  const todayRec = timesheets[today]?.[staffMember.id] || {};
  const isIn  = !!todayRec.start && !todayRec.end;
  const isDone= !!todayRec.start && !!todayRec.end;

  const calcHours=(start,end)=>{
    if(!start||!end)return 0;
    const[sh,sm]=start.split(":").map(Number);
    const[eh,em]=end.split(":").map(Number);
    const diff=(eh*60+em)-(sh*60+sm);
    return diff>0?Math.round(diff/60*100)/100:0;
  };
  const hours   = calcHours(todayRec.start, todayRec.end);
  const liveHours = isIn ? calcHours(todayRec.start, String(now.getHours()).padStart(2,"0")+":"+String(now.getMinutes()).padStart(2,"0")) : 0;

  const stamp=()=>String(now.getHours()).padStart(2,"0")+":"+String(now.getMinutes()).padStart(2,"0");

  const doClockIn=()=>{
    const t=stamp();
    const newRec={...(timesheets[today]||{}),[staffMember.id]:{start:t,name:staffMember.name,hourlyRate:staffMember.hourlyRate,lockedStart:true}};
    onSave(today,newRec);
    setConfirm(null);
  };
  const doClockOut=()=>{
    const t=stamp();
    const hrs=calcHours(todayRec.start,t);
    const newRec={...(timesheets[today]||{}),[staffMember.id]:{...todayRec,end:t,hours:hrs,lockedEnd:true}};
    onSave(today,newRec);
    setConfirm(null);
  };

  // Weekly hours
  const weeklyHours=Object.entries(timesheets).reduce((s,[k,rec])=>{
    const d=new Date(k+"T12:00:00"),n=new Date();
    const ws=new Date(n);ws.setDate(n.getDate()-(n.getDay()||7)+1);ws.setHours(0,0,0,0);
    return d>=ws&&rec[staffMember.id]?s+(rec[staffMember.id].hours||0):s;
  },0);

  // Recent days
  const recentDays=Object.entries(timesheets).filter(([,r])=>r[staffMember.id]).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,7).map(([d,r])=>({date:d,entry:r[staffMember.id]}));

  const timeStr=now.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
  const dateStr=now.toLocaleDateString("en-GB",{weekday:"long",day:"2-digit",month:"long"});

  return(
    <div style={{minHeight:"100vh",background:"#0d1117",fontFamily:"'Barlow',sans-serif",padding:20,display:"flex",flexDirection:"column",alignItems:"center"}}>
      <div style={{width:"100%",maxWidth:380,paddingTop:20}}>

        {/* Logo */}
        <div style={{textAlign:"center",marginBottom:24}}>
          <div style={{fontSize:24,fontWeight:900,color:"#e6edf3"}}>{nameShort.replace(nameHighlight,"")}<span style={{color:PRIMARY}}>{nameHighlight}</span></div>
          <div style={{fontSize:10,color:"#7d8590",letterSpacing:"0.15em",marginTop:2}}>STAFF PORTAL</div>
        </div>

        {/* Live clock */}
        <div style={{textAlign:"center",marginBottom:20}}>
          <div style={{fontSize:42,fontWeight:900,color:"#e6edf3",letterSpacing:"0.05em",fontVariantNumeric:"tabular-nums"}}>{timeStr}</div>
          <div style={{fontSize:13,color:"#7d8590",marginTop:4}}>{dateStr}</div>
        </div>

        {/* Staff card */}
        <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:20,padding:24,marginBottom:14,textAlign:"center"}}>
          <div style={{width:60,height:60,borderRadius:"50%",background:"rgba(132,204,22,0.15)",border:"3px solid #84cc16",display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,fontWeight:900,color:"#84cc16",margin:"0 auto 10px"}}>
            {staffMember.name.charAt(0).toUpperCase()}
          </div>
          <div style={{fontSize:20,fontWeight:900,color:"#e6edf3"}}>{staffMember.name}</div>

          {/* Today times — read only, locked */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:16}}>
            <div style={{background:"#0d1117",borderRadius:10,padding:"12px 10px",position:"relative"}}>
              <div style={{fontSize:10,color:"#7d8590",fontWeight:700,textTransform:"uppercase",marginBottom:4}}>Start Work</div>
              <div style={{fontSize:22,fontWeight:900,color:todayRec.start?"#22c55e":"#374151"}}>{todayRec.start||"—:——"}</div>
              {todayRec.start&&<div style={{fontSize:9,color:"#22c55e",marginTop:2}}>🔒 Locked</div>}
            </div>
            <div style={{background:"#0d1117",borderRadius:10,padding:"12px 10px"}}>
              <div style={{fontSize:10,color:"#7d8590",fontWeight:700,textTransform:"uppercase",marginBottom:4}}>End Work</div>
              <div style={{fontSize:22,fontWeight:900,color:todayRec.end?"#f59e0b":"#374151"}}>{todayRec.end||"—:——"}</div>
              {todayRec.end&&<div style={{fontSize:9,color:"#f59e0b",marginTop:2}}>🔒 Locked</div>}
            </div>
          </div>

          {/* Live hours while working */}
          {isIn&&(
            <div style={{marginTop:12,padding:"10px 14px",background:"rgba(59,130,246,0.1)",border:"1px solid rgba(59,130,246,0.25)",borderRadius:8,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span style={{fontSize:12,color:"#60a5fa",fontWeight:700}}>⏱ Working...</span>
              <span style={{fontSize:16,fontWeight:900,color:"#60a5fa"}}>{liveHours}h elapsed</span>
            </div>
          )}

          {/* Done summary */}
          {isDone&&(
            <div style={{marginTop:12,padding:"10px 14px",background:"rgba(132,204,22,0.08)",border:"1px solid rgba(132,204,22,0.2)",borderRadius:8,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span style={{fontSize:13,color:"#84cc16",fontWeight:700}}>✅ Shift complete</span>
              <span style={{fontSize:15,fontWeight:900,color:"#84cc16"}}>{hours}h</span>
            </div>
          )}

          {/* Action buttons */}
          <div style={{marginTop:16}}>
            {!todayRec.start&&(
              <button onClick={()=>setConfirm("in")} style={{width:"100%",padding:"18px 0",background:"#22c55e",border:"none",borderRadius:14,color:"#000",fontSize:20,fontWeight:900,cursor:"pointer",letterSpacing:"0.03em",boxShadow:"0 4px 20px rgba(34,197,94,0.3)"}}>
                🟢 START WORK
              </button>
            )}
            {isIn&&(
              <button onClick={()=>setConfirm("out")} style={{width:"100%",padding:"18px 0",background:"#f59e0b",border:"none",borderRadius:14,color:"#000",fontSize:20,fontWeight:900,cursor:"pointer",letterSpacing:"0.03em",boxShadow:"0 4px 20px rgba(245,158,11,0.3)"}}>
                🟡 END WORK
              </button>
            )}
            {isDone&&(
              <div style={{padding:"14px 0",color:"#7d8590",fontSize:13}}>Shift recorded. See you tomorrow! 👋</div>
            )}
          </div>
        </div>

        {/* Weekly */}
        <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:14,padding:16,marginBottom:14}}>
          <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>This Week</div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span style={{fontSize:13,color:"#e6edf3"}}>Hours worked</span>
            <span style={{fontSize:22,fontWeight:900,color:"#84cc16"}}>{weeklyHours.toFixed(1)}h</span>
          </div>
        </div>

        {/* Recent */}
        {recentDays.length>0&&(
          <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:14,padding:16,marginBottom:14}}>
            <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>Recent Days</div>
            {recentDays.map(({date,entry})=>(
              <div key={date} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0",borderBottom:"1px solid #21262d"}}>
                <span style={{fontSize:12,color:"#7d8590"}}>{new Date(date+"T12:00:00").toLocaleDateString("en-GB",{weekday:"short",day:"2-digit",month:"short"})}</span>
                <span style={{fontSize:12,color:"#e6edf3"}}>{entry.start||"—"} → {entry.end||"—"}</span>
                <span style={{fontSize:12,fontWeight:700,color:"#84cc16"}}>{entry.hours?entry.hours+"h":"—"}</span>
              </div>
            ))}
          </div>
        )}

        <button onClick={onBack} style={{width:"100%",padding:"14px 0",background:"#ef4444",border:"none",borderRadius:10,color:"#fff",cursor:"pointer",fontWeight:800,fontSize:15,fontFamily:"inherit",letterSpacing:"0.02em",marginTop:4}}>🔒 Logout</button>
        <button onClick={onDayClose} style={{width:"100%",padding:"12px 0",background:"rgba(239,68,68,0.15)",border:"1px solid rgba(239,68,68,0.4)",borderRadius:10,color:"#f87171",cursor:"pointer",fontWeight:700,fontSize:13,fontFamily:"inherit",marginTop:8}}>🔒 Close Day & Print Report</button>
      </div>

      {/* Confirm dialog */}
      {confirm&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",zIndex:9000,display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
          <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,padding:28,width:"100%",maxWidth:320,textAlign:"center"}}>
            <div style={{fontSize:40,marginBottom:12}}>{confirm==="in"?"🟢":"🟡"}</div>
            <div style={{fontSize:18,fontWeight:800,color:"#e6edf3",marginBottom:6}}>{confirm==="in"?"Start Work?":"End Work?"}</div>
            <div style={{fontSize:28,fontWeight:900,color:confirm==="in"?"#22c55e":"#f59e0b",marginBottom:6}}>{timeStr.slice(0,5)}</div>
            <div style={{fontSize:13,color:"#7d8590",marginBottom:20}}>This time will be locked and cannot be changed.</div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setConfirm(null)} style={{flex:1,padding:"12px 0",background:"transparent",border:"1px solid #21262d",borderRadius:8,color:"#7d8590",cursor:"pointer",fontWeight:600,fontSize:14}}>Cancel</button>
              <button onClick={confirm==="in"?doClockIn:doClockOut} style={{flex:2,padding:"12px 0",background:confirm==="in"?"#22c55e":"#f59e0b",border:"none",borderRadius:8,color:"#000",cursor:"pointer",fontWeight:800,fontSize:14}}>
                Confirm {confirm==="in"?"Start":"End"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Timesheet({staff,timesheets,onSave,onClose}){
  const today=todayKey();
  const [date,setDate]=useState(today);
  const getEntries=(d)=>staff.filter(s=>s.active).map(s=>({
    staffId:s.id, name:s.name, hourlyRate:s.hourlyRate,
    start:(timesheets[d]||{})[s.id]?.start||"",
    end:(timesheets[d]||{})[s.id]?.end||"",
    note:(timesheets[d]||{})[s.id]?.note||"",
  }));
  const [entries,setEntries]=useState(()=>getEntries(today));
  const upd=(i,k,v)=>setEntries(e=>e.map((x,j)=>j===i?{...x,[k]:v}:x));
  const calcHours=(start,end)=>{
    if(!start||!end)return 0;
    const[sh,sm]=start.split(":").map(Number);
    const[eh,em]=end.split(":").map(Number);
    const diff=(eh*60+em)-(sh*60+sm);
    return diff>0?Math.round(diff/60*100)/100:0;
  };
  const iS={background:"#0d1117",border:"1px solid #21262d",borderRadius:6,padding:"7px 8px",color:"#e6edf3",fontSize:13,outline:"none",fontFamily:"inherit",colorScheme:"dark"};
  const totalCost=entries.reduce((s,e)=>{const h=calcHours(e.start,e.end);return s+(h*e.hourlyRate);},0);
  const handleSave=()=>{
    const rec={};
    entries.forEach(e=>{if(e.start||e.end)rec[e.staffId]={start:e.start,end:e.end,note:e.note,hours:calcHours(e.start,e.end),hourlyRate:e.hourlyRate,name:e.name};});
    onSave(date,rec);
    onClose();
  };
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",zIndex:2000,display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,width:"100%",maxWidth:560,maxHeight:"92vh",overflow:"auto",padding:24}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
          <div style={{fontSize:17,fontWeight:800,color:"#e6edf3"}}>🕐 Staff Timesheet</div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#7d8590",fontSize:22,cursor:"pointer"}}>✕</button>
        </div>
        <div style={{marginBottom:18}}>
          <label style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",display:"block",marginBottom:6}}>Date</label>
          <input type="date" style={{...iS,width:"100%",boxSizing:"border-box"}} value={date} onChange={e=>{
            const d=e.target.value; setDate(d); setEntries(getEntries(d));
          }}/>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          {entries.map((e,i)=>{
            const hrs=calcHours(e.start,e.end);
            const cost=hrs*e.hourlyRate;
            return(
              <div key={e.staffId} style={{background:"#0d1117",border:"1px solid #21262d",borderRadius:10,padding:14}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                  <div style={{fontWeight:800,color:"#e6edf3",fontSize:14}}>{e.name}</div>
                  <div style={{display:"flex",gap:8,alignItems:"center"}}>
                    {hrs>0&&<span style={{fontSize:12,color:"#7d8590"}}>{hrs}h × €{e.hourlyRate}</span>}
                    <span style={{fontSize:14,fontWeight:800,color:cost>0?"#84cc16":"#7d8590"}}>{cost>0?"€"+cost.toFixed(2):"—"}</span>
                  </div>
                </div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
                  <div>
                    <label style={{fontSize:10,color:"#7d8590",display:"block",marginBottom:4}}>START</label>
                    <input type="time" style={iS} value={e.start} onChange={ev=>upd(i,"start",ev.target.value)}/>
                  </div>
                  <div>
                    <label style={{fontSize:10,color:"#7d8590",display:"block",marginBottom:4}}>END</label>
                    <input type="time" style={iS} value={e.end} onChange={ev=>upd(i,"end",ev.target.value)}/>
                  </div>
                </div>
                <input style={{...iS,width:"100%",boxSizing:"border-box",fontSize:12}} value={e.note} onChange={ev=>upd(i,"note",ev.target.value)} placeholder="Note (optional)"/>
              </div>
            );
          })}
        </div>
        {totalCost>0&&(
          <div style={{marginTop:14,padding:"12px 14px",background:"rgba(132,204,22,0.08)",border:"1px solid rgba(132,204,22,0.2)",borderRadius:8,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span style={{fontSize:13,fontWeight:700,color:"#84cc16"}}>Total Staff Cost</span>
            <span style={{fontSize:18,fontWeight:900,color:"#84cc16"}}>€{totalCost.toFixed(2)}</span>
          </div>
        )}
        <div style={{display:"flex",gap:10,marginTop:16}}>
          <button onClick={onClose} style={{flex:1,padding:"11px 0",background:"transparent",border:"1px solid #21262d",borderRadius:8,color:"#7d8590",cursor:"pointer",fontWeight:600,fontSize:14}}>Cancel</button>
          <button onClick={handleSave} style={{flex:2,padding:"11px 0",background:"#84cc16",border:"none",borderRadius:8,color:"#000",cursor:"pointer",fontWeight:800,fontSize:14}}>💾 Save Timesheet</button>
        </div>
      </div>
    </div>
  );
}

// ─── EXPENSE ENTRY ────────────────────────────────────────────────────────────
function ExpenseEntry({expenses,onSave,onClose}){
  const [date,setDate]=useState(todayKey());
  const [list,setList]=useState((expenses[todayKey()]||[]).map(e=>({...e})));
  const add=()=>setList(l=>[...l,{id:Date.now(),category:"Supplies",description:"",amount:""}]);
  const upd=(id,k,v)=>setList(l=>l.map(x=>x.id===id?{...x,[k]:v}:x));
  const remove=id=>setList(l=>l.filter(x=>x.id!==id));
  const iS={background:"#0d1117",border:"1px solid #21262d",borderRadius:7,padding:"8px 10px",color:"#e6edf3",fontSize:13,outline:"none",fontFamily:"inherit"};
  const total=list.reduce((s,e)=>s+(parseFloat(e.amount)||0),0);
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",zIndex:2000,display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,width:"100%",maxWidth:520,maxHeight:"92vh",overflow:"auto",padding:24}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
          <div style={{fontSize:17,fontWeight:800,color:"#e6edf3"}}>📋 Other Expenses</div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#7d8590",fontSize:22,cursor:"pointer"}}>✕</button>
        </div>
        <div style={{marginBottom:16}}>
          <label style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",display:"block",marginBottom:6}}>Date</label>
          <input type="date" style={{...iS,width:"100%",boxSizing:"border-box",colorScheme:"dark"}} value={date} onChange={e=>{setDate(e.target.value);setList((expenses[e.target.value]||[]).map(x=>({...x})));}}/>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:8}}>
          {list.map(e=>(
            <div key={e.id} style={{background:"#0d1117",border:"1px solid #21262d",borderRadius:9,padding:12}}>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr auto",gap:8,marginBottom:7}}>
                <select style={{...iS,cursor:"pointer"}} value={e.category} onChange={ev=>upd(e.id,"category",ev.target.value)}>
                  {DEFAULT_EXPENSE_CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}
                </select>
                <div style={{display:"flex",alignItems:"center",gap:4}}>
                  <span style={{color:"#7d8590"}}>€</span>
                  <input type="number" style={{...iS,color:"#84cc16",fontWeight:700,width:"100%"}} value={e.amount} onChange={ev=>upd(e.id,"amount",ev.target.value)} placeholder="0"/>
                </div>
                <button onClick={()=>remove(e.id)} style={{background:"none",border:"none",color:"#4b5563",fontSize:18,cursor:"pointer"}}>✕</button>
              </div>
              <input style={{...iS,width:"100%",boxSizing:"border-box",fontSize:12}} value={e.description} onChange={ev=>upd(e.id,"description",ev.target.value)} placeholder="Description..."/>
            </div>
          ))}
        </div>
        <button onClick={add} style={{width:"100%",marginTop:10,padding:"10px 0",background:"rgba(239,68,68,0.08)",border:"1px dashed rgba(239,68,68,0.3)",borderRadius:8,color:"#f87171",cursor:"pointer",fontWeight:700,fontSize:13}}>+ Add Expense</button>
        {total>0&&(
          <div style={{marginTop:12,padding:"10px 14px",background:"rgba(239,68,68,0.08)",border:"1px solid rgba(239,68,68,0.2)",borderRadius:8,display:"flex",justifyContent:"space-between"}}>
            <span style={{fontSize:13,fontWeight:700,color:"#f87171"}}>Total Expenses</span>
            <span style={{fontSize:16,fontWeight:900,color:"#f87171"}}>€{total.toFixed(2)}</span>
          </div>
        )}
        <div style={{display:"flex",gap:10,marginTop:16}}>
          <button onClick={onClose} style={{flex:1,padding:"11px 0",background:"transparent",border:"1px solid #21262d",borderRadius:8,color:"#7d8590",cursor:"pointer",fontWeight:600,fontSize:14}}>Cancel</button>
          <button onClick={()=>{onSave(date,list.filter(e=>e.amount));onClose();}} style={{flex:2,padding:"11px 0",background:"#84cc16",border:"none",borderRadius:8,color:"#000",cursor:"pointer",fontWeight:800,fontSize:14}}>💾 Save Expenses</button>
        </div>
      </div>
    </div>
  );
}

// ─── REPORT ───────────────────────────────────────────────────────────────────
function Report({vehicles,timesheets,expenses,services,onClose}){
  const [period,setPeriod]=useState("daily");
  const [reportDate,setReportDate]=useState(todayKey());
  const printRef=useRef();

  const getRange=()=>{
    const d=new Date(reportDate+"T12:00:00");
    if(period==="daily")return{from:new Date(d.getFullYear(),d.getMonth(),d.getDate()),to:new Date(d.getFullYear(),d.getMonth(),d.getDate(),23,59,59)};
    if(period==="weekly"){const day=d.getDay()||7;const mon=new Date(d);mon.setDate(d.getDate()-day+1);const sun=new Date(mon);sun.setDate(mon.getDate()+6);sun.setHours(23,59,59);return{from:mon,to:sun};}
    if(period==="monthly")return{from:new Date(d.getFullYear(),d.getMonth(),1),to:new Date(d.getFullYear(),d.getMonth()+1,0,23,59,59)};
    if(period==="yearly")return{from:new Date(d.getFullYear(),0,1),to:new Date(d.getFullYear(),11,31,23,59,59)};
  };
  const {from,to}=getRange();
  const inRange=v=>{const c=new Date(v.checkIn);return c>=from&&c<=to;};
  const inRangeKey=k=>{const d=new Date(k+"T12:00:00");return d>=from&&d<=to;};

  const filteredV=vehicles.filter(inRange);
  const delivered=filteredV.filter(v=>v.status==="delivered");
  const totalRevenue=delivered.reduce((s,v)=>s+calcVTotal(v,services),0);
  const paidRevenue=delivered.filter(v=>v.paid).reduce((s,v)=>s+calcVTotal(v,services),0);
  const unpaidRevenue=totalRevenue-paidRevenue;
  const cashRevenue=delivered.filter(v=>v.paymentMethod==="cash").reduce((s,v)=>s+calcVTotal(v,services),0)+delivered.filter(v=>v.paymentMethod==="split").reduce((s,v)=>s+(v.cashAmount||0),0);
  const cardRevenue=delivered.filter(v=>v.paymentMethod==="card").reduce((s,v)=>s+calcVTotal(v,services),0)+delivered.filter(v=>v.paymentMethod==="split").reduce((s,v)=>s+(v.cardAmount||0),0);

  const staffCost=Object.entries(timesheets).filter(([k])=>inRangeKey(k)).reduce((s,[,rec])=>s+Object.values(rec).reduce((ss,e)=>ss+(e.hours||0)*(e.hourlyRate||0),0),0);
  const otherExpenses=Object.entries(expenses).filter(([k])=>inRangeKey(k)).reduce((s,[,list])=>s+(list||[]).reduce((ss,e)=>ss+(parseFloat(e.amount)||0),0),0);
  const totalCost=staffCost+otherExpenses;
  const netProfit=totalRevenue-totalCost;

  const svcCount={};
  filteredV.forEach(v=>{v.services.forEach(s=>{const l=getSvcLabel(s,services);svcCount[l]=(svcCount[l]||0)+1;});(v.extras||[]).filter(e=>e.name).forEach(e=>{const k="Extra: "+e.name;svcCount[k]=(svcCount[k]||0)+1;});});

  const periodLabel={daily:"Daily",weekly:"Weekly",monthly:"Monthly",yearly:"Yearly"}[period];
  const dateRangeLabel=period==="daily"?from.toLocaleDateString("en-GB",{weekday:"long",day:"2-digit",month:"long",year:"numeric"}):from.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})+" – "+to.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"});

  const handlePrint=()=>{
    const content=printRef.current;
    if(!content)return;
    const printWin=document.createElement("iframe");
    printWin.style.cssText="position:fixed;top:-9999px;left:-9999px;width:210mm;height:297mm;border:none";
    document.body.appendChild(printWin);
    const doc=printWin.contentDocument||printWin.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Globowax ${periodLabel} Report</title>
    <style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{font-family:Arial,sans-serif;color:#111;font-size:12px;padding:20px}
      .header{text-align:center;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:16px}
      .logo{font-size:24px;font-weight:900}.logo span{color:#5a9e0a}
      .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:16px}
      .stat{border:2px solid #e5e7eb;border-radius:6px;padding:8px;text-align:center}
      .stat .n{font-size:22px;font-weight:900}.stat .l{font-size:9px;color:#666;text-transform:uppercase;margin-top:2px}
      .sec{font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:#555;border-bottom:1px solid #e5e7eb;padding-bottom:3px;margin:12px 0 7px}
      .rr{display:flex;justify-content:space-between;background:#f8f9fa;border-radius:5px;padding:5px 10px;margin-bottom:4px}
      .rr .v{font-weight:800}
      .profit{display:flex;justify-content:space-between;background:#111;color:#fff;border-radius:6px;padding:8px 12px;margin-top:6px}
      table{width:100%;border-collapse:collapse;font-size:10px}
      th{background:#f3f4f6;padding:5px 6px;text-align:left;font-size:9px;text-transform:uppercase;color:#555;border-bottom:1px solid #e5e7eb}
      td{padding:5px 6px;border-bottom:1px solid #f3f4f6}
      .tag{background:#f3f4f6;border:1px solid #e5e7eb;border-radius:4px;padding:2px 7px;font-size:10px;margin:2px;display:inline-block}
      .footer{border-top:2px solid #111;padding-top:8px;text-align:center;font-size:9px;color:#999;margin-top:12px}
      @media print{body{padding:10px}}
    </style></head><body>${content.innerHTML}</body></html>`);
    doc.close();
    printWin.contentWindow.focus();
    setTimeout(()=>{printWin.contentWindow.print();setTimeout(()=>document.body.removeChild(printWin),1000);},500);
  };

  const Rr=({l,v,c,big})=>(
    <div style={{display:"flex",justifyContent:"space-between",background:"#f8f9fa",borderRadius:6,padding:"7px 12px",marginBottom:4}}>
      <span style={{fontSize:big?14:13,fontWeight:big?700:400,color:"#374151"}}>{l}</span>
      <span style={{fontSize:big?17:14,fontWeight:800,color:c||"#111"}}>{v}</span>
    </div>
  );

  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",zIndex:3000,display:"flex",alignItems:"center",justifyContent:"center",padding:16,fontFamily:"'Barlow',sans-serif"}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,width:"100%",maxWidth:660,maxHeight:"94vh",overflow:"auto",display:"flex",flexDirection:"column"}}>

        {/* Header */}
        <div style={{padding:"18px 24px 14px",borderBottom:"1px solid #21262d",display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0}}>
          <div style={{fontSize:17,fontWeight:800,color:"#e6edf3"}}>📊 Reports</div>
          <div style={{display:"flex",gap:8}}>
            <button onClick={handlePrint} style={{background:"#84cc16",border:"none",borderRadius:8,padding:"8px 16px",color:"#000",fontWeight:800,fontSize:13,cursor:"pointer"}}>🖨️ Print</button>
            <button onClick={onClose} style={{background:"none",border:"none",color:"#7d8590",fontSize:22,cursor:"pointer"}}>✕</button>
          </div>
        </div>

        {/* Controls */}
        <div style={{padding:"14px 24px",borderBottom:"1px solid #21262d",display:"flex",gap:10,alignItems:"center",flexShrink:0}}>
          <div style={{display:"flex",gap:6}}>
            {["daily","weekly","monthly","yearly"].map(p=>(
              <button key={p} onClick={()=>setPeriod(p)} style={{padding:"6px 12px",background:period===p?"#84cc16":"transparent",border:"1px solid "+(period===p?"#84cc16":"#21262d"),borderRadius:6,color:period===p?"#000":"#7d8590",fontWeight:700,fontSize:12,cursor:"pointer",textTransform:"capitalize"}}>{p}</button>
            ))}
          </div>
          <input type="date" style={{background:"#0d1117",border:"1px solid #21262d",borderRadius:7,padding:"6px 10px",color:"#e6edf3",fontSize:13,outline:"none",fontFamily:"inherit",colorScheme:"dark",marginLeft:"auto"}} value={reportDate} onChange={e=>setReportDate(e.target.value)}/>
        </div>

        {/* Printable content */}
        <div style={{overflow:"auto",flex:1,padding:24}}>
          <div ref={printRef} style={{background:"#fff",borderRadius:10,padding:24,color:"#111",fontFamily:"Arial,sans-serif",fontSize:13}}>

            {/* Report header */}
            <div className="header" style={{textAlign:"center",borderBottom:"2px solid #111",paddingBottom:14,marginBottom:18}}>
              <div className="logo" style={{fontSize:26,fontWeight:900}}>GLOBO<span style={{color:"#5a9e0a"}}>WAX</span> MALTA</div>
              <div style={{fontSize:10,color:"#666",letterSpacing:"0.12em",marginTop:3}}>PREMIUM CAR CARE · MERCURY TOWER, CARPARK LEVEL B2</div>
              <div style={{fontSize:15,fontWeight:700,marginTop:10}}>{periodLabel.toUpperCase()} REPORT</div>
              <div style={{fontSize:12,color:"#555",marginTop:3}}>{dateRangeLabel}</div>
              <div style={{fontSize:10,color:"#999",marginTop:2}}>Generated: {new Date().toLocaleString("en-GB",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}</div>
            </div>

            {/* Stats */}
            <div className="stats" style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:18}}>
              {[[filteredV.length,"Total Vehicles","#111"],[delivered.length,"Delivered","#15803d"],[filteredV.filter(v=>v.status==="in_progress").length,"In Progress","#1d4ed8"],[filteredV.filter(v=>v.status==="waiting"||v.status==="ready").length,"Wait/Ready","#b45309"]].map(([n,l,c])=>(
                <div key={l} style={{border:"2px solid #e5e7eb",borderRadius:7,padding:"9px 10px",textAlign:"center"}}>
                  <div style={{fontSize:26,fontWeight:900,color:c}}>{n}</div>
                  <div style={{fontSize:9,color:"#666",fontWeight:700,textTransform:"uppercase",marginTop:2}}>{l}</div>
                </div>
              ))}
            </div>

            {/* Revenue */}
            <div className="sec" style={{fontSize:11,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.07em",color:"#555",borderBottom:"1px solid #e5e7eb",paddingBottom:4,marginBottom:8}}>💰 Revenue</div>
            <Rr l="Total Revenue" v={"€"+totalRevenue.toFixed(2)} c="#15803d" big/>
            <Rr l="Paid" v={"€"+paidRevenue.toFixed(2)} c="#15803d"/>
            <Rr l="Outstanding" v={"€"+unpaidRevenue.toFixed(2)} c={unpaidRevenue>0?"#dc2626":"#15803d"}/>
            <Rr l="💵 Cash" v={"€"+cashRevenue.toFixed(2)}/>
            <Rr l="💳 Card (POS)" v={"€"+cardRevenue.toFixed(2)}/>

            {/* Costs */}
            <div style={{fontSize:11,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.07em",color:"#555",borderBottom:"1px solid #e5e7eb",paddingBottom:4,marginBottom:8,marginTop:14}}>📉 Costs</div>
            <Rr l="Staff Cost" v={"€"+staffCost.toFixed(2)} c="#f59e0b"/>
            <Rr l="Other Expenses" v={"€"+otherExpenses.toFixed(2)} c="#f87171"/>
            <Rr l="Total Cost" v={"€"+totalCost.toFixed(2)} c="#ef4444" big/>

            {/* Net */}
            <div style={{display:"flex",justifyContent:"space-between",background:netProfit>=0?"#15803d":"#dc2626",color:"#fff",borderRadius:8,padding:"10px 14px",marginTop:8,marginBottom:16}}>
              <span style={{fontSize:15,fontWeight:800}}>NET PROFIT</span>
              <span style={{fontSize:20,fontWeight:900}}>{netProfit>=0?"":"–"}€{Math.abs(netProfit).toFixed(2)}</span>
            </div>

            {/* Staff breakdown */}
            {Object.keys(timesheets).filter(k=>inRangeKey(k)).length>0&&(()=>{
              const rows=[];
              Object.entries(timesheets).filter(([k])=>inRangeKey(k)).forEach(([date,rec])=>{
                Object.values(rec).forEach(e=>{rows.push({date,name:e.name,start:e.start,end:e.end,hours:e.hours,rate:e.hourlyRate,cost:(e.hours||0)*(e.hourlyRate||0)});});
              });
              return(
                <>
                  <div style={{fontSize:11,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.07em",color:"#555",borderBottom:"1px solid #e5e7eb",paddingBottom:4,marginBottom:8}}>👷 Staff Hours</div>
                  <table style={{width:"100%",borderCollapse:"collapse",fontSize:11,marginBottom:16}}>
                    <thead><tr style={{background:"#f3f4f6"}}>{["Date","Name","Start","End","Hours","Rate","Cost"].map(h=><th key={h} style={{padding:"6px 8px",textAlign:"left",fontSize:10,fontWeight:700,textTransform:"uppercase",color:"#555",borderBottom:"1px solid #e5e7eb"}}>{h}</th>)}</tr></thead>
                    <tbody>{rows.map((r,i)=><tr key={i} style={{background:i%2===0?"#fff":"#f9fafb"}}><td style={{padding:"5px 8px"}}>{r.date}</td><td style={{padding:"5px 8px",fontWeight:700}}>{r.name}</td><td style={{padding:"5px 8px"}}>{r.start||"—"}</td><td style={{padding:"5px 8px"}}>{r.end||"—"}</td><td style={{padding:"5px 8px",fontWeight:700}}>{r.hours}h</td><td style={{padding:"5px 8px"}}>€{r.rate}/h</td><td style={{padding:"5px 8px",fontWeight:700,color:"#f59e0b"}}>€{r.cost.toFixed(2)}</td></tr>)}</tbody>
                  </table>
                </>
              );
            })()}

            {/* Expenses breakdown */}
            {Object.keys(expenses).filter(k=>inRangeKey(k)).length>0&&(()=>{
              const rows=[];
              Object.entries(expenses).filter(([k])=>inRangeKey(k)).forEach(([date,list])=>{(list||[]).forEach(e=>{rows.push({date,category:e.category,description:e.description,amount:parseFloat(e.amount)||0});});});
              return rows.length>0&&(
                <>
                  <div style={{fontSize:11,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.07em",color:"#555",borderBottom:"1px solid #e5e7eb",paddingBottom:4,marginBottom:8}}>📋 Other Expenses</div>
                  <table style={{width:"100%",borderCollapse:"collapse",fontSize:11,marginBottom:16}}>
                    <thead><tr style={{background:"#f3f4f6"}}>{["Date","Category","Description","Amount"].map(h=><th key={h} style={{padding:"6px 8px",textAlign:"left",fontSize:10,fontWeight:700,textTransform:"uppercase",color:"#555",borderBottom:"1px solid #e5e7eb"}}>{h}</th>)}</tr></thead>
                    <tbody>{rows.map((r,i)=><tr key={i} style={{background:i%2===0?"#fff":"#f9fafb"}}><td style={{padding:"5px 8px"}}>{r.date}</td><td style={{padding:"5px 8px",fontWeight:700}}>{r.category}</td><td style={{padding:"5px 8px"}}>{r.description||"—"}</td><td style={{padding:"5px 8px",fontWeight:700,color:"#f87171"}}>€{r.amount.toFixed(2)}</td></tr>)}</tbody>
                  </table>
                </>
              );
            })()}

            {/* Vehicle table */}
            {filteredV.length>0&&(
              <>
                <div style={{fontSize:11,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.07em",color:"#555",borderBottom:"1px solid #e5e7eb",paddingBottom:4,marginBottom:8}}>🚗 Vehicle Details</div>
                <table style={{width:"100%",borderCollapse:"collapse",fontSize:11,marginBottom:16}}>
                  <thead><tr style={{background:"#f3f4f6"}}>{["ID","Plate","Customer","Make","Services","Total","Payment","Status"].map(h=><th key={h} style={{padding:"6px 8px",textAlign:"left",fontSize:10,fontWeight:700,textTransform:"uppercase",color:"#555",borderBottom:"1px solid #e5e7eb"}}>{h}</th>)}</tr></thead>
                  <tbody>{filteredV.map((v,i)=>{
                    const tot=calcVTotal(v,services);
                    const pm=v.paymentMethod?(v.paymentMethod==="cash"?"Cash":v.paymentMethod==="card"?"Card":"Cash+Card"):"—";
                    const svcsStr=v.services.map(s=>getSvcLabel(s,services)).join(", ")+((v.extras||[]).filter(e=>e.name).length>0?" + "+v.extras.filter(e=>e.name).map(e=>e.name).join(", "):"");
                    const sc=STATUS_CONFIG[v.status];
                    return <tr key={v.id} style={{background:i%2===0?"#fff":"#f9fafb"}}>
                      <td style={{padding:"5px 8px",fontWeight:700}}>{v.id}</td>
                      <td style={{padding:"5px 8px",fontWeight:700}}>{v.plate}</td>
                      <td style={{padding:"5px 8px"}}>{v.ownerName}</td>
                      <td style={{padding:"5px 8px"}}>{v.make||"—"}</td>
                      <td style={{padding:"5px 8px",fontSize:10}}>{svcsStr}</td>
                      <td style={{padding:"5px 8px",fontWeight:700,color:"#15803d"}}>{tot>0?"€"+tot:"—"}</td>
                      <td style={{padding:"5px 8px"}}>{pm}{v.paid?" ✓":""}</td>
                      <td style={{padding:"5px 8px"}}><span style={{fontSize:9,fontWeight:700,textTransform:"uppercase",background:v.status==="delivered"?"#dcfce7":v.status==="in_progress"?"#dbeafe":"#fef3c7",color:v.status==="delivered"?"#15803d":v.status==="in_progress"?"#1d4ed8":"#b45309",borderRadius:4,padding:"2px 5px"}}>{sc?.label}</span></td>
                    </tr>;
                  })}</tbody>
                </table>
              </>
            )}

            {/* Services */}
            {Object.keys(svcCount).length>0&&(
              <>
                <div style={{fontSize:11,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.07em",color:"#555",borderBottom:"1px solid #e5e7eb",paddingBottom:4,marginBottom:8}}>🔧 Services Performed</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:5,marginBottom:16}}>
                  {Object.entries(svcCount).sort((a,b)=>b[1]-a[1]).map(([n,c])=><span key={n} style={{background:"#f3f4f6",border:"1px solid #e5e7eb",borderRadius:5,padding:"3px 8px",fontSize:11}}><b>{c}×</b> {n}</span>)}
                </div>
              </>
            )}

            <div style={{borderTop:"2px solid #111",paddingTop:10,textAlign:"center",fontSize:10,color:"#999"}}>
              {REPORT_FOOTER}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── DAY CLOSE ────────────────────────────────────────────────────────────────
function DayClose({vehicles,timesheets,expenses,services,staff,closedDays,onClose,onConfirmClose}){
  const printRef = useRef();
  const today = todayKey();
  const alreadyClosed = closedDays.includes(today);

  // Today's data
  const todayV = vehicles.filter(v=>dateKey(v.checkIn)===today);
  const delivered = todayV.filter(v=>v.status==="delivered");
  const active = todayV.filter(v=>v.status!=="delivered");

  const totalRevenue = delivered.reduce((s,v)=>s+calcVTotal(v,services),0);
  const paidRevenue  = delivered.filter(v=>v.paid).reduce((s,v)=>s+calcVTotal(v,services),0);
  const unpaid       = totalRevenue - paidRevenue;
  const cashRev      = delivered.filter(v=>v.paymentMethod==="cash").reduce((s,v)=>s+calcVTotal(v,services),0)
                     + delivered.filter(v=>v.paymentMethod==="split").reduce((s,v)=>s+(v.cashAmount||0),0);
  const cardRev      = delivered.filter(v=>v.paymentMethod==="card").reduce((s,v)=>s+calcVTotal(v,services),0)
                     + delivered.filter(v=>v.paymentMethod==="split").reduce((s,v)=>s+(v.cardAmount||0),0);

  const staffCost = Object.values(timesheets[today]||{}).reduce((s,e)=>s+(e.hours||0)*(e.hourlyRate||0),0);
  const otherExp  = (expenses[today]||[]).reduce((s,e)=>s+(parseFloat(e.amount)||0),0);
  const totalCost = staffCost + otherExp;
  const netProfit = totalRevenue - totalCost;

  const svcCount={};
  todayV.forEach(v=>{
    v.services.forEach(s=>{const l=getSvcLabel(s,services);svcCount[l]=(svcCount[l]||0)+1;});
    (v.extras||[]).filter(e=>e.name).forEach(e=>{svcCount["Extra: "+e.name]=(svcCount["Extra: "+e.name]||0)+1;});
  });

  const todayStr = new Date().toLocaleDateString("en-GB",{weekday:"long",day:"2-digit",month:"long",year:"numeric"});
  const closedAt = new Date().toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});

  const buildHTML = () => {
    const rows = todayV.map((v,i)=>{
      const tot=calcVTotal(v,services);
      const pm=v.paymentMethod?(v.paymentMethod==="cash"?"Cash":v.paymentMethod==="card"?"Card":"Cash+Card"):"—";
      const svcs=v.services.map(s=>getSvcLabel(s,services)).join(", ");
      const sc=STATUS_CONFIG[v.status];
      return `<tr style="background:${i%2===0?"#fff":"#f9fafb"}">
        <td>${v.id}</td><td>${v.plate}</td><td>${v.ownerName}</td><td>${v.make||"—"}</td>
        <td style="font-size:10px">${svcs}</td>
        <td style="font-weight:700;color:#15803d">${tot>0?"€"+tot:"—"}</td>
        <td>${pm}${v.paid?" ✓":""}</td>
        <td><span style="background:${v.status==="delivered"?"#dcfce7":v.status==="in_progress"?"#dbeafe":"#fef3c7"};color:${v.status==="delivered"?"#15803d":v.status==="in_progress"?"#1d4ed8":"#b45309"};border-radius:4px;padding:2px 5px;font-size:9px;font-weight:700">${sc?.label}</span></td>
      </tr>`;
    }).join("");

    const staffRows = Object.values(timesheets[today]||{}).map((e,i)=>
      `<tr style="background:${i%2===0?"#fff":"#f9fafb"}">
        <td style="font-weight:700">${e.name}</td><td>${e.start||"—"}</td><td>${e.end||"—"}</td>
        <td style="font-weight:700">${e.hours||0}h</td><td>€${e.hourlyRate}/h</td>
        <td style="font-weight:700;color:#f59e0b">€${((e.hours||0)*(e.hourlyRate||0)).toFixed(2)}</td>
      </tr>`
    ).join("");

    const expRows = (expenses[today]||[]).map((e,i)=>
      `<tr style="background:${i%2===0?"#fff":"#f9fafb"}">
        <td style="font-weight:700">${e.category}</td><td>${e.description||"—"}</td>
        <td style="font-weight:700;color:#ef4444">€${parseFloat(e.amount||0).toFixed(2)}</td>
      </tr>`
    ).join("");

    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Globowax – Day Close ${today}</title>
    <style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;color:#111;font-size:12px;padding:24px}
    .hdr{text-align:center;border-bottom:3px solid #111;padding-bottom:14px;margin-bottom:18px}
    .logo{font-size:26px;font-weight:900}.logo span{color:#5a9e0a}
    .closed-badge{display:inline-block;background:#111;color:#fff;border-radius:6px;padding:4px 14px;font-size:12px;font-weight:700;margin-top:8px}
    .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:16px}
    .stat{border:2px solid #e5e7eb;border-radius:7px;padding:8px;text-align:center}
    .stat .n{font-size:24px;font-weight:900}.stat .l{font-size:9px;color:#666;text-transform:uppercase;margin-top:2px}
    .sec{font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:#555;border-bottom:1px solid #e5e7eb;padding-bottom:3px;margin:12px 0 7px}
    .rr{display:flex;justify-content:space-between;background:#f8f9fa;border-radius:5px;padding:5px 10px;margin-bottom:4px}
    .net{display:flex;justify-content:space-between;background:#111;color:#fff;border-radius:6px;padding:8px 12px;margin:8px 0 14px}
    table{width:100%;border-collapse:collapse;font-size:10px;margin-bottom:14px}
    th{background:#f3f4f6;padding:5px 7px;text-align:left;font-size:9px;text-transform:uppercase;color:#555;border-bottom:1px solid #e5e7eb}
    td{padding:5px 7px;border-bottom:1px solid #f3f4f6}
    .footer{border-top:2px solid #111;padding-top:10px;text-align:center;font-size:9px;color:#999;margin-top:12px}
    .pbtn{background:#5a9e0a;color:#fff;border:none;padding:9px 22px;border-radius:7px;font-size:13px;font-weight:700;cursor:pointer;margin-bottom:18px}
    @media print{.pbtn{display:none}body{padding:14px}}</style></head><body>
    <button class="pbtn" onclick="window.print()">🖨️ Print / Save as PDF</button>
    <div class="hdr">
      <div class="logo">GLOBO<span>WAX</span> MALTA</div>
      <div style="font-size:10px;color:#666;letter-spacing:.1em;margin-top:2px">PREMIUM CAR CARE · MERCURY TOWER, CARPARK LEVEL B2</div>
      <div style="font-size:16px;font-weight:700;margin-top:8px">DAY CLOSE REPORT</div>
      <div style="font-size:12px;color:#555;margin-top:2px">${todayStr}</div>
      <div class="closed-badge">🔒 CLOSED AT ${closedAt}</div>
    </div>
    <div class="stats">
      <div class="stat"><div class="n">${todayV.length}</div><div class="l">Total In</div></div>
      <div class="stat"><div class="n" style="color:#15803d">${delivered.length}</div><div class="l">Delivered</div></div>
      <div class="stat"><div class="n" style="color:#3b82f6">${active.length}</div><div class="l">Still Active</div></div>
      <div class="stat"><div class="n" style="color:#15803d">€${totalRevenue.toFixed(0)}</div><div class="l">Revenue</div></div>
    </div>
    <div class="sec">💰 Revenue</div>
    <div class="rr"><span style="font-weight:700">Total Revenue</span><span style="font-weight:800;color:#15803d;font-size:15px">€${totalRevenue.toFixed(2)}</span></div>
    <div class="rr"><span>Paid</span><span style="font-weight:700;color:#15803d">€${paidRevenue.toFixed(2)}</span></div>
    <div class="rr"><span>Outstanding</span><span style="font-weight:700;color:${unpaid>0?"#dc2626":"#15803d"}">€${unpaid.toFixed(2)}</span></div>
    <div class="rr"><span>💵 Cash</span><span style="font-weight:700">€${cashRev.toFixed(2)}</span></div>
    <div class="rr"><span>💳 Card (POS)</span><span style="font-weight:700">€${cardRev.toFixed(2)}</span></div>
    <div class="sec">📉 Costs</div>
    <div class="rr"><span>Staff Cost</span><span style="font-weight:700;color:#f59e0b">€${staffCost.toFixed(2)}</span></div>
    <div class="rr"><span>Other Expenses</span><span style="font-weight:700;color:#ef4444">€${otherExp.toFixed(2)}</span></div>
    <div class="net"><span style="font-size:14px;font-weight:800">NET PROFIT</span><span style="font-size:18px;font-weight:900">${netProfit>=0?"":"–"}€${Math.abs(netProfit).toFixed(2)}</span></div>
    ${staffRows?`<div class="sec">👷 Staff Hours</div><table><thead><tr><th>Name</th><th>Start</th><th>End</th><th>Hours</th><th>Rate</th><th>Cost</th></tr></thead><tbody>${staffRows}</tbody></table>`:""}
    ${expRows?`<div class="sec">📋 Expenses</div><table><thead><tr><th>Category</th><th>Description</th><th>Amount</th></tr></thead><tbody>${expRows}</tbody></table>`:""}
    ${rows?`<div class="sec">🚗 Vehicles</div><table><thead><tr><th>ID</th><th>Plate</th><th>Customer</th><th>Make</th><th>Services</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`:""}
    <div class="footer">{REPORT_FOOTER}</div>
    </body></html>`;
  };

  const handlePrint = () => {
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:210mm;height:297mm;border:none";
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow.document;
    doc.open(); doc.write(buildHTML()); doc.close();
    iframe.contentWindow.focus();
    setTimeout(()=>{ iframe.contentWindow.print(); setTimeout(()=>document.body.removeChild(iframe),2000); },600);
  };

  const handleClose = () => {
    handlePrint();
    setTimeout(()=>onConfirmClose(today), 300);
  };

  const Rr=({l,v,c,big})=>(
    <div style={{display:"flex",justifyContent:"space-between",background:"#0d1117",borderRadius:6,padding:"7px 12px",marginBottom:4}}>
      <span style={{fontSize:big?14:13,fontWeight:big?700:400,color:"#e6edf3"}}>{l}</span>
      <span style={{fontSize:big?17:14,fontWeight:800,color:c||"#e6edf3"}}>{v}</span>
    </div>
  );

  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",zIndex:3000,display:"flex",alignItems:"center",justifyContent:"center",padding:16,fontFamily:"'Barlow',sans-serif"}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,width:"100%",maxWidth:560,maxHeight:"94vh",overflow:"auto"}}>

        {/* Header */}
        <div style={{padding:"18px 24px 14px",borderBottom:"1px solid #21262d",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div>
            <div style={{fontSize:17,fontWeight:800,color:"#e6edf3"}}>🔒 Day Close</div>
            <div style={{fontSize:12,color:"#7d8590",marginTop:2}}>{todayStr}</div>
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#7d8590",fontSize:22,cursor:"pointer"}}>✕</button>
        </div>

        <div style={{padding:20}}>
          {/* Already closed notice */}
          {alreadyClosed&&(
            <div style={{padding:"10px 14px",background:"rgba(139,92,246,0.12)",border:"1px solid rgba(139,92,246,0.3)",borderRadius:8,marginBottom:16,fontSize:13,color:"#a78bfa",fontWeight:700,textAlign:"center"}}>
              ✅ Today has already been closed
            </div>
          )}

          {/* Active vehicles warning */}
          {active.length>0&&(
            <div style={{padding:"10px 14px",background:"rgba(245,158,11,0.1)",border:"1px solid rgba(245,158,11,0.25)",borderRadius:8,marginBottom:14,fontSize:13,color:"#f59e0b"}}>
              ⚠️ {active.length} vehicle{active.length>1?"s":""} still active (not delivered)
            </div>
          )}

          {/* Stats */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:16}}>
            {[[todayV.length,"Vehicles","#e6edf3"],[delivered.length,"Delivered","#22c55e"],[active.length,"Still Active","#f59e0b"]].map(([n,l,c])=>(
              <div key={l} style={{background:"#0d1117",borderRadius:8,padding:"10px",textAlign:"center"}}>
                <div style={{fontSize:26,fontWeight:900,color:c}}>{n}</div>
                <div style={{fontSize:10,color:"#7d8590",textTransform:"uppercase",fontWeight:700,marginTop:2}}>{l}</div>
              </div>
            ))}
          </div>

          {/* Revenue */}
          <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>💰 Revenue</div>
          <Rr l="Total Revenue" v={"€"+totalRevenue.toFixed(2)} c="#22c55e" big/>
          <Rr l="Paid" v={"€"+paidRevenue.toFixed(2)} c="#22c55e"/>
          <Rr l="Outstanding" v={"€"+unpaid.toFixed(2)} c={unpaid>0?"#ef4444":"#22c55e"}/>
          <Rr l="💵 Cash" v={"€"+cashRev.toFixed(2)}/>
          <Rr l="💳 Card" v={"€"+cardRev.toFixed(2)}/>

          {/* Costs */}
          <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",margin:"14px 0 8px"}}>📉 Costs</div>
          <Rr l="Staff Cost" v={"€"+staffCost.toFixed(2)} c="#f59e0b"/>
          <Rr l="Other Expenses" v={"€"+otherExp.toFixed(2)} c="#f87171"/>

          {/* Net */}
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:netProfit>=0?"#15803d":"#dc2626",borderRadius:8,padding:"12px 14px",margin:"10px 0 16px"}}>
            <span style={{fontSize:15,fontWeight:800,color:"#fff"}}>NET PROFIT</span>
            <span style={{fontSize:22,fontWeight:900,color:"#fff"}}>{netProfit>=0?"":"–"}€{Math.abs(netProfit).toFixed(2)}</span>
          </div>

          {/* Buttons */}
          <div style={{display:"flex",gap:10}}>
            <button onClick={onClose} style={{flex:1,padding:"12px 0",background:"transparent",border:"1px solid #21262d",borderRadius:8,color:"#7d8590",cursor:"pointer",fontWeight:600,fontSize:14}}>Cancel</button>
            <button onClick={handleClose} style={{flex:2,padding:"12px 0",background:"#ef4444",border:"none",borderRadius:8,color:"#fff",cursor:"pointer",fontWeight:800,fontSize:14}}>
              🔒 Close Day & Print Report
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


function CheckInForm({onSubmit,onCancel,services,customers}){
  const [step,setStep]=useState(1);
  const [form,setForm]=useState({ownerName:"",phone:"",plate:"",make:"",vehicleCategory:"small",vehicleType:"Hatchback",color:"",notes:"",deliveryTime:""});
  const [selSvcs,setSelSvcs]=useState([]);
  const [extras,setExtras]=useState([]);
  const [autoFilled,setAutoFilled]=useState(false);
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));

  // Auto-fill from customer database when plate matches
  const handlePlateChange=(val)=>{
    const plate=val.toUpperCase();
    set("plate",plate);
    setAutoFilled(false);
    if(plate.replace(/\s/g,"").length>=3){
      const match=customers?.find(c=>c.plate.replace(/\s/g,"")===plate.replace(/\s/g,""));
      if(match){
        setForm(f=>({...f,
          plate,
          ownerName:match.name||f.ownerName,
          phone:match.phone||f.phone,
          make:match.make||f.make,
        }));
        setAutoFilled(true);
      }
    }
  };
  const toggleSvc=id=>setSelSvcs(p=>p.find(s=>s.id===id)?p.filter(s=>s.id!==id):[...p,{id}]);
  const isSel=id=>!!selSvcs.find(s=>s.id===id);
  const updSvc=(id,k,v)=>setSelSvcs(p=>p.map(s=>s.id===id?{...s,[k]:v}:s));
  const addExtra=()=>setExtras(e=>[...e,{id:Date.now(),name:"",price:""}]);
  const updExtra=(id,k,v)=>setExtras(e=>e.map(x=>x.id===id?{...x,[k]:v}:x));
  const rmExtra=id=>setExtras(e=>e.filter(x=>x.id!==id));
  const cat=form.vehicleCategory;
  const extrasTotal=extras.reduce((s,e)=>s+(parseFloat(e.price)||0),0);
  const svcsTotal=selSvcs.reduce((s,sv)=>{const p=getSvcPrice(sv,cat,services);return s+(p?p*(sv.qty||1):0);},0);
  const handleSubmit=()=>{
    if(!form.ownerName||!form.plate||selSvcs.length===0)return;
    onSubmit({...form,id:genId(),status:"waiting",services:selSvcs,extras:extras.filter(e=>e.name.trim()),checkIn:new Date().toISOString(),estimatedDelivery:hhmmToISO(form.deliveryTime,null),price:null,paymentMethod:null,paid:false});
  };
  const iS={width:"100%",background:"#0d1117",border:"1px solid #21262d",borderRadius:8,padding:"10px 14px",color:"#e6edf3",fontSize:14,outline:"none",boxSizing:"border-box",fontFamily:"inherit"};
  const lS={fontSize:11,fontWeight:700,color:"#7d8590",letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:6,display:"block"};
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,width:"100%",maxWidth:540,maxHeight:"92vh",overflow:"auto",padding:24}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
          <div><div style={{fontSize:17,fontWeight:800,color:"#e6edf3"}}>New Vehicle Check-In</div><div style={{fontSize:12,color:"#7d8590",marginTop:2}}>Step {step} of 2</div></div>
          <button onClick={onCancel} style={{background:"none",border:"none",color:"#7d8590",fontSize:22,cursor:"pointer"}}>✕</button>
        </div>
        <div style={{display:"flex",gap:8,marginBottom:20}}>{[1,2].map(s=><div key={s} style={{flex:1,height:3,borderRadius:2,background:s<=step?"#84cc16":"#21262d",transition:"all 0.3s"}}/>)}</div>
        {step===1&&(
          <div style={{display:"flex",flexDirection:"column",gap:14}}>
            {/* Plate Number — FIRST, full width, triggers auto-fill */}
            <div>
              <label style={lS}>Plate Number *</label>
              <input style={{...iS,textTransform:"uppercase",fontWeight:900,letterSpacing:"0.15em",fontSize:20,textAlign:"center",borderColor:autoFilled?"#84cc16":"#21262d",borderWidth:2,background:autoFilled?"rgba(132,204,22,0.06)":"#0d1117"}}
                value={form.plate}
                onChange={e=>handlePlateChange(e.target.value)}
                placeholder="ABC 123"
                autoFocus/>
              {autoFilled&&(
                <div style={{fontSize:12,color:"#84cc16",fontWeight:700,marginTop:5,display:"flex",alignItems:"center",gap:4,justifyContent:"center"}}>
                  ✅ Returning customer — details auto-filled!
                </div>
              )}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <div><label style={lS}>Customer Name *</label><input style={iS} value={form.ownerName} onChange={e=>set("ownerName",e.target.value)} placeholder="John Smith"/></div>
              <div><label style={lS}>Phone</label><input style={iS} value={form.phone} onChange={e=>set("phone",e.target.value)} placeholder="+356 9900 0000"/></div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <div><label style={lS}>Make & Model</label><input style={iS} value={form.make} onChange={e=>set("make",e.target.value)} placeholder="e.g. BMW 3 Series"/></div>
              <div><label style={lS}>Color</label><input style={iS} value={form.color} onChange={e=>set("color",e.target.value)} placeholder="Black"/></div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <div>
                <label style={lS}>Check-In Time</label>
                <div style={{...iS,color:"#84cc16",fontWeight:700,fontSize:13,display:"flex",alignItems:"center",gap:6}}>🕐 {formatTime(new Date().toISOString())} <span style={{fontSize:10,color:"#7d8590"}}>Auto</span></div>
              </div>
              <div>
                <label style={lS}>Est. Delivery Time</label>
                <input type="time" style={{...iS,colorScheme:"dark"}} value={form.deliveryTime} onChange={e=>set("deliveryTime",e.target.value)}/>
              </div>
            </div>
            <div>
              <label style={lS}>Vehicle Category *</label>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                {VEHICLE_CATEGORIES.map(c=>(
                  <button key={c.id} onClick={()=>{set("vehicleCategory",c.id);set("vehicleType",VEHICLE_TYPES_BY_CAT[c.id][0]);}} style={{background:form.vehicleCategory===c.id?"rgba(132,204,22,0.15)":"#0d1117",border:"1px solid "+(form.vehicleCategory===c.id?"#84cc16":"#21262d"),borderRadius:8,padding:"9px 12px",cursor:"pointer",textAlign:"left"}}>
                    <div style={{fontSize:13,fontWeight:700,color:form.vehicleCategory===c.id?"#84cc16":"#e6edf3"}}>{c.label}</div>
                    <div style={{fontSize:10,color:"#7d8590",marginTop:2}}>{c.examples}</div>
                  </button>
                ))}
              </div>
            </div>
            <div><label style={lS}>Vehicle Type</label><select style={{...iS,cursor:"pointer"}} value={form.vehicleType} onChange={e=>set("vehicleType",e.target.value)}>{VEHICLE_TYPES_BY_CAT[form.vehicleCategory].map(t=><option key={t} value={t}>{t}</option>)}</select></div>
            <div><label style={lS}>Notes</label><textarea style={{...iS,resize:"vertical",minHeight:52}} value={form.notes} onChange={e=>set("notes",e.target.value)} placeholder="Scratches, special requests..."/></div>
          </div>
        )}
        {step===2&&(
          <div style={{display:"flex",flexDirection:"column",gap:7}}>
            <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:4}}>Select Services — {VEHICLE_CATEGORIES.find(c=>c.id===cat)?.label}</div>
            {services.map(svc=>{
              const sel=isSel(svc.id);const ss=selSvcs.find(s=>s.id===svc.id);
              let pd="";
              if(svc.pricingMode==="flat")pd="€"+svc.pricing;
              else if(svc.pricingMode==="by_category"){const p=svc.pricing[cat];pd=p?"€"+p:"POA";}
              else if(svc.pricingMode==="by_category_sub")pd="from €"+Math.min(...svc.subOptions.map(s=>s.pricing[cat]||999));
              else if(svc.pricingMode==="ceramic_tiers")pd="€"+svc.pricing["1yr"]+"+";
              return(
                <div key={svc.id}>
                  <button onClick={()=>toggleSvc(svc.id)} style={{width:"100%",background:sel?"rgba(132,204,22,0.12)":"#0d1117",border:"1px solid "+(sel?"#84cc16":"#21262d"),borderRadius:8,padding:"10px 14px",cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center",transition:"all 0.2s"}}>
                    <div style={{textAlign:"left"}}><div style={{fontSize:13,fontWeight:600,color:sel?"#84cc16":"#e6edf3"}}>{svc.name}</div>{svc.note&&<div style={{fontSize:11,color:"#7d8590",marginTop:1}}>{svc.note}</div>}</div>
                    <div style={{fontSize:13,fontWeight:800,color:sel?"#84cc16":"#7d8590",flexShrink:0,marginLeft:8}}>{pd}</div>
                  </button>
                  {sel&&svc.pricingMode==="by_category_sub"&&<div style={{display:"flex",gap:5,marginTop:5,paddingLeft:10}}>{svc.subOptions.map(sub=><button key={sub.id} onClick={()=>updSvc(svc.id,"subOption",sub.id)} style={{flex:1,padding:"6px 6px",background:ss?.subOption===sub.id?"rgba(132,204,22,0.2)":"#0d1117",border:"1px solid "+(ss?.subOption===sub.id?"#84cc16":"#21262d"),borderRadius:6,cursor:"pointer",color:ss?.subOption===sub.id?"#84cc16":"#7d8590",fontSize:11,fontWeight:700}}>{sub.label}<br/><span style={{fontSize:12,fontWeight:800}}>€{sub.pricing[cat]}</span></button>)}</div>}
                  {sel&&svc.pricingMode==="ceramic_tiers"&&<div style={{display:"flex",gap:5,marginTop:5,paddingLeft:10}}>{[["1yr","1 Year"],["3yr","3 Years"],["5yr","5 Years"]].map(([tier,label])=><button key={tier} onClick={()=>updSvc(svc.id,"tier",tier)} style={{flex:1,padding:"6px 6px",background:ss?.tier===tier?"rgba(132,204,22,0.2)":"#0d1117",border:"1px solid "+(ss?.tier===tier?"#84cc16":"#21262d"),borderRadius:6,cursor:"pointer",color:ss?.tier===tier?"#84cc16":"#7d8590",fontSize:11,fontWeight:700}}>{label}<br/><span style={{fontSize:12,fontWeight:800}}>€{svc.pricing[tier]}</span></button>)}</div>}
                  {sel&&(svc.id==="seat_wash"||svc.id==="headlight_restore")&&<div style={{display:"flex",alignItems:"center",gap:8,marginTop:5,paddingLeft:10}}><span style={{fontSize:12,color:"#7d8590"}}>{svc.id==="seat_wash"?"Seats:":"Headlights:"}</span>{[1,2,3,4,5,6].map(n=><button key={n} onClick={()=>updSvc(svc.id,"qty",n)} style={{width:28,height:28,borderRadius:6,background:(ss?.qty||1)===n?"#84cc16":"#0d1117",border:"1px solid "+((ss?.qty||1)===n?"#84cc16":"#21262d"),color:(ss?.qty||1)===n?"#000":"#7d8590",cursor:"pointer",fontSize:12,fontWeight:800}}>{n}</button>)}</div>}
                </div>
              );
            })}
            <div style={{marginTop:8}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em"}}>➕ Extras / Add-ons</div>
                <button onClick={addExtra} style={{background:"rgba(132,204,22,0.15)",border:"1px solid rgba(132,204,22,0.3)",borderRadius:6,padding:"4px 10px",color:"#84cc16",fontSize:12,fontWeight:700,cursor:"pointer"}}>+ Add Item</button>
              </div>
              {extras.length===0&&<div style={{textAlign:"center",padding:"10px 0",color:"#4b5563",fontSize:12}}>Wipers, fragrance, any custom item...</div>}
              {extras.map(ex=>(
                <div key={ex.id} style={{display:"flex",gap:7,alignItems:"center",marginBottom:7}}>
                  <input style={{flex:2,background:"#0d1117",border:"1px solid #21262d",borderRadius:7,padding:"8px 10px",color:"#e6edf3",fontSize:13,outline:"none",fontFamily:"inherit"}} value={ex.name} onChange={e=>updExtra(ex.id,"name",e.target.value)} placeholder="Item name"/>
                  <div style={{display:"flex",alignItems:"center",gap:4,flex:1}}><span style={{color:"#7d8590",fontSize:13}}>€</span><input type="number" style={{width:"100%",background:"#0d1117",border:"1px solid #21262d",borderRadius:7,padding:"8px 8px",color:"#84cc16",fontSize:13,fontWeight:700,outline:"none",fontFamily:"inherit"}} value={ex.price} onChange={e=>updExtra(ex.id,"price",e.target.value)} placeholder="0"/></div>
                  <button onClick={()=>rmExtra(ex.id)} style={{background:"none",border:"none",color:"#4b5563",fontSize:18,cursor:"pointer",padding:"0 4px"}}>✕</button>
                </div>
              ))}
            </div>
            {selSvcs.length>0&&<div style={{marginTop:4,padding:"11px 14px",background:"rgba(132,204,22,0.08)",border:"1px solid rgba(132,204,22,0.2)",borderRadius:8,display:"flex",justifyContent:"space-between",alignItems:"center"}}><span style={{fontSize:12,color:"#84cc16",fontWeight:700}}>Estimated Total</span><span style={{fontSize:18,fontWeight:900,color:"#84cc16"}}>€{svcsTotal+extrasTotal}</span></div>}
          </div>
        )}
        <div style={{display:"flex",gap:10,marginTop:20}}>
          {step===2&&<button onClick={()=>setStep(1)} style={{flex:1,padding:"11px 0",background:"transparent",border:"1px solid #21262d",borderRadius:8,color:"#7d8590",cursor:"pointer",fontWeight:600,fontSize:14}}>← Back</button>}
          {step===1?<button onClick={()=>setStep(2)} disabled={!form.ownerName||!form.plate} style={{flex:1,padding:"11px 0",background:!form.ownerName||!form.plate?"#1f2937":"#84cc16",border:"none",borderRadius:8,color:!form.ownerName||!form.plate?"#4b5563":"#000",cursor:!form.ownerName||!form.plate?"not-allowed":"pointer",fontWeight:700,fontSize:14}}>Continue →</button>
          :<button onClick={handleSubmit} disabled={selSvcs.length===0} style={{flex:2,padding:"11px 0",background:selSvcs.length===0?"#1f2937":"#84cc16",border:"none",borderRadius:8,color:selSvcs.length===0?"#4b5563":"#000",cursor:selSvcs.length===0?"not-allowed":"pointer",fontWeight:700,fontSize:14}}>✓ Check In Vehicle</button>}
        </div>
      </div>
    </div>
  );
}

// ─── VEHICLE DETAIL ────────────────────────────────────────────────────────────
function VehicleDetail({vehicle,onClose,onUpdate,onDelete,services}){
  const [price,setPrice]=useState(vehicle.price!=null?String(vehicle.price):"");
  const [payMethod,setPayMethod]=useState(vehicle.paymentMethod||null);
  const [paid,setPaid]=useState(vehicle.paid||false);
  const [cash,setCash]=useState("");
  const [delivery,setDelivery]=useState(toHHMM(vehicle.estimatedDelivery));
  const [extras,setExtras]=useState(vehicle.extras||[]);
  const [overrides,setOverrides]=useState(vehicle.svcOverrides||{});
  const [confirmDelete,setConfirmDelete]=useState(false);
  const addExtra=()=>setExtras(e=>[...e,{id:Date.now(),name:"",price:""}]);
  const updExtra=(id,k,v)=>setExtras(e=>e.map(x=>x.id===id?{...x,[k]:v}:x));
  const rmExtra=id=>setExtras(e=>e.filter(x=>x.id!==id));
  const cfg=STATUS_CONFIG[vehicle.status]; const cat=vehicle.vehicleCategory;
  const getEff=(svc,i)=>{if(overrides[i]!==undefined&&overrides[i]!=="")return parseFloat(overrides[i])||0;const p=getSvcPrice(svc,cat,services);return p?p*(svc.qty||1):0;};
  const svcsTotal=vehicle.services.reduce((s,sv,i)=>s+getEff(sv,i),0);
  const extrasTotal=extras.reduce((s,e)=>s+(parseFloat(e.price)||0),0);
  const autoTotal=svcsTotal+extrasTotal;
  const finalPrice=price?parseFloat(price):autoTotal;
  const cardAmt=cash&&finalPrice?Math.max(0,finalPrice-parseFloat(cash||0)):null;
  const nextStatus={waiting:"in_progress",in_progress:"ready",ready:"delivered"};
  const nextLabel={waiting:"Start Service",in_progress:"Mark as Ready",ready:"Mark Delivered"};
  const canProceed = vehicle.status!=="ready" || (payMethod && paid);
  const handleNext=()=>{
    const ns=nextStatus[vehicle.status];
    const now=new Date().toISOString();
    onUpdate(vehicle.id,{
      status:ns,price:finalPrice||null,paymentMethod:payMethod,paid,extras,svcOverrides:overrides,
      estimatedDelivery:hhmmToISO(delivery,vehicle.checkIn)||vehicle.estimatedDelivery,
      cashAmount:payMethod==="split"?parseFloat(cash)||null:null,
      cardAmount:payMethod==="split"?cardAmt:null,
      ...(ns==="in_progress"?{serviceStartedAt:now}:{}),
      ...(ns==="ready"?{serviceEndedAt:now}:{}),
    });
  };
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.88)",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,width:"100%",maxWidth:500,maxHeight:"92vh",overflow:"auto",padding:24}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14}}>
          <div><div style={{fontSize:22,fontWeight:900,color:"#e6edf3",letterSpacing:"0.05em"}}>{vehicle.plate}</div><div style={{fontSize:12,color:"#7d8590",marginTop:1}}>{vehicle.id} · {[vehicle.make,vehicle.color,vehicle.vehicleType].filter(Boolean).join(" ")}</div></div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#7d8590",fontSize:22,cursor:"pointer"}}>✕</button>
        </div>
        <StatusBadge status={vehicle.status}/><ProgressBar status={vehicle.status}/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,margin:"14px 0"}}>
          {[["Customer",vehicle.ownerName],["Phone",vehicle.phone],["Category",VEHICLE_CATEGORIES.find(c=>c.id===cat)?.label||cat],["Check-In",formatDate(vehicle.checkIn)+" "+formatTime(vehicle.checkIn)]].map(([k,v])=>(
            <div key={k} style={{background:"#0d1117",borderRadius:8,padding:"9px 12px"}}><div style={{fontSize:10,color:"#7d8590",fontWeight:700,textTransform:"uppercase"}}>{k}</div><div style={{fontSize:13,color:"#e6edf3",fontWeight:600,marginTop:3}}>{v}</div></div>
          ))}
        </div>
        <div style={{marginBottom:14}}>
          <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:6}}>Est. Delivery Time</div>
          <input type="time" style={{width:"100%",background:"#0d1117",border:"1px solid #21262d",borderRadius:8,padding:"9px 14px",color:"#e6edf3",fontSize:15,fontWeight:700,outline:"none",boxSizing:"border-box",fontFamily:"inherit",colorScheme:"dark"}} value={delivery} onChange={e=>setDelivery(e.target.value)}/>
        </div>
        <div style={{marginBottom:14}}>
          <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:7}}>Services</div>
          <div style={{display:"flex",flexDirection:"column",gap:4}}>
            {vehicle.services.map((s,i)=>{
              const stdP=getSvcPrice(s,cat,services); const stdT=stdP?stdP*(s.qty||1):null; const ov=overrides[i]!==undefined&&overrides[i]!=="";
              return(
                <div key={i} style={{background:"#0d1117",borderRadius:7,padding:"8px 12px"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
                    <span style={{fontSize:13,color:"#e6edf3",flex:1}}>{getSvcLabel(s,services)}</span>
                    <div style={{display:"flex",alignItems:"center",gap:5,flexShrink:0}}>
                      {ov&&stdT!=null&&<span style={{fontSize:11,color:"#7d8590",textDecoration:"line-through"}}>€{stdT}</span>}
                      <span style={{fontSize:12,color:"#7d8590"}}>€</span>
                      <input type="number" style={{width:72,background:ov?"rgba(132,204,22,0.1)":"#161b22",border:"1px solid "+(ov?"#84cc16":"#21262d"),borderRadius:6,padding:"5px 8px",color:ov?"#84cc16":"#e6edf3",fontSize:14,fontWeight:700,outline:"none",fontFamily:"inherit",textAlign:"right"}}
                        value={overrides[i]!==undefined?overrides[i]:(stdT!=null?stdT:"")}
                        onChange={e=>setOverrides(o=>({...o,[i]:e.target.value}))}
                        onFocus={()=>{if(overrides[i]===undefined&&stdT!=null)setOverrides(o=>({...o,[i]:String(stdT)}));}}/>
                      {ov&&<button onClick={()=>setOverrides(o=>{const n={...o};delete n[i];return n;})} style={{background:"none",border:"none",color:"#6b7280",fontSize:14,cursor:"pointer",padding:0}} title="Reset">↺</button>}
                    </div>
                  </div>
                </div>
              );
            })}
            {autoTotal>0&&<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:"rgba(132,204,22,0.08)",border:"1px solid rgba(132,204,22,0.2)",borderRadius:7,padding:"8px 12px",marginTop:2}}><span style={{fontSize:12,fontWeight:700,color:"#84cc16"}}>Subtotal</span><span style={{fontSize:16,fontWeight:900,color:"#84cc16"}}>€{autoTotal}</span></div>}
          </div>
        </div>
        <div style={{marginBottom:14}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
            <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em"}}>➕ Extras</div>
            <button onClick={addExtra} style={{background:"rgba(132,204,22,0.15)",border:"1px solid rgba(132,204,22,0.3)",borderRadius:6,padding:"4px 10px",color:"#84cc16",fontSize:12,fontWeight:700,cursor:"pointer"}}>+ Add</button>
          </div>
          {extras.length===0&&<div style={{fontSize:12,color:"#4b5563",textAlign:"center",padding:"6px 0"}}>No extras added</div>}
          {extras.map(ex=>(
            <div key={ex.id} style={{display:"flex",gap:7,alignItems:"center",marginBottom:6}}>
              <input style={{flex:2,background:"#0d1117",border:"1px solid #21262d",borderRadius:7,padding:"8px 10px",color:"#e6edf3",fontSize:13,outline:"none",fontFamily:"inherit"}} value={ex.name} onChange={e=>updExtra(ex.id,"name",e.target.value)} placeholder="e.g. Wipers..."/>
              <div style={{display:"flex",alignItems:"center",gap:4,flex:1}}><span style={{color:"#7d8590",fontSize:13}}>€</span><input type="number" style={{width:"100%",background:"#0d1117",border:"1px solid #21262d",borderRadius:7,padding:"8px 8px",color:"#84cc16",fontSize:13,fontWeight:700,outline:"none",fontFamily:"inherit"}} value={ex.price} onChange={e=>updExtra(ex.id,"price",e.target.value)} placeholder="0"/></div>
              <button onClick={()=>rmExtra(ex.id)} style={{background:"none",border:"none",color:"#4b5563",fontSize:18,cursor:"pointer",padding:"0 4px"}}>✕</button>
            </div>
          ))}
          {extrasTotal>0&&<div style={{display:"flex",justifyContent:"space-between",background:"#0d1117",borderRadius:7,padding:"7px 12px",marginTop:2}}><span style={{fontSize:12,color:"#7d8590"}}>Extras subtotal</span><span style={{fontSize:13,fontWeight:700,color:"#84cc16"}}>€{extrasTotal}</span></div>}
        </div>
        <div style={{marginBottom:14}}>
          <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:6}}>Final Price (€)</div>
          <input type="number" style={{width:"100%",background:"#0d1117",border:"1px solid #21262d",borderRadius:8,padding:"10px 14px",color:"#84cc16",fontSize:20,fontWeight:900,outline:"none",boxSizing:"border-box",fontFamily:"inherit"}} value={price} onChange={e=>setPrice(e.target.value)} placeholder={autoTotal>0?autoTotal+" (auto)":"Enter price..."}/>
        </div>
        <div style={{marginBottom:14}}>
          <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>Payment Method</div>
          <div style={{display:"flex",gap:7}}>
            {PAYMENT_METHODS.map(pm=>(
              <button key={pm.id} onClick={()=>{setPayMethod(pm.id);setCash("");}} style={{flex:1,padding:"10px 6px",background:payMethod===pm.id?"rgba(132,204,22,0.15)":"#0d1117",border:"1px solid "+(payMethod===pm.id?"#84cc16":"#21262d"),borderRadius:8,cursor:"pointer"}}>
                <div style={{fontSize:16}}>{pm.icon}</div><div style={{fontSize:11,fontWeight:700,color:payMethod===pm.id?"#84cc16":"#7d8590",marginTop:3}}>{pm.label}</div>
              </button>
            ))}
          </div>
          {payMethod==="split"&&finalPrice>0&&(
            <div style={{marginTop:10,background:"#0d1117",border:"1px solid #21262d",borderRadius:8,padding:12}}>
              <div style={{fontSize:11,color:"#7d8590",fontWeight:700,marginBottom:8}}>SPLIT BREAKDOWN</div>
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                <div style={{flex:1}}><div style={{fontSize:10,color:"#7d8590",marginBottom:4}}>💵 Cash (€)</div><input type="number" style={{width:"100%",background:"#161b22",border:"1px solid #21262d",borderRadius:6,padding:"7px 10px",color:"#e6edf3",fontSize:14,fontWeight:700,outline:"none",fontFamily:"inherit"}} value={cash} onChange={e=>setCash(e.target.value)} placeholder="0"/></div>
                <div style={{fontSize:18,color:"#374151",marginTop:16}}>+</div>
                <div style={{flex:1}}><div style={{fontSize:10,color:"#7d8590",marginBottom:4}}>💳 Card (€)</div><div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:6,padding:"7px 10px",color:"#84cc16",fontSize:14,fontWeight:700}}>{cash?cardAmt:"—"}</div></div>
                <div style={{fontSize:18,color:"#374151",marginTop:16}}>=</div>
                <div style={{flex:1}}><div style={{fontSize:10,color:"#7d8590",marginBottom:4}}>Total</div><div style={{background:"#161b22",border:"1px solid rgba(132,204,22,0.3)",borderRadius:6,padding:"7px 10px",color:"#84cc16",fontSize:14,fontWeight:800}}>€{finalPrice}</div></div>
              </div>
            </div>
          )}
          {payMethod&&<button onClick={()=>setPaid(!paid)} style={{width:"100%",marginTop:10,padding:"10px 0",background:paid?"rgba(34,197,94,0.15)":"#0d1117",border:"1px solid "+(paid?"#22c55e":"#21262d"),borderRadius:8,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:8}}><span style={{fontSize:16}}>{paid?"✅":"⬜"}</span><span style={{fontSize:13,fontWeight:700,color:paid?"#22c55e":"#7d8590"}}>{paid?"Payment Received":"Mark as Paid"}</span></button>}
        </div>
        {vehicle.notes&&<div style={{marginBottom:14,padding:11,background:"rgba(245,158,11,0.08)",border:"1px solid rgba(245,158,11,0.2)",borderRadius:8}}><div style={{fontSize:11,color:"#f59e0b",fontWeight:700,marginBottom:3}}>📝 NOTES</div><div style={{fontSize:13,color:"#d1d5db"}}>{vehicle.notes}</div></div>}
        {vehicle.status==="ready"&&(
          <div style={{marginBottom:14,padding:11,background:"rgba(34,197,94,0.08)",border:"1px solid rgba(34,197,94,0.2)",borderRadius:8,display:"flex",alignItems:"center",gap:10}}>
            <span style={{fontSize:22}}>💬</span>
            <div style={{flex:1}}><div style={{fontSize:12,color:"#22c55e",fontWeight:700}}>Notify via WhatsApp</div><div style={{fontSize:11,color:"#7d8590"}}>{vehicle.phone}</div></div>
            <a href={"https://wa.me/"+vehicle.phone.replace(/\D/g,"")+"?text="+encodeURIComponent(READY_MSG.replace("{name}",vehicle.ownerName).replace("{make}",vehicle.make||vehicle.vehicleType).replace("{plate}",vehicle.plate).replace("{address}",BIZ_ADDRESS).replace("{total}",finalPrice||""))} target="_blank" rel="noreferrer" style={{background:"#22c55e",color:"#000",padding:"8px 14px",borderRadius:8,fontSize:12,fontWeight:800,textDecoration:"none"}}>Send →</a>
          </div>
        )}
        <div style={{display:"flex",gap:10,flexDirection:"column"}}>
          <div style={{display:"flex",gap:10}}>
            <button onClick={onClose} style={{flex:1,padding:"11px 0",background:"transparent",border:"1px solid #21262d",borderRadius:8,color:"#7d8590",cursor:"pointer",fontWeight:600,fontSize:14}}>Close</button>
            {vehicle.status!=="delivered"&&<button onClick={handleNext} disabled={!canProceed} style={{flex:2,padding:"11px 0",background:canProceed?cfg.color:"#1f2937",border:"none",borderRadius:8,color:canProceed?"#000":"#4b5563",cursor:canProceed?"pointer":"not-allowed",fontWeight:700,fontSize:14}}>
              {nextLabel[vehicle.status]}{vehicle.status==="ready"&&!canProceed?" (Payment required)":""}  →
            </button>}
            {vehicle.status==="delivered"&&<button onClick={()=>onUpdate(vehicle.id,{status:"ready"})} style={{flex:2,padding:"11px 0",background:"rgba(245,158,11,0.15)",border:"1px solid rgba(245,158,11,0.4)",borderRadius:8,color:"#f59e0b",cursor:"pointer",fontWeight:700,fontSize:14}}>
              ↩ Reopen (back to Ready)
            </button>}
          </div>
          <button onClick={()=>setConfirmDelete(true)} style={{width:"100%",padding:"9px 0",background:"rgba(239,68,68,0.08)",border:"1px solid rgba(239,68,68,0.25)",borderRadius:8,color:"#f87171",cursor:"pointer",fontWeight:700,fontSize:13}}>
            🗑 Delete Vehicle Record
          </button>
        </div>
      </div>

      {/* Delete confirmation */}
      {confirmDelete&&(
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",zIndex:9000,display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
          <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,padding:28,width:"100%",maxWidth:340,textAlign:"center"}}>
            <div style={{fontSize:40,marginBottom:12}}>🗑</div>
            <div style={{fontSize:17,fontWeight:800,color:"#e6edf3",marginBottom:6}}>Delete Vehicle?</div>
            <div style={{fontSize:15,fontWeight:900,color:"#84cc16",marginBottom:6}}>{vehicle.plate}</div>
            <div style={{fontSize:13,color:"#7d8590",marginBottom:20}}>This record will be permanently removed and cannot be recovered.</div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setConfirmDelete(false)} style={{flex:1,padding:"12px 0",background:"transparent",border:"1px solid #21262d",borderRadius:8,color:"#7d8590",cursor:"pointer",fontWeight:600,fontSize:14}}>Cancel</button>
              <button onClick={()=>{setConfirmDelete(false);onDelete(vehicle.id);}} style={{flex:2,padding:"12px 0",background:"#ef4444",border:"none",borderRadius:8,color:"#fff",cursor:"pointer",fontWeight:800,fontSize:14}}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── CUSTOMER VIEW ─────────────────────────────────────────────────────────────
function CustomerView({vehicles,onStaffLogin,services}){
  const [search,setSearch]=useState(""); const [result,setResult]=useState(null); const [notFound,setNotFound]=useState(false);
  const find=()=>{const q=search.trim().toUpperCase();const f=vehicles.find(v=>v.plate.replace(/\s/g,"")===q.replace(/\s/g,"")||v.id===q);if(f){setResult(f);setNotFound(false);}else{setResult(null);setNotFound(true);}};
  return(
    <div style={{minHeight:"100vh",background:"#0d1117",fontFamily:"'Barlow',sans-serif"}}>
      <div style={{background:"linear-gradient(135deg,#0d1117 0%,#161b22 100%)",borderBottom:"1px solid #21262d",padding:"32px 20px 36px",textAlign:"center"}}>
        <div style={{fontSize:30,fontWeight:900,color:"#e6edf3",letterSpacing:"-0.02em"}}>{nameShort.replace(nameHighlight,"")}<span style={{color:PRIMARY}}>{nameHighlight}</span></div>
        <div style={{fontSize:11,color:"#7d8590",letterSpacing:"0.15em",marginTop:3}}>{tagline}</div>
        <div style={{marginTop:24,fontSize:19,fontWeight:700,color:"#e6edf3"}}>Track Your Vehicle</div>
        <div style={{fontSize:13,color:"#7d8590",marginTop:5}}>Enter your plate number or job ID</div>
        <div style={{display:"flex",gap:8,maxWidth:380,margin:"18px auto 0"}}>
          <input style={{flex:1,background:"#161b22",border:"1px solid #30363d",borderRadius:10,padding:"12px 16px",color:"#e6edf3",fontSize:16,fontWeight:800,letterSpacing:"0.08em",outline:"none",fontFamily:"inherit",textTransform:"uppercase"}} value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>e.key==="Enter"&&find()} placeholder="e.g. ABH 234"/>
          <button onClick={find} style={{background:"#84cc16",border:"none",borderRadius:10,padding:"12px 20px",color:"#000",fontWeight:800,fontSize:14,cursor:"pointer"}}>Search</button>
        </div>
      </div>
      <div style={{maxWidth:480,margin:"0 auto",padding:"24px 16px"}}>
        {notFound&&<div style={{textAlign:"center",padding:32,background:"#161b22",border:"1px solid #21262d",borderRadius:12}}><div style={{fontSize:32,marginBottom:10}}>🔍</div><div style={{color:"#e6edf3",fontWeight:700}}>Vehicle not found</div><div style={{color:"#7d8590",fontSize:13,marginTop:5}}>Check the plate number and try again</div></div>}
        {result&&(()=>{
          const cfg=STATUS_CONFIG[result.status]; const total=calcVTotal(result,services);
          return(
            <div style={{background:"#161b22",border:"1px solid "+cfg.color+"40",borderRadius:16,overflow:"hidden",boxShadow:"0 0 30px "+cfg.color+"15"}}>
              <div style={{background:cfg.bg,padding:"16px 20px",borderBottom:"1px solid "+cfg.color+"30"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div><div style={{fontSize:22,fontWeight:900,color:cfg.color}}>{cfg.icon} {cfg.label}</div><div style={{fontSize:12,color:cfg.color+"99",marginTop:2}}>{result.status==="ready"?"Your car is ready for pickup!":result.status==="in_progress"?"Our team is working on your vehicle":result.status==="waiting"?"Your vehicle is queued":"Vehicle has been delivered"}</div></div>
                  <div style={{fontSize:38}}>{result.status==="ready"?"🎉":result.status==="in_progress"?"⚙️":result.status==="waiting"?"⏱️":"✅"}</div>
                </div>
                <ProgressBar status={result.status}/>
              </div>
              <div style={{padding:20}}>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:14}}>
                  {[["Plate",result.plate],["Vehicle",result.make||result.vehicleType],["Check-In",formatTime(result.checkIn)],["Est. Delivery",formatTime(result.estimatedDelivery)]].map(([k,v])=>(
                    <div key={k} style={{background:"#0d1117",borderRadius:8,padding:"9px 12px"}}><div style={{fontSize:10,color:"#7d8590",fontWeight:700,textTransform:"uppercase"}}>{k}</div><div style={{fontSize:14,color:"#e6edf3",fontWeight:700,marginTop:3}}>{v}</div></div>
                  ))}
                </div>
                <div style={{marginBottom:14}}>
                  <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",marginBottom:7}}>Services</div>
                  <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
                    {result.services.map((s,i)=><span key={i} style={{background:"rgba(132,204,22,0.1)",color:"#84cc16",border:"1px solid rgba(132,204,22,0.25)",borderRadius:6,padding:"3px 10px",fontSize:12,fontWeight:600}}>{getSvcLabel(s,services)}</span>)}
                    {(result.extras||[]).filter(e=>e.name).map((e,i)=><span key={"x"+i} style={{background:"rgba(139,92,246,0.1)",color:"#a78bfa",border:"1px solid rgba(139,92,246,0.25)",borderRadius:6,padding:"3px 10px",fontSize:12,fontWeight:600}}>{e.name}{e.price?" €"+e.price:""}</span>)}
                  </div>
                </div>
                {total>0&&<div style={{background:"rgba(132,204,22,0.08)",border:"1px solid rgba(132,204,22,0.2)",borderRadius:10,padding:"12px 16px",textAlign:"center",marginBottom:14}}><div style={{fontSize:11,color:"#84cc16",fontWeight:700,textTransform:"uppercase"}}>Total Price</div><div style={{fontSize:30,fontWeight:900,color:"#84cc16",marginTop:3}}>€{total}</div></div>}
                <div style={{background:"#0d1117",borderRadius:10,padding:"11px 14px",display:"flex",gap:10,alignItems:"center"}}><span style={{fontSize:18}}>📍</span><div><div style={{fontSize:12,fontWeight:700,color:"#e6edf3"}}>{BIZ_ADDRESS}</div><div style={{fontSize:11,color:"#7d8590"}}>{BIZ_ADDRESS_SUB}</div></div></div>
              </div>
            </div>
          );
        })()}
        <button onClick={onStaffLogin} style={{width:"100%",marginTop:14,padding:"11px 0",background:"transparent",border:"1px solid #21262d",borderRadius:10,color:"#7d8590",cursor:"pointer",fontWeight:600,fontSize:13,fontFamily:"inherit"}}>Staff Login →</button>
      </div>
    </div>
  );
}

// ─── CUSTOMERS MODULE ─────────────────────────────────────────────────────────
function CustomersModule({customers,onSave,onDelete,onSaveOne,onClose}){
  const [tab,setTab]=useState("list"); // "list" | "promo" | "add"
  const [search,setSearch]=useState("");
  const [selected,setSelected]=useState(new Set());
  const [promoMsg,setPromoMsg]=useState(PROMO_MSG.replace("{businessName}",BIZ_NAME).replace("{address}",BIZ_ADDRESS).replace("{phone}",BIZ_PHONE));
  const [sent,setSent]=useState(new Set());
  const [editC,setEditC]=useState(null);
  const [selHistory,setSelHistory]=useState(null);
  const [confirmDelC,setConfirmDelC]=useState(null);
  const [newC,setNewC]=useState({name:"",phone:"",plate:"",make:"",notes:""});

  const filtered=customers.filter(c=>!search||c.name.toLowerCase().includes(search.toLowerCase())||c.phone.includes(search)||c.plate.toLowerCase().includes(search.toLowerCase()));

  const toggleSel=id=>setSelected(s=>{const n=new Set(s);n.has(id)?n.delete(id):n.add(id);return n;});
  const selAll=()=>setSelected(new Set(filtered.map(c=>c.id)));
  const selNone=()=>setSelected(new Set());
  const selectedCustomers=customers.filter(c=>selected.has(c.id));

  const buildMsg=(c)=>promoMsg.replace("{name}",c.name.split(" ")[0]);
  const waLink=(c)=>`https://wa.me/${c.phone.replace(/\D/g,"")}?text=${encodeURIComponent(buildMsg(c))}`;

  const handleSendAll=()=>{
    if(selectedCustomers.length===0)return;
    // Open first unsent, mark all as sent
    const first=selectedCustomers.find(c=>!sent.has(c.id));
    if(first){ window.open(waLink(first),"_blank"); setSent(s=>new Set([...s,first.id])); }
  };
  const handleSendOne=(c)=>{ window.open(waLink(c),"_blank"); setSent(s=>new Set([...s,c.id])); };

  const handleAddCustomer=()=>{
    if(!newC.name||!newC.phone)return;
    const c={id:"c"+Date.now(),...newC,visits:0,lastVisit:null,totalSpent:0,tags:[]};
    onSave([...customers,c]);
    if(onSaveOne) onSaveOne(c);
    setNewC({name:"",phone:"",plate:"",make:"",notes:""});
    setTab("list");
  };
  const handleDeleteCustomer=(id)=>{ onSave(customers.filter(c=>c.id!==id)); if(onDelete) onDelete(id); };
  const handleUpdateCustomer=(id,updates)=>{ onSave(customers.map(c=>c.id===id?{...c,...updates}:c)); setEditC(null); };

  const iS={width:"100%",background:"#0d1117",border:"1px solid #21262d",borderRadius:7,padding:"8px 10px",color:"#e6edf3",fontSize:13,outline:"none",fontFamily:"inherit",boxSizing:"border-box"};
  const lS={fontSize:11,fontWeight:700,color:"#7d8590",letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:5,display:"block"};

  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",zIndex:3000,display:"flex",alignItems:"center",justifyContent:"center",padding:16,fontFamily:"'Barlow',sans-serif"}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,width:"100%",maxWidth:640,maxHeight:"94vh",overflow:"hidden",display:"flex",flexDirection:"column"}}>

        {/* Header */}
        <div style={{padding:"16px 20px",borderBottom:"1px solid #21262d",display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0}}>
          <div style={{fontSize:17,fontWeight:800,color:"#e6edf3"}}>👥 Customers <span style={{fontSize:13,color:"#7d8590",fontWeight:400}}>({customers.length})</span></div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#7d8590",fontSize:22,cursor:"pointer"}}>✕</button>
        </div>

        {/* Tabs */}
        <div style={{display:"flex",borderBottom:"1px solid #21262d",flexShrink:0}}>
          {[["list","📋 List"],["promo","📣 Promotion"],["add","➕ Add"]].map(([t,l])=>(
            <button key={t} onClick={()=>setTab(t)} style={{flex:1,padding:"10px 0",background:"none",border:"none",borderBottom:`2px solid ${tab===t?"#84cc16":"transparent"}`,color:tab===t?"#84cc16":"#7d8590",fontWeight:700,fontSize:13,cursor:"pointer",fontFamily:"inherit"}}>
              {l}
            </button>
          ))}
        </div>

        <div style={{overflow:"auto",flex:1,padding:16}}>

          {/* ── LIST TAB ── */}
          {tab==="list"&&(
            <>
              <input style={{...iS,marginBottom:10}} value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔍 Search name, phone, plate..."/>
              <div style={{display:"flex",flexDirection:"column",gap:6}}>
                {filtered.length===0&&<div style={{textAlign:"center",padding:24,color:"#7d8590",fontSize:13}}>No customers found</div>}
                {filtered.map(c=>(
                  <div key={c.id} style={{background:"#0d1117",border:"1px solid #21262d",borderRadius:10,padding:"12px 14px"}}>
                    {editC===c.id?(
                      <div style={{display:"flex",flexDirection:"column",gap:8}}>
                        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                          <div><label style={lS}>Name</label><input style={iS} value={c.name} onChange={e=>onSave(customers.map(x=>x.id===c.id?{...x,name:e.target.value}:x))}/></div>
                          <div><label style={lS}>Phone</label><input style={iS} value={c.phone} onChange={e=>onSave(customers.map(x=>x.id===c.id?{...x,phone:e.target.value}:x))}/></div>
                          <div><label style={lS}>Plate</label><input style={{...iS,textTransform:"uppercase"}} value={c.plate} onChange={e=>onSave(customers.map(x=>x.id===c.id?{...x,plate:e.target.value.toUpperCase()}:x))}/></div>
                          <div><label style={lS}>Make</label><input style={iS} value={c.make} onChange={e=>onSave(customers.map(x=>x.id===c.id?{...x,make:e.target.value}:x))}/></div>
                        </div>
                        <input style={iS} value={c.notes} onChange={e=>onSave(customers.map(x=>x.id===c.id?{...x,notes:e.target.value}:x))} placeholder="Notes..."/>
                        <div style={{display:"flex",gap:8}}>
                          <button onClick={()=>setEditC(null)} style={{flex:1,padding:"7px 0",background:"#84cc16",border:"none",borderRadius:6,color:"#000",fontWeight:700,cursor:"pointer",fontSize:13}}>Save</button>
                          <button onClick={()=>setEditC(null)} style={{flex:1,padding:"7px 0",background:"transparent",border:"1px solid #21262d",borderRadius:6,color:"#7d8590",cursor:"pointer",fontSize:13}}>Cancel</button>
                        </div>
                      </div>
                    ):(
                      <>
                        <div style={{display:"flex",alignItems:"center",gap:10}}>
                          <div style={{width:38,height:38,borderRadius:"50%",background:"rgba(132,204,22,0.12)",border:"2px solid rgba(132,204,22,0.3)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:15,fontWeight:900,color:"#84cc16",flexShrink:0}}>
                            {c.name.charAt(0).toUpperCase()}
                          </div>
                          <div style={{flex:1,minWidth:0}}>
                            <div style={{fontSize:14,fontWeight:700,color:"#e6edf3"}}>{c.name}</div>
                            <div style={{fontSize:11,color:"#7d8590",marginTop:1}}>{c.phone} · {c.plate} · {c.make||"—"}</div>
                            <div style={{fontSize:11,color:"#7d8590",marginTop:1}}>
                              {c.visits||0} visit{(c.visits||0)!==1?"s":""} · €{(c.totalSpent||0).toFixed(2)} total
                              {c.lastVisit&&<span> · Last: {new Date(c.lastVisit).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</span>}
                            </div>
                            {c.notes&&<div style={{fontSize:11,color:"#f59e0b",marginTop:1}}>📝 {c.notes}</div>}
                          </div>
                          <div style={{display:"flex",gap:6,flexShrink:0}}>
                            <button onClick={()=>setEditC(editC===c.id?null:c.id)} style={{background:"transparent",border:"1px solid #21262d",borderRadius:6,padding:"4px 8px",color:"#7d8590",cursor:"pointer",fontSize:11}}>✏️</button>
                            <button onClick={()=>handleSendOne(c)} style={{background:"rgba(34,197,94,0.12)",border:"1px solid rgba(34,197,94,0.3)",borderRadius:6,padding:"4px 8px",color:"#22c55e",cursor:"pointer",fontSize:11,fontWeight:700}}>💬</button>
                            <button onClick={()=>setSelHistory(selHistory===c.id?null:c.id)} style={{background:"rgba(132,204,22,0.12)",border:"1px solid rgba(132,204,22,0.3)",borderRadius:6,padding:"4px 8px",color:"#84cc16",cursor:"pointer",fontSize:11,fontWeight:700}}>📋</button>
                            <button onClick={()=>setConfirmDelC(c.id)} style={{background:"rgba(239,68,68,0.1)",border:"1px solid rgba(239,68,68,0.2)",borderRadius:6,padding:"4px 8px",color:"#f87171",cursor:"pointer",fontSize:11}}>✕</button>
                          </div>
                        </div>

                        {/* Visit History */}
                        {selHistory===c.id&&(
                          <div style={{marginTop:12,borderTop:"1px solid #21262d",paddingTop:10}}>
                            <div style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>Visit History</div>
                            {(!c.history||c.history.length===0)?(
                              <div style={{fontSize:12,color:"#4b5563",textAlign:"center",padding:"8px 0"}}>No visits recorded yet</div>
                            ):(
                              <div style={{display:"flex",flexDirection:"column",gap:6}}>
                                {[...(c.history||[])].reverse().map((h,i)=>(
                                  <div key={i} style={{background:"#161b22",borderRadius:7,padding:"8px 12px"}}>
                                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:3}}>
                                      <span style={{fontSize:12,fontWeight:700,color:"#e6edf3"}}>{new Date(h.date).toLocaleDateString("en-GB",{weekday:"short",day:"2-digit",month:"short",year:"numeric"})}</span>
                                      <span style={{fontSize:13,fontWeight:900,color:"#84cc16"}}>€{(h.total||0).toFixed(2)}</span>
                                    </div>
                                    <div style={{fontSize:11,color:"#7d8590"}}>{h.plate} · {h.make}</div>
                                    <div style={{fontSize:11,color:"#7d8590",marginTop:2}}>{h.services}{h.extras?` + ${h.extras}`:""}</div>
                                    <div style={{fontSize:10,color:"#4b5563",marginTop:2}}>{h.paymentMethod==="cash"?"💵 Cash":h.paymentMethod==="card"?"💳 Card":"💵💳 Cash+Card"}</div>
                                  </div>
                                ))}
                                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:"rgba(132,204,22,0.08)",border:"1px solid rgba(132,204,22,0.2)",borderRadius:7,padding:"8px 12px",marginTop:2}}>
                                  <span style={{fontSize:12,fontWeight:700,color:"#84cc16"}}>Total Spent</span>
                                  <span style={{fontSize:15,fontWeight:900,color:"#84cc16"}}>€{(c.totalSpent||0).toFixed(2)}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ── PROMO TAB ── */}
          {tab==="promo"&&(
            <>
              {/* Message editor */}
              <div style={{marginBottom:14}}>
                <label style={lS}>Message Template</label>
                <textarea style={{...iS,minHeight:90,resize:"vertical",lineHeight:1.5}} value={promoMsg} onChange={e=>setPromoMsg(e.target.value)}/>
                <div style={{fontSize:11,color:"#7d8590",marginTop:5}}>
                  Use <span style={{color:"#84cc16",fontWeight:700}}>{"{name}"}</span> for customer's first name
                </div>
              </div>

              {/* Preview */}
              <div style={{padding:"10px 14px",background:"rgba(34,197,94,0.08)",border:"1px solid rgba(34,197,94,0.2)",borderRadius:8,marginBottom:14,fontSize:12,color:"#d1d5db",lineHeight:1.5}}>
                <div style={{fontSize:10,color:"#22c55e",fontWeight:700,marginBottom:4}}>PREVIEW</div>
                {buildMsg({name:customers[0]?.name||"Customer Name"})}
              </div>

              {/* Select customers */}
              <div style={{marginBottom:10}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                  <label style={{...lS,marginBottom:0}}>Select Recipients ({selected.size}/{customers.length})</label>
                  <div style={{display:"flex",gap:6}}>
                    <button onClick={selAll} style={{background:"transparent",border:"1px solid #21262d",borderRadius:5,padding:"3px 8px",color:"#7d8590",cursor:"pointer",fontSize:11}}>All</button>
                    <button onClick={selNone} style={{background:"transparent",border:"1px solid #21262d",borderRadius:5,padding:"3px 8px",color:"#7d8590",cursor:"pointer",fontSize:11}}>None</button>
                  </div>
                </div>
                <input style={{...iS,marginBottom:8}} value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔍 Filter customers..."/>
                <div style={{display:"flex",flexDirection:"column",gap:5,maxHeight:220,overflow:"auto"}}>
                  {filtered.map(c=>(
                    <div key={c.id} onClick={()=>toggleSel(c.id)} style={{display:"flex",alignItems:"center",gap:10,padding:"8px 12px",background:selected.has(c.id)?"rgba(132,204,22,0.1)":"#0d1117",border:`1px solid ${selected.has(c.id)?"#84cc16":"#21262d"}`,borderRadius:8,cursor:"pointer",transition:"all 0.15s"}}>
                      <div style={{width:18,height:18,borderRadius:4,background:selected.has(c.id)?"#84cc16":"transparent",border:`2px solid ${selected.has(c.id)?"#84cc16":"#374151"}`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,fontSize:11,color:"#000",fontWeight:900}}>
                        {selected.has(c.id)&&"✓"}
                      </div>
                      <div style={{flex:1}}>
                        <div style={{fontSize:13,fontWeight:700,color:"#e6edf3"}}>{c.name}</div>
                        <div style={{fontSize:11,color:"#7d8590"}}>{c.phone} · {c.plate}</div>
                      </div>
                      {sent.has(c.id)&&<span style={{fontSize:11,color:"#22c55e",fontWeight:700}}>✅ Sent</span>}
                    </div>
                  ))}
                </div>
              </div>

              {/* Send instructions */}
              {selected.size>0&&(
                <div style={{padding:"10px 14px",background:"rgba(245,158,11,0.08)",border:"1px solid rgba(245,158,11,0.2)",borderRadius:8,marginBottom:12,fontSize:12,color:"#fbbf24"}}>
                  💡 WhatsApp will open for each customer. Send the message, come back, click next.
                </div>
              )}

              {/* Send buttons */}
              <div style={{display:"flex",flexDirection:"column",gap:8}}>
                {selectedCustomers.filter(c=>!sent.has(c.id)).map(c=>(
                  <div key={c.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:"#0d1117",borderRadius:8,padding:"8px 12px"}}>
                    <div>
                      <div style={{fontSize:13,fontWeight:700,color:"#e6edf3"}}>{c.name}</div>
                      <div style={{fontSize:11,color:"#7d8590"}}>{c.phone}</div>
                    </div>
                    <button onClick={()=>handleSendOne(c)} style={{background:"#22c55e",border:"none",borderRadius:7,padding:"7px 14px",color:"#000",fontWeight:800,fontSize:12,cursor:"pointer"}}>
                      💬 Send
                    </button>
                  </div>
                ))}
                {selected.size>0&&selectedCustomers.filter(c=>!sent.has(c.id)).length===0&&(
                  <div style={{textAlign:"center",padding:16,color:"#22c55e",fontWeight:700,fontSize:14}}>✅ All messages sent!</div>
                )}
              </div>

              {selected.size>0&&(
                <div style={{fontSize:12,color:"#7d8590",textAlign:"center",marginTop:10}}>
                  {sent.size} of {selected.size} sent
                </div>
              )}
            </>
          )}

          {/* ── ADD TAB ── */}
          {tab==="add"&&(
            <div style={{display:"flex",flexDirection:"column",gap:12}}>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                <div><label style={lS}>Name *</label><input style={iS} value={newC.name} onChange={e=>setNewC(n=>({...n,name:e.target.value}))} placeholder="John Smith"/></div>
                <div><label style={lS}>Phone *</label><input style={iS} value={newC.phone} onChange={e=>setNewC(n=>({...n,phone:e.target.value}))} placeholder="+356 9900 0000"/></div>
                <div><label style={lS}>Plate</label><input style={{...iS,textTransform:"uppercase"}} value={newC.plate} onChange={e=>setNewC(n=>({...n,plate:e.target.value.toUpperCase()}))} placeholder="ABC 123"/></div>
                <div><label style={lS}>Make & Model</label><input style={iS} value={newC.make} onChange={e=>setNewC(n=>({...n,make:e.target.value}))} placeholder="BMW 3 Series"/></div>
              </div>
              <div><label style={lS}>Notes</label><input style={iS} value={newC.notes} onChange={e=>setNewC(n=>({...n,notes:e.target.value}))} placeholder="VIP, allergies, preferences..."/></div>
              <button onClick={handleAddCustomer} disabled={!newC.name||!newC.phone} style={{padding:"12px 0",background:!newC.name||!newC.phone?"#1f2937":"#84cc16",border:"none",borderRadius:8,color:!newC.name||!newC.phone?"#4b5563":"#000",fontWeight:800,fontSize:14,cursor:!newC.name||!newC.phone?"not-allowed":"pointer"}}>
                ➕ Add Customer
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Customer delete confirmation */}
      {confirmDelC&&(()=>{
        const c=customers.find(x=>x.id===confirmDelC);
        if(!c) return null;
        return(
          <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",zIndex:9000,display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
            <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,padding:28,width:"100%",maxWidth:340,textAlign:"center"}}>
              <div style={{fontSize:40,marginBottom:12}}>🗑</div>
              <div style={{fontSize:17,fontWeight:800,color:"#e6edf3",marginBottom:6}}>Delete Customer?</div>
              <div style={{fontSize:15,fontWeight:900,color:"#84cc16",marginBottom:6}}>{c.name}</div>
              <div style={{fontSize:13,color:"#7d8590",marginBottom:20}}>Visit history will also be removed. This cannot be undone.</div>
              <div style={{display:"flex",gap:10}}>
                <button onClick={()=>setConfirmDelC(null)} style={{flex:1,padding:"12px 0",background:"transparent",border:"1px solid #21262d",borderRadius:8,color:"#7d8590",cursor:"pointer",fontWeight:600,fontSize:14}}>Cancel</button>
                <button onClick={()=>{const id=confirmDelC;setConfirmDelC(null);handleDeleteCustomer(id);}} style={{flex:2,padding:"12px 0",background:"#ef4444",border:"none",borderRadius:8,color:"#fff",cursor:"pointer",fontWeight:800,fontSize:14}}>Delete</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}


const DEMO_VEHICLES=[
  {id:"GW-001",plate:"ABH 234",ownerName:"Michael Torres",phone:"+356 9912 3456",make:"BMW X5",vehicleCategory:"sedan",vehicleType:"SUV",color:"Black",services:[{id:"premium_wash",subOption:"inout"},{id:"interior_clean"}],extras:[],status:"in_progress",checkIn:new Date(new Date().setHours(9,30,0,0)).toISOString(),estimatedDelivery:new Date(new Date().setHours(11,30,0,0)).toISOString(),notes:"Extra attention on roof",price:null,paymentMethod:null,paid:false},
  {id:"GW-002",plate:"CDK 891",ownerName:"Sarah Mitchell",phone:"+356 9923 4567",make:"VW Polo",vehicleCategory:"small",vehicleType:"Hatchback",color:"White",services:[{id:"premium_wash",subOption:"outside"},{id:"quick_wax"}],extras:[],status:"delivered",checkIn:new Date(new Date().setHours(8,0,0,0)).toISOString(),estimatedDelivery:new Date(new Date().setHours(9,30,0,0)).toISOString(),notes:"",price:40,paymentMethod:"cash",paid:true},
  {id:"GW-003",plate:"EFT 112",ownerName:"David Chen",phone:"+356 9934 5678",make:"Toyota Camry",vehicleCategory:"sedan",vehicleType:"Sedan",color:"Silver",services:[{id:"machine_polish"}],extras:[],status:"waiting",checkIn:new Date(new Date().setHours(10,15,0,0)).toISOString(),estimatedDelivery:new Date(new Date().setHours(14,15,0,0)).toISOString(),notes:"Scratches on driver door",price:null,paymentMethod:null,paid:false},
];

// ─── VEHICLE HISTORY ──────────────────────────────────────────────────────────
function VehicleHistory({vehicles,services,onSelect,onClose}){
  const [date,setDate]=useState(todayKey());
  const iS={background:"#0d1117",border:"1px solid #21262d",borderRadius:7,padding:"8px 12px",color:"#e6edf3",fontSize:13,outline:"none",fontFamily:"inherit",colorScheme:"dark"};
  const dayVehicles=vehicles.filter(v=>dateKey(v.checkIn)===date).sort((a,b)=>new Date(b.checkIn)-new Date(a.checkIn));
  const totalRev=dayVehicles.filter(v=>v.status==="delivered").reduce((s,v)=>s+calcVTotal(v,services),0);
  const pending=dayVehicles.filter(v=>v.status!=="delivered").length;
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.92)",zIndex:3000,display:"flex",alignItems:"center",justifyContent:"center",padding:16,fontFamily:"'Barlow',sans-serif"}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,width:"100%",maxWidth:580,maxHeight:"94vh",overflow:"auto",display:"flex",flexDirection:"column"}}>
        <div style={{padding:"16px 20px",borderBottom:"1px solid #21262d",display:"flex",justifyContent:"space-between",alignItems:"center",flexShrink:0}}>
          <div style={{fontSize:17,fontWeight:800,color:"#e6edf3"}}>🗓 Vehicle History</div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#7d8590",fontSize:22,cursor:"pointer"}}>✕</button>
        </div>
        <div style={{padding:16,borderBottom:"1px solid #21262d",flexShrink:0}}>
          <input type="date" style={{...iS,width:"100%",boxSizing:"border-box"}} value={date} onChange={e=>setDate(e.target.value)}/>
          {dayVehicles.length>0&&(
            <>
              <div style={{display:"flex",gap:10,marginTop:10}}>
                {[["Vehicles",dayVehicles.length,"#e6edf3"],["Delivered",dayVehicles.filter(v=>v.status==="delivered").length,"#22c55e"],["Revenue","€"+totalRev.toFixed(0),"#84cc16"]].map(([l,v,c])=>(
                  <div key={l} style={{flex:1,background:"#0d1117",borderRadius:8,padding:"8px 10px",textAlign:"center"}}>
                    <div style={{fontSize:18,fontWeight:900,color:c}}>{v}</div>
                    <div style={{fontSize:10,color:"#7d8590",textTransform:"uppercase",marginTop:2}}>{l}</div>
                  </div>
                ))}
              </div>
              {pending>0&&(
                <div style={{marginTop:10,padding:"8px 12px",background:"rgba(245,158,11,0.1)",border:"1px solid rgba(245,158,11,0.25)",borderRadius:8,fontSize:12,color:"#f59e0b"}}>
                  ⚠️ {pending} vehicle{pending>1?"s":""} not delivered — tap a card to update or delete
                </div>
              )}
            </>
          )}
        </div>
        <div style={{overflow:"auto",flex:1,padding:16}}>
          {dayVehicles.length===0?(
            <div style={{textAlign:"center",padding:40,color:"#7d8590"}}>
              <div style={{fontSize:32,marginBottom:10}}>🔍</div>
              <div>No vehicles for {date}</div>
            </div>
          ):(
            <div style={{display:"flex",flexDirection:"column",gap:8}}>
              {dayVehicles.map(v=>{
                const total=calcVTotal(v,services);
                const sc=STATUS_CONFIG[v.status];
                return(
                  <div key={v.id} onClick={()=>onSelect(v)} className="vc" style={{background:"#0d1117",border:"1px solid #21262d",borderRadius:10,padding:"12px 14px",cursor:"pointer"}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                      <div style={{display:"flex",gap:10,alignItems:"center"}}>
                        <div style={{background:"#161b22",borderRadius:7,padding:"5px 10px",textAlign:"center"}}>
                          <div style={{fontSize:12,fontWeight:700,color:"#e6edf3"}}>{v.make||v.vehicleType}</div>
                          <div style={{fontSize:13,fontWeight:900,color:"#84cc16"}}>{v.plate}</div>
                        </div>
                        <div>
                          <div style={{fontSize:13,fontWeight:700,color:"#e6edf3"}}>{v.ownerName}</div>
                          <div style={{fontSize:11,color:"#7d8590"}}>{v.phone}</div>
                        </div>
                      </div>
                      <div style={{textAlign:"right"}}>
                        <span style={{background:sc.bg,color:sc.color,border:"1px solid "+sc.color+"40",borderRadius:6,padding:"2px 8px",fontSize:11,fontWeight:700}}>{sc.icon} {sc.label}</span>
                        {total>0&&<div style={{fontSize:15,fontWeight:900,color:"#84cc16",marginTop:4}}>€{total}</div>}
                      </div>
                    </div>
                    <div style={{fontSize:11,color:"#7d8590"}}>{v.services.map(s=>getSvcLabel(s,services)).join(" · ")}</div>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:2}}>
                      <div style={{fontSize:11,color:"#7d8590"}}>
                        Check-in: {formatTime(v.checkIn)} · Delivery: {formatTime(v.estimatedDelivery)}
                        {v.paymentMethod&&<span> · {v.paymentMethod==="cash"?"💵 Cash":v.paymentMethod==="card"?"💳 Card":"💵💳 Split"}{v.paid?" ✓":""}</span>}
                      </div>
                      <span style={{fontSize:16,color:"#30363d",flexShrink:0}}>›</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function App(){
  const [view,setView]=useState("customer");
  const [vehicles,setVehicles]=useState([]);
  const [services,setServices]=useState(DEFAULT_SERVICES);
  const [staff,setStaff]=useState(DEFAULT_STAFF);
  const [timesheets,setTimesheets]=useState({});
  const [expenses,setExpenses]=useState({});
  const [closedDays,setClosedDays]=useState([]);
  const [customers,setCustomers]=useState([]);
  const [modal,setModal]=useState(null);
  const [selV,setSelV]=useState(null);
  const [filter,setFilter]=useState("all");
  const [searchQ,setSearchQ]=useState("");
  const [pin,setPin]=useState("");
  const [pinErr,setPinErr]=useState(false);
  const [loggedInStaff,setLoggedInStaff]=useState(null);
  const [currentManagerPin,setCurrentManagerPin]=useState(MANAGER_PIN);
  const [loading,setLoading]=useState(true);

  // ── LOAD FROM SUPABASE ──────────────────────────────────────────────────────
  useEffect(()=>{
    const load = async () => {
      try {
        // Vehicles — last 90 days only
        const ninetyDaysAgo = new Date();
        ninetyDaysAgo.setDate(ninetyDaysAgo.getDate()-90);
        const {data:vData} = await supabase.from("vehicles").select("*")
          .gte("check_in", ninetyDaysAgo.toISOString())
          .order("check_in",{ascending:false});
        if(vData) setVehicles(vData.map(v=>({
          id:v.id, plate:v.plate, ownerName:v.owner_name, phone:v.phone,
          make:v.make, vehicleCategory:v.vehicle_category, vehicleType:v.vehicle_type,
          color:v.color, notes:v.notes, status:v.status,
          services:v.services||[], extras:v.extras||[],
          price:v.price, paymentMethod:v.payment_method, paid:v.paid,
          cashAmount:v.cash_amount, cardAmount:v.card_amount,
          svcOverrides:v.svc_overrides||{},
          checkIn:v.check_in, estimatedDelivery:v.estimated_delivery,
          serviceStartedAt:v.service_started_at, serviceEndedAt:v.service_ended_at,
        })));

        // Customers
        const {data:cData} = await supabase.from("customers").select("*").order("created_at",{ascending:false});
        if(cData) setCustomers(cData.map(c=>({
          id:c.id, name:c.name, phone:c.phone, plate:c.plate, make:c.make,
          visits:c.visits||0, totalSpent:c.total_spent||0,
          lastVisit:c.last_visit, notes:c.notes, tags:c.tags||[],
          history:c.history||[],
        })));

        // Manager PIN
        const {data:setData} = await supabase.from("settings").select("*").eq("key","manager_pin").single();
        if(setData?.value) setCurrentManagerPin(setData.value);

        // Services
        const {data:svcData} = await supabase.from("services").select("*");
        if(svcData&&svcData.length>0) setServices(svcData.map(s=>({
          id:s.id, name:s.name, duration:s.duration,
          pricingMode:s.pricing_mode, pricing:s.pricing,
          subOptions:s.sub_options||undefined, note:s.note||undefined,
        })));

        // Staff
        const {data:sData} = await supabase.from("staff").select("*");
        if(sData&&sData.length>0) setStaff(sData.map(s=>({
          id:s.id, name:s.name, hourlyRate:s.hourly_rate, active:s.active, pin:s.pin,
        })));

        // Timesheets
        const {data:tData} = await supabase.from("timesheets").select("*");
        if(tData){
          const ts={};
          tData.forEach(t=>{
            if(!ts[t.date]) ts[t.date]={};
            ts[t.date][t.staff_id]={start:t.start_time,end:t.end_time,hours:t.hours,hourlyRate:t.hourly_rate,name:t.staff_name,note:t.note,lockedStart:t.locked_start,lockedEnd:t.locked_end};
          });
          setTimesheets(ts);
        }

        // Expenses
        const {data:eData} = await supabase.from("expenses").select("*");
        if(eData){
          const ex={};
          eData.forEach(e=>{
            if(!ex[e.date]) ex[e.date]=[];
            ex[e.date].push({id:e.id,category:e.category,description:e.description,amount:e.amount});
          });
          setExpenses(ex);
        }

        // Closed days
        const {data:dData} = await supabase.from("closed_days").select("date");
        if(dData) setClosedDays(dData.map(d=>d.date));

      } catch(err){ console.error("Load error:",err); }
      setLoading(false);
    };
    load();
  },[]);

  // ── SAVE HELPERS ───────────────────────────────────────────────────────────
  const saveVehicle = async (v) => {
    await supabase.from("vehicles").upsert({
      id:v.id, plate:v.plate, owner_name:v.ownerName, phone:v.phone,
      make:v.make, vehicle_category:v.vehicleCategory, vehicle_type:v.vehicleType,
      color:v.color, notes:v.notes, status:v.status,
      services:v.services, extras:v.extras,
      price:v.price, payment_method:v.paymentMethod, paid:v.paid,
      cash_amount:v.cashAmount, card_amount:v.cardAmount,
      svc_overrides:v.svcOverrides||{},
      check_in:v.checkIn, estimated_delivery:v.estimatedDelivery,
      service_started_at:v.serviceStartedAt, service_ended_at:v.serviceEndedAt,
    });
  };

  const saveCustomer = async (c) => {
    await supabase.from("customers").upsert({
      id:c.id, name:c.name, phone:c.phone, plate:c.plate, make:c.make,
      visits:c.visits, total_spent:c.totalSpent, last_visit:c.lastVisit,
      notes:c.notes, tags:c.tags||[], history:c.history||[],
    });
  };

  const deleteCustomer = async (id) => {
    await supabase.from("customers").delete().eq("id",id);
  };

  const saveStaffList = async (list) => {
    // Delete staff that are no longer in the list
    const currentIds = list.map(s=>s.id);
    const removedIds = staff.filter(s=>!currentIds.includes(s.id)).map(s=>s.id);
    for(const id of removedIds){
      await supabase.from("staff").delete().eq("id",id);
    }
    // Upsert remaining
    for(const s of list){
      await supabase.from("staff").upsert({id:s.id,name:s.name,hourly_rate:s.hourlyRate,active:s.active,pin:s.pin});
    }
  };

  const saveTimesheetDB = async (date, rec) => {
    for(const [staffId, entry] of Object.entries(rec)){
      await supabase.from("timesheets").upsert({
        date, staff_id:staffId, staff_name:entry.name,
        hourly_rate:entry.hourlyRate, start_time:entry.start,
        end_time:entry.end, hours:entry.hours||0,
        note:entry.note||"", locked_start:entry.lockedStart||false, locked_end:entry.lockedEnd||false,
      },{onConflict:"date,staff_id"});
    }
  };

  const saveExpensesDB = async (date, list) => {
    await supabase.from("expenses").delete().eq("date",date);
    if(list.length>0){
      await supabase.from("expenses").insert(list.map(e=>({
        id:e.id?.toString()||Date.now().toString(),
        date, category:e.category, description:e.description, amount:parseFloat(e.amount)||0,
      })));
    }
  };

  const today = todayKey();
  const todayVehicles = vehicles.filter(v => dateKey(v.checkIn) === today);

  const filtered=todayVehicles
    .filter(v=>(filter==="all"||v.status===filter)&&(!searchQ||v.plate.toLowerCase().includes(searchQ.toLowerCase())||v.ownerName.toLowerCase().includes(searchQ.toLowerCase())))
    .filter(v=> filter==="delivered" ? true : v.status!=="delivered")
    .sort((a,b)=>{
      if(a.status==="delivered"&&b.status!=="delivered") return 1;
      if(b.status==="delivered"&&a.status!=="delivered") return -1;
      const ta = a.estimatedDelivery ? new Date(a.estimatedDelivery).getTime() : Infinity;
      const tb = b.estimatedDelivery ? new Date(b.estimatedDelivery).getTime() : Infinity;
      return ta - tb;
    });
  const counts={
    all:todayVehicles.length,
    waiting:todayVehicles.filter(v=>v.status==="waiting").length,
    in_progress:todayVehicles.filter(v=>v.status==="in_progress").length,
    ready:todayVehicles.filter(v=>v.status==="ready").length,
    delivered:todayVehicles.filter(v=>v.status==="delivered").length
  };

  // Auto-sync customer from check-in
  const handleSaveStaff = (list) => { setStaff(list); saveStaffList(list); };
  const handleSaveCustomers = (list) => {
    setCustomers(list);
    // deletions handled separately
  };
  const handleDeleteCustomer = async (id) => {
    setCustomers(cs=>cs.filter(c=>c.id!==id));
    await deleteCustomer(id);
  };
  const handleSaveCustomer = async (c) => { await saveCustomer(c); };
  const handleConfirmClose = async (date) => {
    setClosedDays(d=>[...d,date]);
    await supabase.from("closed_days").upsert({date});
    setModal(null);
  };

  // Loading screen
  if(loading) return(
    <div style={{minHeight:"100vh",background:"#0d1117",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Barlow',sans-serif"}}>
      <div style={{textAlign:"center"}}>
        <div style={{fontSize:28,fontWeight:900,color:"#e6edf3",marginBottom:12}}>{nameShort.replace(nameHighlight,"")}<span style={{color:PRIMARY}}>{nameHighlight}</span></div>
        <div style={{color:"#7d8590",fontSize:13}}>Loading...</div>
        <div style={{width:40,height:4,background:"#84cc16",borderRadius:2,margin:"12px auto 0",animation:"none"}}></div>
      </div>
    </div>
  );

  const onCheckIn=async d=>{
    setVehicles(v=>[d,...v]);
    await saveVehicle(d);
    const existing=customers.find(c=>c.phone===d.phone||c.plate===d.plate);
    if(existing){
      const updated={...existing,plate:d.plate,make:d.make||existing.make,visits:(existing.visits||0)+1,lastVisit:d.checkIn};
      setCustomers(cs=>cs.map(c=>c.id===existing.id?updated:c));
      await saveCustomer(updated);
    } else {
      const newC={id:"c"+Date.now(),name:d.ownerName,phone:d.phone,plate:d.plate,make:d.make||"",visits:1,lastVisit:d.checkIn,totalSpent:0,notes:"",tags:[]};
      setCustomers(cs=>[...cs,newC]);
      await saveCustomer(newC);
    }
    setModal(null);
  };

  const onUpdate=(id,u)=>{
    setVehicles(vs=>{
      const updated=vs.map(v=>v.id===id?{...v,...u}:v);
      const v=updated.find(x=>x.id===id);
      if(v) saveVehicle(v);

      // When vehicle is delivered, update customer history
      if(u.status==="delivered"){
        const total = calcVTotal(v,services);
        const visitEntry = {
          date: new Date().toISOString(),
          vehicleId: id,
          plate: v.plate,
          make: v.make||v.vehicleType,
          services: v.services.map(s=>getSvcLabel(s,services)).join(", "),
          extras: (v.extras||[]).filter(e=>e.name).map(e=>e.name).join(", "),
          total,
          paymentMethod: u.paymentMethod||v.paymentMethod,
        };
        setCustomers(cs=>cs.map(c=>{
          if(c.phone===v.phone||c.plate===v.plate){
            const history = [...(c.history||[]), visitEntry];
            const totalSpent = history.reduce((s,h)=>s+(h.total||0),0);
            const updated = {...c, history, totalSpent, visits:history.length, lastVisit:visitEntry.date};
            saveCustomer(updated);
            return updated;
          }
          return c;
        }));

        // Report this completed, paid visit to Globowax Club so the
        // customer's loyalty points update automatically — fire-and-forget
        // through our own Netlify function (keeps the shared secret off
        // the browser). Never blocks or breaks delivery if it fails.
        if(v.phone){
          const pm=(u.paymentMethod||v.paymentMethod)==="split"?"other":(u.paymentMethod||v.paymentMethod)||"card";
          const [firstName,...rest]=(v.ownerName||"").trim().split(" ");
          fetch("/.netlify/functions/report-transaction",{
            method:"POST",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({
              mobile:v.phone,
              name:firstName||undefined,
              surname:rest.join(" ")||undefined,
              amount:total,
              serviceName:v.services?.[0]?getSvcLabel(v.services[0],services):undefined,
              paymentMethod:pm,
            }),
          }).catch(err=>console.warn("Globowax Club report failed (non-blocking):",err));
        }
      }
      return updated;
    });
    setSelV(null);
  };

  const onDelete=async(id)=>{
    setSelV(null);
    setVehicles(vs=>vs.filter(v=>v.id!==id));
    await supabase.from("vehicles").delete().eq("id",id);
  };

  const handleSaveManagerPin = async (newPin) => {
    setCurrentManagerPin(newPin);
    await supabase.from("settings").upsert({key:"manager_pin", value:newPin});
  };

  const saveServicesDB = async (list) => {
    // Delete services no longer in the list
    const currentIds = list.map(s=>s.id);
    const removedIds = services.filter(s=>!currentIds.includes(s.id)).map(s=>s.id);
    for(const id of removedIds){
      await supabase.from("services").delete().eq("id",id);
    }
    // Upsert remaining
    for(const svc of list){
      await supabase.from("services").upsert({
        id: svc.id, name: svc.name, duration: svc.duration,
        pricing_mode: svc.pricingMode, pricing: svc.pricing,
        sub_options: svc.subOptions||null, note: svc.note||null,
      });
    }
  };

  const handleSaveServices = (list) => {
    setServices(list);
    saveServicesDB(list);
  };

  const saveTimesheet=(date,rec)=>{
    setTimesheets(t=>({...t,[date]:{...(t[date]||{}),...rec}}));
    saveTimesheetDB(date,rec);
  };

  const saveExpenses=(date,list)=>{
    setExpenses(e=>({...e,[date]:list}));
    saveExpensesDB(date,list);
  };

  if(view==="customer")return(<><style>{`@import url('https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800;900&display=swap');*{box-sizing:border-box;margin:0;padding:0}`}</style><CustomerView vehicles={vehicles} services={services} onStaffLogin={()=>setView("pin")}/></>);

  // Staff clock view — accessible from PIN screen or from staff dashboard
  if(view==="staffclock"&&loggedInStaff)return(
    <><style>{`@import url('https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800;900&display=swap');*{box-sizing:border-box;margin:0;padding:0}`}</style>
    <StaffClockView staffMember={loggedInStaff} timesheets={timesheets}
      onSave={(date,rec)=>{
        setTimesheets(t=>({...t,[date]:{...(t[date]||{}),...rec}}));
        saveTimesheetDB(date,rec);
      }}
      onBack={()=>setView("staff")}
      onDayClose={()=>{ setView("staff"); setTimeout(()=>setModal("dayclose"),50); }}
    /></>
  );

  if(view==="pin")return(
    <><style>{`@import url('https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800;900&display=swap');*{box-sizing:border-box;margin:0;padding:0}`}</style>
    <div style={{minHeight:"100vh",background:"#0d1117",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Barlow',sans-serif",padding:20}}>
      <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:16,padding:32,width:"100%",maxWidth:340,textAlign:"center"}}>
        <div style={{fontSize:26,fontWeight:900,color:"#e6edf3",marginBottom:4}}>{nameShort.replace(nameHighlight,"")}<span style={{color:PRIMARY}}>{nameHighlight}</span></div>
        <div style={{fontSize:11,color:"#7d8590",letterSpacing:"0.15em",marginBottom:24}}>STAFF ACCESS</div>

        <div style={{textAlign:"left",marginBottom:14}}>
          <label style={{fontSize:11,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",display:"block",marginBottom:7}}>Password</label>
          <input
            type="password"
            autoFocus
            style={{width:"100%",background:"#0d1117",border:`2px solid ${pinErr?"#ef4444":"#21262d"}`,borderRadius:10,padding:"14px 16px",color:"#e6edf3",fontSize:17,fontWeight:700,letterSpacing:"0.15em",outline:"none",fontFamily:"inherit",boxSizing:"border-box",textAlign:"center"}}
            value={pin}
            onChange={e=>{setPin(e.target.value);setPinErr(false);}}
            onKeyDown={e=>{
              if(e.key==="Enter"){
                const p=pin.trim();
                if(p===currentManagerPin){
                  setLoggedInStaff(null);setView("staff");setPin("");setPinErr(false);
                } else {
                  const found=staff.find(s=>s.active&&s.pin===p);
                  if(found){setLoggedInStaff(found);setView("staff");setPin("");setPinErr(false);}
                  else {setPinErr(true);}
                }
              }
            }}
            placeholder="Enter password"
          />
          {pinErr&&<div style={{color:"#ef4444",fontSize:12,marginTop:7,textAlign:"center"}}>Incorrect password</div>}
        </div>

        <button onClick={()=>{
          const p=pin.trim();
          if(p===currentManagerPin){
            setLoggedInStaff(null);setView("staff");setPin("");setPinErr(false);
          } else {
            const found=staff.find(s=>s.active&&s.pin===p);
            if(found){setLoggedInStaff(found);setView("staff");setPin("");setPinErr(false);}
            else {setPinErr(true);}
          }
        }} style={{width:"100%",padding:"14px 0",background:"#84cc16",border:"none",borderRadius:10,color:"#000",fontSize:15,fontWeight:900,cursor:"pointer",letterSpacing:"0.02em"}}>
          🔓 Login
        </button>

        <button onClick={()=>setView("customer")} style={{marginTop:18,background:"none",border:"none",color:"#7d8590",fontSize:12,cursor:"pointer"}}>← Customer View</button>
      </div>
    </div></>
  );

  const isManager = !loggedInStaff; // manager logged in with MANAGER_PIN

  return(
    <><style>{`@import url('https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800;900&display=swap');*{box-sizing:border-box;margin:0;padding:0}::-webkit-scrollbar{width:4px}::-webkit-scrollbar-track{background:#0d1117}::-webkit-scrollbar-thumb{background:#21262d;border-radius:2px}.vc:hover{border-color:#30363d!important;transform:translateY(-1px)}.vc{transition:all 0.2s}`}</style>
    <div style={{minHeight:"100vh",background:"#0d1117",fontFamily:"'Barlow',sans-serif",color:"#e6edf3"}}>
      {/* Top bar */}
      <div style={{background:"#161b22",borderBottom:"1px solid #21262d",padding:"8px 16px",display:"flex",alignItems:"center",justifyContent:"space-between",minHeight:56,flexWrap:"wrap",gap:6}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{fontSize:20,fontWeight:900}}>{nameShort.replace(nameHighlight,"")}<span style={{color:PRIMARY}}>{nameHighlight}</span></div>
          {isManager
            ? <span style={{fontSize:11,color:"#f59e0b",fontWeight:700,background:"rgba(245,158,11,0.15)",border:"1px solid rgba(245,158,11,0.3)",borderRadius:6,padding:"2px 8px"}}>MANAGER</span>
            : <span style={{fontSize:11,color:"#84cc16",fontWeight:700,background:"rgba(132,204,22,0.12)",border:"1px solid rgba(132,204,22,0.3)",borderRadius:6,padding:"2px 8px"}}>👷 {loggedInStaff.name}</span>
          }
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:6,alignItems:"flex-end"}}>
          {/* Row 1: main actions */}
          <div style={{display:"flex",gap:5,flexWrap:"wrap",justifyContent:"flex-end"}}>
            <button onClick={()=>setModal("checkin")} style={{background:"#84cc16",border:"none",borderRadius:7,padding:"6px 14px",color:"#000",fontSize:12,fontWeight:900,cursor:"pointer"}}>🚗 Check In</button>
            <button onClick={()=>{setLoggedInStaff(null);setView("pin");setPin("");setPinErr(false);}} style={{background:"#ef4444",border:"none",borderRadius:7,padding:"6px 12px",color:"#fff",fontSize:12,cursor:"pointer",fontWeight:800}}>🔒 Logout</button>
          </div>
          {/* Row 2: manager tools */}
          {isManager&&(
            <div style={{display:"flex",gap:5,flexWrap:"wrap",justifyContent:"flex-end"}}>
              <button onClick={()=>setModal("customers")} style={{background:"transparent",border:"1px solid #21262d",borderRadius:7,padding:"4px 9px",color:"#38bdf8",fontSize:11,cursor:"pointer",fontWeight:700}}>👥 Customers</button>
              <button onClick={()=>setModal("prices")} style={{background:"transparent",border:"1px solid #21262d",borderRadius:7,padding:"4px 9px",color:"#84cc16",fontSize:11,cursor:"pointer",fontWeight:700}}>💰 Prices</button>
              <button onClick={()=>setModal("staff")} style={{background:"transparent",border:"1px solid #21262d",borderRadius:7,padding:"4px 9px",color:"#a78bfa",fontSize:11,cursor:"pointer",fontWeight:700}}>👷 Staff</button>
              <button onClick={()=>setModal("timesheet")} style={{background:"transparent",border:"1px solid #21262d",borderRadius:7,padding:"4px 9px",color:"#38bdf8",fontSize:11,cursor:"pointer",fontWeight:700}}>🕐 Hours</button>
              <button onClick={()=>setModal("expenses")} style={{background:"transparent",border:"1px solid #21262d",borderRadius:7,padding:"4px 9px",color:"#f87171",fontSize:11,cursor:"pointer",fontWeight:700}}>📋 Expenses</button>
              <button onClick={()=>setModal("report")} style={{background:"transparent",border:"1px solid #21262d",borderRadius:7,padding:"4px 9px",color:"#fb923c",fontSize:11,cursor:"pointer",fontWeight:700}}>📊 Report</button>
              <button onClick={()=>setModal("history")} style={{background:"transparent",border:"1px solid #21262d",borderRadius:7,padding:"4px 9px",color:"#38bdf8",fontSize:11,cursor:"pointer",fontWeight:700}}>🗓 History</button>
              <button onClick={()=>setModal("dayclose")} style={{background:"rgba(239,68,68,0.15)",border:"1px solid rgba(239,68,68,0.4)",borderRadius:7,padding:"4px 9px",color:"#f87171",fontSize:11,cursor:"pointer",fontWeight:700}}>🔒 Close Day</button>
              <button onClick={()=>setView("customer")} style={{background:"transparent",border:"1px solid #21262d",borderRadius:7,padding:"4px 9px",color:"#7d8590",fontSize:11,cursor:"pointer",fontWeight:600}}>👁 View</button>
            </div>
          )}
          {!isManager&&(
            <div style={{display:"flex",gap:5}}>
              <button onClick={()=>setModal("dayclose")} style={{background:"rgba(239,68,68,0.15)",border:"1px solid rgba(239,68,68,0.4)",borderRadius:7,padding:"4px 9px",color:"#f87171",fontSize:11,cursor:"pointer",fontWeight:700}}>🔒 Close Day</button>
              <button onClick={()=>setView("customer")} style={{background:"transparent",border:"1px solid #21262d",borderRadius:7,padding:"4px 9px",color:"#7d8590",fontSize:11,cursor:"pointer",fontWeight:600}}>👁 View</button>
            </div>
          )}
        </div>
      </div>

      <div style={{maxWidth:960,margin:"0 auto",padding:"16px"}}>

        {/* ── SHIFT BANNER (staff only) ── */}
        {!isManager&&(()=>{
          const today=todayKey();
          const rec=(timesheets[today]||{})[loggedInStaff.id]||{};
          const isIn=!!rec.start&&!rec.end;
          const isDone=!!rec.start&&!!rec.end;
          const now=new Date();
          const stamp=()=>String(now.getHours()).padStart(2,"0")+":"+String(now.getMinutes()).padStart(2,"0");
          const calcH=(s,e)=>{if(!s||!e)return 0;const[sh,sm]=s.split(":").map(Number);const[eh,em]=e.split(":").map(Number);const d=(eh*60+em)-(sh*60+sm);return d>0?Math.round(d/60*100)/100:0;};

          const doStart=()=>{
            const t=stamp();
            const entry={start:t,name:loggedInStaff.name,hourlyRate:loggedInStaff.hourlyRate,lockedStart:true};
            setTimesheets(ts=>({...ts,[today]:{...(ts[today]||{}),[loggedInStaff.id]:entry}}));
            saveTimesheetDB(today,{[loggedInStaff.id]:entry});
          };
          const doEnd=()=>{
            const t=stamp();
            const hrs=calcH(rec.start,t);
            const entry={...rec,end:t,hours:hrs,lockedEnd:true};
            setTimesheets(ts=>({...ts,[today]:{...(ts[today]||{}),[loggedInStaff.id]:entry}}));
            saveTimesheetDB(today,{[loggedInStaff.id]:entry});
          };

          return(
            <div style={{background:"#161b22",border:"1px solid #21262d",borderRadius:12,padding:"12px 16px",marginBottom:12,display:"flex",alignItems:"center",gap:14}}>
              {/* Avatar */}
              <div style={{width:40,height:40,borderRadius:"50%",background:"rgba(132,204,22,0.15)",border:"2px solid #84cc16",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,fontWeight:900,color:"#84cc16",flexShrink:0}}>
                {loggedInStaff.name.charAt(0).toUpperCase()}
              </div>
              {/* Info */}
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:13,fontWeight:800,color:"#e6edf3"}}>{loggedInStaff.name}</div>
                <div style={{fontSize:11,color:"#7d8590",marginTop:1}}>
                  {!rec.start&&"Not started yet"}
                  {isIn&&<span style={{color:"#3b82f6"}}>🔵 Working · Started {rec.start}</span>}
                  {isDone&&<span style={{color:"#22c55e"}}>✅ Shift done · {rec.start} → {rec.end} · {rec.hours}h</span>}
                </div>
              </div>
              {/* Button */}
              {!rec.start&&(
                <button onClick={doStart} style={{background:"#22c55e",border:"none",borderRadius:8,padding:"8px 16px",color:"#000",fontWeight:800,fontSize:13,cursor:"pointer",whiteSpace:"nowrap",flexShrink:0}}>
                  🟢 Start Shift
                </button>
              )}
              {isIn&&(
                <button onClick={doEnd} style={{background:"#f59e0b",border:"none",borderRadius:8,padding:"8px 16px",color:"#000",fontWeight:800,fontSize:13,cursor:"pointer",whiteSpace:"nowrap",flexShrink:0}}>
                  🟡 End Shift
                </button>
              )}
              {isDone&&(
                <span style={{fontSize:12,color:"#22c55e",fontWeight:700,flexShrink:0}}>🔒 Locked</span>
              )}
            </div>
          );
        })()}
        {/* Stats */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:12}}>
          {["waiting","in_progress","ready","delivered"].map(s=>{const cfg=STATUS_CONFIG[s];return(
            <div key={s} onClick={()=>setFilter(filter===s?"all":s)} style={{background:"#161b22",border:"1px solid "+(filter===s?cfg.color:"#21262d"),borderRadius:10,padding:"11px 14px",cursor:"pointer",boxShadow:filter===s?"0 0 14px "+cfg.color+"20":"none",transition:"all 0.2s"}}>
              <div style={{fontSize:24,fontWeight:900,color:cfg.color}}>{counts[s]}</div>
              <div style={{fontSize:10,color:"#7d8590",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginTop:1}}>{cfg.label}</div>
            </div>
          );})}
        </div>
        <input style={{width:"100%",background:"#161b22",border:"1px solid #21262d",borderRadius:8,padding:"10px 14px",color:"#e6edf3",fontSize:14,outline:"none",fontFamily:"inherit",marginBottom:10}} value={searchQ} onChange={e=>setSearchQ(e.target.value)} placeholder="🔍  Search by plate or customer name..."/>

        {/* Big Check In button */}
        <button onClick={()=>setModal("checkin")} style={{width:"100%",padding:"14px 0",background:"#84cc16",border:"none",borderRadius:12,color:"#000",fontSize:16,fontWeight:900,cursor:"pointer",marginBottom:12,letterSpacing:"0.02em"}}>
          🚗 + New Vehicle Check-In
        </button>
        <div style={{display:"flex",flexDirection:"column",gap:6}}>
          {filtered.length===0&&<div style={{textAlign:"center",padding:40,background:"#161b22",border:"1px solid #21262d",borderRadius:12,color:"#7d8590"}}>No vehicles found</div>}
          {filtered.map((v,idx)=>{
            const total=calcVTotal(v,services); const pm=PAYMENT_METHODS.find(p=>p.id===v.paymentMethod);
            const isDelivered = v.status==="delivered";
            const minsLeft = v.estimatedDelivery ? Math.floor((new Date(v.estimatedDelivery)-Date.now())/60000) : null;
            const urgent = !isDelivered && minsLeft!==null && minsLeft<=30;
            const overdue = !isDelivered && minsLeft!==null && minsLeft<0;

            // Service elapsed time
            const serviceElapsed = (() => {
              if(v.status==="in_progress"&&v.serviceStartedAt){
                const mins=Math.floor((Date.now()-new Date(v.serviceStartedAt))/60000);
                if(mins<60) return mins+"m";
                return Math.floor(mins/60)+"h "+(mins%60)+"m";
              }
              if((v.status==="ready"||v.status==="delivered")&&v.serviceStartedAt&&v.serviceEndedAt){
                const mins=Math.floor((new Date(v.serviceEndedAt)-new Date(v.serviceStartedAt))/60000);
                if(mins<60) return mins+"m";
                return Math.floor(mins/60)+"h "+(mins%60)+"m";
              }
              return null;
            })();

            return(
              <div key={v.id} className="vc" onClick={()=>setSelV(v)} style={{background:"#161b22",border:"1px solid "+(overdue?"#ef4444":urgent?"#f59e0b":"#21262d"),borderRadius:12,padding:"13px 16px",cursor:"pointer",display:"flex",alignItems:"center",gap:12,opacity:isDelivered?0.6:1}}>
                {/* Position number — always rendered for consistent layout */}
                <div style={{width:24,height:24,borderRadius:"50%",background:isDelivered?"transparent":"rgba(132,204,22,0.15)",border:isDelivered?"1px solid #21262d":"1px solid rgba(132,204,22,0.3)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:900,color:isDelivered?"#374151":"#84cc16",flexShrink:0}}>
                  {isDelivered?"✓":idx+1}
                </div>
                <div style={{background:"#0d1117",border:"1px solid #30363d",borderRadius:10,padding:"9px 14px",textAlign:"center",flexShrink:0,minWidth:108}}>
                  <div style={{fontSize:15,fontWeight:800,color:"#e6edf3",marginBottom:3,whiteSpace:"nowrap"}}>{v.make||v.vehicleType}</div>
                  <div style={{fontSize:17,fontWeight:900,letterSpacing:"0.1em",color:"#84cc16"}}>{v.plate}</div>
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{display:"flex",alignItems:"center",gap:7,flexWrap:"wrap"}}>
                    <span style={{fontWeight:700,fontSize:14,color:"#e6edf3"}}>{v.ownerName}</span>
                    <StatusBadge status={v.status} size="sm"/>
                    {v.paid&&<span style={{fontSize:10,background:"rgba(34,197,94,0.15)",color:"#22c55e",border:"1px solid rgba(34,197,94,0.3)",borderRadius:10,padding:"1px 7px",fontWeight:700}}>PAID {pm?.icon}</span>}
                  </div>
                  <div style={{fontSize:11,color:"#7d8590",marginTop:2}}>{v.services.map(s=>getSvcLabel(s,services)).join(" · ")}</div>
                  <div style={{display:"flex",alignItems:"center",gap:8,marginTop:1}}>
                    <span style={{fontSize:11,color:"#7d8590"}}>{timeAgo(v.checkIn)}</span>
                    {serviceElapsed&&(
                      <span style={{fontSize:11,fontWeight:700,color:v.status==="in_progress"?"#3b82f6":"#7d8590",background:v.status==="in_progress"?"rgba(59,130,246,0.1)":"transparent",borderRadius:4,padding:v.status==="in_progress"?"1px 6px":"0"}}>
                        {v.status==="in_progress"?"⚙️ ":"✔️ "}{serviceElapsed}
                      </span>
                    )}
                    {v.estimatedDelivery&&(
                      <span style={{fontSize:11,fontWeight:700,color:overdue?"#ef4444":urgent?"#f59e0b":"#7d8590"}}>
                        {overdue?"⚠️ Overdue "+Math.abs(minsLeft)+"m":urgent?"⚡ "+minsLeft+"m left":"🕐 "+formatTime(v.estimatedDelivery)}
                      </span>
                    )}
                  </div>
                </div>
                <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:3,flexShrink:0}}>
                  {total>0&&<div style={{fontSize:15,fontWeight:900,color:"#84cc16"}}>€{total}</div>}
                  <div style={{fontSize:18,color:"#30363d"}}>›</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>

    {modal==="checkin"&&<CheckInForm onSubmit={onCheckIn} onCancel={()=>setModal(null)} services={services} customers={customers}/>}
    {modal==="customers"&&<CustomersModule customers={customers} onSave={handleSaveCustomers} onDelete={handleDeleteCustomer} onSaveOne={handleSaveCustomer} onClose={()=>setModal(null)}/>}
    {modal==="prices"&&<PriceManager services={services} onSave={handleSaveServices} onClose={()=>setModal(null)}/>}
    {modal==="staff"&&<StaffManager staff={staff} onSave={handleSaveStaff} managerPin={currentManagerPin} onSaveManagerPin={handleSaveManagerPin} onClose={()=>setModal(null)}/>}
    {modal==="timesheet"&&<Timesheet staff={staff} timesheets={timesheets} onSave={saveTimesheet} onClose={()=>setModal(null)}/>}
    {modal==="expenses"&&<ExpenseEntry expenses={expenses} onSave={saveExpenses} onClose={()=>setModal(null)}/>}
    {modal==="report"&&<Report vehicles={vehicles} timesheets={timesheets} expenses={expenses} services={services} onClose={()=>setModal(null)}/>}
    {modal==="dayclose"&&<DayClose vehicles={vehicles} timesheets={timesheets} expenses={expenses} services={services} staff={staff} closedDays={closedDays} onClose={()=>setModal(null)} onConfirmClose={handleConfirmClose}/>}
    {modal==="history"&&<VehicleHistory vehicles={vehicles} services={services} onSelect={v=>{setModal(null);setSelV(v);}} onClose={()=>setModal(null)}/>}
    {selV&&vehicles.find(v=>v.id===selV.id)&&<VehicleDetail vehicle={vehicles.find(v=>v.id===selV.id)} onClose={()=>setSelV(null)} onUpdate={onUpdate} onDelete={onDelete} services={services}/>}
    </>
  );
}
