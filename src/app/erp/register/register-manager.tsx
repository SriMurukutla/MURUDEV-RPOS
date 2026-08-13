"use client";
import {useCurrency} from "../currency-context";
import {CircleDollarSign,Clock3,LockKeyhole,Store} from "lucide-react";
import {useState} from "react";

type Register={id:string;name:string;status:string;shift_id:string|null;user_id:string|null;opening_cents:number|null;opened_at:string|null;sales_cents:number};
type Shift={id:string;opening_cents:number;opened_at:string;sales_cents:number;movement_cents:number};
type Movement={id:string;type:"pay_in"|"pay_out";amount_cents:number;reason:string;created_at:string};
type Data={registers:Register[];activeShift:Shift|null;movements:Movement[]};

export function RegisterManager({initial}:{initial:Data}){
  const {format:money,symbol:currencySymbol}=useCurrency();
  const [data,setData]=useState(initial),[dialog,setDialog]=useState<"open"|"close"|"pay_in"|"pay_out"|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const active=data.activeShift,expected=(active?.opening_cents??0)+(active?.sales_cents??0)+(active?.movement_cents??0);
  async function submit(form:FormData){
    setBusy(true);setError("");
    try{
      const dollars=Number(form.get("amount"));
      if(!Number.isFinite(dollars)||dollars<0)throw new Error("Enter a valid non-negative cash amount");
      const reason=String(form.get("reason")??"").trim();if((dialog==="pay_in"||dialog==="pay_out")&&reason.length<3)throw new Error("Enter a reason for the drawer movement");
      const response=await fetch("/api/shifts",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:dialog,amountCents:Math.round(dollars*100),...(dialog==="pay_in"||dialog==="pay_out"?{reason}:{})})});
      const result=await response.json();if(!response.ok)throw new Error(result.error.message);
      const refreshed=await fetch("/api/shifts"),body=await refreshed.json();if(!refreshed.ok)throw new Error(body.error.message);
      setData(body.data);setDialog(null);
    }catch(reason){setError(reason instanceof Error?reason.message:"Shift operation failed")}finally{setBusy(false)}
  }
  return <>
    <div className="page-heading"><div><span className="eyebrow">REGISTER CONTROL</span><h1>Registers & shifts</h1><p>Open the drawer, record paid-in and paid-out cash, and reconcile at close.</p></div><div className="heading-actions">{active&&<><button className="secondary" onClick={()=>setDialog("pay_in")}>Pay in</button><button className="secondary" onClick={()=>setDialog("pay_out")}>Pay out</button></>}<button className={active?"secondary":"primary"} onClick={()=>setDialog(active?"close":"open")}>{active?<><LockKeyhole/>Close & reconcile</>:<><CircleDollarSign/>Open shift</>}</button></div></div>
    <section className="metric-grid register-metrics"><article><div className="metric-icon green"><Store/></div><span>SHIFT STATUS</span><strong>{active?"Open":"Closed"}</strong><small>{active?`Since ${new Date(active.opened_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}`:"No drawer assigned to you"}</small></article><article><div className="metric-icon blue"><CircleDollarSign/></div><span>OPENING FLOAT</span><strong>{money(active?.opening_cents??0)}</strong><small>Cash counted at open</small></article><article><div className="metric-icon amber"><CircleDollarSign/></div><span>CASH SALES</span><strong>{money(active?.sales_cents??0)}</strong><small>Net cash retained</small></article><article><div className="metric-icon purple"><Clock3/></div><span>EXPECTED CASH</span><strong>{money(expected)}</strong><small>Opening float plus cash sales</small></article></section>
    {active&&<section className="panel resource-panel"><div className="table-toolbar"><b>Drawer movements</b><span>Net {money(active.movement_cents)}</span></div>{data.movements.length?<div className="data-list">{data.movements.map(movement=><div key={movement.id}><div><b>{movement.type==="pay_in"?"Paid in":"Paid out"}</b><span>{movement.reason} · {new Date(movement.created_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}</span></div><strong>{movement.type==="pay_in"?"+":"−"}{money(movement.amount_cents)}</strong></div>)}</div>:<div className="empty"><b>No manual movements</b><p>Paid-in and paid-out cash will appear here.</p></div>}</section>}
    <section className="panel resource-panel"><div className="table-toolbar"><b>Registers at this location</b><span>{data.registers.length} register{data.registers.length===1?"":"s"}</span></div><div className="data-list">{data.registers.map(register=><div key={register.id}><div className="resource-icon"><Store/></div><div><b>{register.name}</b><span>{register.shift_id?`Last opened ${new Date(register.opened_at!).toLocaleString()}`:"No shift history"}</span></div><span className={register.shift_id&&register.user_id?"badge open-badge":"badge"}>{register.shift_id&&register.user_id?"Shift recorded":register.status}</span></div>)}</div></section>
    {dialog&&<div className="modal-backdrop"><section className="modal shift-modal" role="dialog" aria-modal="true" aria-labelledby="shift-title"><header><div><span className="eyebrow">CASH CONTROL</span><h2 id="shift-title">{dialog==="open"?"Open register shift":dialog==="close"?"Close and reconcile":dialog==="pay_in"?"Record cash paid in":"Record cash paid out"}</h2><p>{dialog==="open"?"Count the opening float before accepting sales.":dialog==="close"?`Expected drawer cash is ${money(expected)}. Enter the physical count.`:"This changes the expected drawer balance and creates an audit record."}</p></div></header><form action={submit}><label>{dialog==="open"?"Opening cash":dialog==="close"?"Counted cash":"Amount"}<div className="money-input"><span>{currencySymbol}</span><input name="amount" type="number" min={dialog==="open"||dialog==="close"?"0":"0.01"} max="100000" step="0.01" required autoFocus defaultValue={dialog==="open"?100:dialog==="close"?expected/100:undefined}/></div></label>{(dialog==="pay_in"||dialog==="pay_out")&&<label>Reason<input name="reason" minLength={3} maxLength={120} placeholder={dialog==="pay_in"?"Additional float, change fund…":"Petty cash, safe drop…"} required/></label>}{error&&<div className="error" role="alert">{error}</div>}<footer><button type="button" className="secondary" disabled={busy} onClick={()=>{setDialog(null);setError("")}}>Cancel</button><button className="primary" disabled={busy}>{busy?"Saving…":dialog==="open"?"Open shift":dialog==="close"?"Close shift":dialog==="pay_in"?"Record pay in":"Record pay out"}</button></footer></form></section></div>}
  </>;
}
