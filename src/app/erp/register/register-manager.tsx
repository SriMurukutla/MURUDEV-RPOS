"use client";
import {money} from "@/lib/domain";
import {CircleDollarSign,Clock3,LockKeyhole,Store} from "lucide-react";
import {useState} from "react";

type Register={id:string;name:string;status:string;shift_id:string|null;user_id:string|null;opening_cents:number|null;opened_at:string|null;sales_cents:number};
type Shift={id:string;opening_cents:number;opened_at:string;sales_cents:number};
type Data={registers:Register[];activeShift:Shift|null};

export function RegisterManager({initial}:{initial:Data}){
  const [data,setData]=useState(initial),[dialog,setDialog]=useState<"open"|"close"|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const active=data.activeShift,expected=(active?.opening_cents??0)+(active?.sales_cents??0);
  async function submit(form:FormData){
    setBusy(true);setError("");
    try{
      const dollars=Number(form.get("amount"));
      if(!Number.isFinite(dollars)||dollars<0)throw new Error("Enter a valid non-negative cash amount");
      const response=await fetch("/api/shifts",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:dialog,amountCents:Math.round(dollars*100)})});
      const result=await response.json();if(!response.ok)throw new Error(result.error.message);
      const refreshed=await fetch("/api/shifts"),body=await refreshed.json();if(!refreshed.ok)throw new Error(body.error.message);
      setData(body.data);setDialog(null);
    }catch(reason){setError(reason instanceof Error?reason.message:"Shift operation failed")}finally{setBusy(false)}
  }
  return <>
    <div className="page-heading"><div><span className="eyebrow">REGISTER CONTROL</span><h1>Registers & shifts</h1><p>Open the drawer, monitor cash sales, and reconcile at close.</p></div><button className={active?"secondary":"primary"} onClick={()=>setDialog(active?"close":"open")}>{active?<><LockKeyhole/>Close & reconcile</>:<><CircleDollarSign/>Open shift</>}</button></div>
    <section className="metric-grid register-metrics"><article><div className="metric-icon green"><Store/></div><span>SHIFT STATUS</span><strong>{active?"Open":"Closed"}</strong><small>{active?`Since ${new Date(active.opened_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}`:"No drawer assigned to you"}</small></article><article><div className="metric-icon blue"><CircleDollarSign/></div><span>OPENING FLOAT</span><strong>{money(active?.opening_cents??0)}</strong><small>Cash counted at open</small></article><article><div className="metric-icon amber"><CircleDollarSign/></div><span>CASH SALES</span><strong>{money(active?.sales_cents??0)}</strong><small>Net cash retained</small></article><article><div className="metric-icon purple"><Clock3/></div><span>EXPECTED CASH</span><strong>{money(expected)}</strong><small>Opening float plus cash sales</small></article></section>
    <section className="panel resource-panel"><div className="table-toolbar"><b>Registers at this location</b><span>{data.registers.length} register{data.registers.length===1?"":"s"}</span></div><div className="data-list">{data.registers.map(register=><div key={register.id}><div className="resource-icon"><Store/></div><div><b>{register.name}</b><span>{register.shift_id?`Last opened ${new Date(register.opened_at!).toLocaleString()}`:"No shift history"}</span></div><span className={register.shift_id&&register.user_id?"badge open-badge":"badge"}>{register.shift_id&&register.user_id?"Shift recorded":register.status}</span></div>)}</div></section>
    {dialog&&<div className="modal-backdrop"><section className="modal shift-modal" role="dialog" aria-modal="true" aria-labelledby="shift-title"><header><div><span className="eyebrow">CASH CONTROL</span><h2 id="shift-title">{dialog==="open"?"Open register shift":"Close and reconcile"}</h2><p>{dialog==="open"?"Count the opening float before accepting sales.":`Expected drawer cash is ${money(expected)}. Enter the physical count.`}</p></div></header><form action={submit}><label>{dialog==="open"?"Opening cash":"Counted cash"}<div className="money-input"><span>$</span><input name="amount" type="number" min="0" max="100000" step="0.01" required autoFocus defaultValue={(dialog==="open"?10000:expected)/100}/></div></label>{error&&<div className="error" role="alert">{error}</div>}<footer><button type="button" className="secondary" disabled={busy} onClick={()=>{setDialog(null);setError("")}}>Cancel</button><button className="primary" disabled={busy}>{busy?"Saving…":dialog==="open"?"Open shift":"Close shift"}</button></footer></form></section></div>}
  </>;
}
