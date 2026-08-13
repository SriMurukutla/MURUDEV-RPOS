"use client";

import { CheckCircle2, ClipboardCheck, GripVertical, PackagePlus, Plus, Send, Trash2, Truck } from "lucide-react";
import { useState } from "react";
import {useCurrency} from "../currency-context";

type Supplier = { id: string; name: string };
type Order = { id: string; order_number: string; status: string; total_cents: number; supplier_name: string; supplier_email: string | null; supplier_phone: string | null; line_count: number; delivery_id: string | null; delivery_channel: "email" | "whatsapp" | "telegram" | null; delivery_status: "queued" | "sent" | "acknowledged" | "failed" | null; delivery_reference: string | null; delivery_failure: string | null };
type Item = { id: string; name: string; sku: string; on_hand: number; reorder_point: number; reorder_quantity: number };
type Data = { suppliers: Supplier[]; orders: Order[]; items: Item[] };
type DraftLine = { key: string; itemId: string; quantity: string; unitCost: string };
type Receiving = {order:{id:string;order_number:string;status:string;total_cents:number;supplier_name:string;note:string|null};lines:Array<{id:string;name:string;sku:string;quantity:number;received_quantity:number;unit_cost_cents:number}>;receipts:Array<{id:string;created_at:string;received_by:string;total_cents:number;unit_count:number}>};

const newLine = (): DraftLine => ({ key: crypto.randomUUID(), itemId: "", quantity: "1", unitCost: "" });

export function ProcurementManager({ initial, canManage }: { initial: Data; canManage: boolean }) {
  const {format:money}=useCurrency();
  const [data, setData] = useState(initial);
  const [view, setView] = useState<"supplier" | "order" | "delivery" | "receiving" | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [deliveryChannel, setDeliveryChannel] = useState<"email" | "whatsapp" | "telegram">("email");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [receiving,setReceiving]=useState<Receiving|null>(null);
  const [receiptQuantities,setReceiptQuantities]=useState<Record<string,string>>({});

  const estimatedTotal = lines.reduce((total, line) => {
    const quantity = Number(line.quantity);
    const cost = Math.round(Number(line.unitCost) * 100);
    return total + (Number.isSafeInteger(quantity) && Number.isSafeInteger(cost) ? quantity * cost : 0);
  }, 0);

  function openOrder() {
    setError("");
    setLines([newLine()]);
    setView("order");
  }

  function openReplenishment() {
    setError("");
    setLines(data.items.filter((item) => item.reorder_point > 0 && item.on_hand <= item.reorder_point && item.reorder_quantity > 0).map((item) => ({ ...newLine(), itemId: item.id, quantity: String(item.reorder_quantity) })));
    setView("order");
  }

  function updateLine(key: string, field: keyof Omit<DraftLine, "key">, value: string) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, [field]: value } : line));
  }

  function addProduct(itemId: string) {
    // Chromium waits for the native drag gesture to finish before resolving
    // dragTo(). Commit the React update after that gesture has unwound.
    setTimeout(() => {
      setLines((current) => current.some((line) => line.itemId === itemId)
        ? current
        : [...current.filter((line) => line.itemId), { ...newLine(), itemId }]);
      setDraggingItemId(null);
      setDropActive(false);
    }, 0);
  }

  async function send(payload: unknown) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/procurement", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Operation failed");
      const fresh = await fetch("/api/procurement");
      const body = await fresh.json();
      if (!fresh.ok) throw new Error(body.error?.message ?? "Could not refresh procurement data");
      setData(body.data);
      setView(null);
      setLines([]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Operation failed");
    } finally {
      setBusy(false);
    }
  }

  async function supplier(form: FormData) {
    await send({ action: "supplier", name: String(form.get("name")), email: String(form.get("email")), phone: String(form.get("phone")) });
  }

  async function order(form: FormData) {
    const parsedLines = lines.map((line) => ({
      itemId: String(form.get(`item-${line.key}`) ?? ""),
      quantity: Number(form.get(`quantity-${line.key}`)),
      unitCostCents: Math.round(Number(form.get(`unit-cost-${line.key}`)) * 100),
    }));
    const chosen = parsedLines.map((line) => line.itemId);
    if (new Set(chosen).size !== chosen.length) {
      setError("Each product can appear only once on a purchase order.");
      return;
    }
    if (!parsedLines.length || parsedLines.some((line) => !line.itemId || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || !Number.isSafeInteger(line.unitCostCents) || line.unitCostCents < 0)) {
      setError("Complete every line with a product, whole-number quantity, and valid unit cost.");
      return;
    }
    await send({ action: "order", supplierId: String(form.get("supplierId")), note: String(form.get("note")), lines: parsedLines });
  }

  function openDelivery(purchaseOrder: Order) {
    setSelectedOrder(purchaseOrder);
    setDeliveryChannel(purchaseOrder.supplier_email ? "email" : "whatsapp");
    setError("");
    setView("delivery");
  }

  async function delivery(form: FormData) {
    if (!selectedOrder) return;
    await send({ action: "delivery", orderId: selectedOrder.id, channel: deliveryChannel, destination: String(form.get("destination")), message: String(form.get("message")) });
    setSelectedOrder(null);
  }

  async function openReceiving(purchaseOrder:Order){
    setBusy(true);setError("");setSelectedOrder(purchaseOrder);
    try{const response=await fetch(`/api/procurement?orderId=${encodeURIComponent(purchaseOrder.id)}`),result=await response.json();if(!response.ok)throw new Error(result.error?.message??"Could not load receiving detail");setReceiving(result.data);setReceiptQuantities(Object.fromEntries(result.data.lines.map((line:Receiving["lines"][number])=>[line.id,String(line.quantity-line.received_quantity)])));setView("receiving");}catch(caught){setError(caught instanceof Error?caught.message:"Could not load receiving detail");}finally{setBusy(false)}
  }

  async function receive(form:FormData){
    if(!receiving)return;
    const receiptLines=receiving.lines.map(line=>({lineId:line.id,quantity:Number(receiptQuantities[line.id]??0)}));
    if(!receiptLines.some(line=>Number.isSafeInteger(line.quantity)&&line.quantity>0)){setError("Enter at least one received unit.");return}
    await send({action:"receive",orderId:receiving.order.id,lines:receiptLines,note:String(form.get("note"))});
    setReceiving(null);setSelectedOrder(null);setReceiptQuantities({});
  }

  return <>
    <div className="page-heading"><div><span className="eyebrow">SUPPLY CHAIN</span><h1>Procurement</h1><p>Suppliers, replenishment planning, purchase orders, and inventory receiving</p></div>{canManage && <div className="heading-actions"><button className="secondary" onClick={() => { setError(""); setView("supplier"); }}><Plus />Supplier</button><button className="secondary" onClick={openReplenishment} disabled={!data.suppliers.length || !data.items.some(item => item.reorder_point > 0 && item.on_hand <= item.reorder_point && item.reorder_quantity > 0)}><PackagePlus />Replenish low stock</button><button className="primary" onClick={openOrder} disabled={!data.suppliers.length || !data.items.length}><PackagePlus />Purchase order</button></div>}</div>
    <section className="panel resource-panel"><div className="table-toolbar"><b>Purchase orders</b><span>{data.orders.length} orders · {data.suppliers.length} suppliers</span></div>{data.orders.length ? <div className="data-list procurement-orders">{data.orders.map((purchaseOrder) => <div key={purchaseOrder.id}><div className="resource-icon"><Truck /></div><div><b>{purchaseOrder.order_number}</b><span>{purchaseOrder.supplier_name} · {purchaseOrder.line_count} line(s)</span>{purchaseOrder.delivery_status && <small className={`delivery-state ${purchaseOrder.delivery_status}`}>{purchaseOrder.delivery_channel} · {purchaseOrder.delivery_status}{purchaseOrder.delivery_reference ? ` · ${purchaseOrder.delivery_reference}` : ""}{purchaseOrder.delivery_failure ? ` · ${purchaseOrder.delivery_failure}` : ""}</small>}</div><strong>{money(purchaseOrder.total_cents)}</strong>{purchaseOrder.status === "ordered" && canManage ? <div className="po-actions">{!purchaseOrder.delivery_status || purchaseOrder.delivery_status === "failed" ? <button className="secondary" disabled={busy} onClick={() => openDelivery(purchaseOrder)}><Send />Send</button> : purchaseOrder.delivery_status === "queued" ? <button className="secondary" disabled={busy} onClick={() => send({ action: "delivery_status", deliveryId: purchaseOrder.delivery_id, status: "sent" })}>Mark sent</button> : purchaseOrder.delivery_status === "sent" ? <button className="secondary" disabled={busy} onClick={() => send({ action: "delivery_status", deliveryId: purchaseOrder.delivery_id, status: "acknowledged" })}>Acknowledge</button> : null}<button className="secondary" disabled={busy} onClick={() => openReceiving(purchaseOrder)}><ClipboardCheck/>Receive shipment</button></div> : <span className="success-text"><CheckCircle2 /> Received</span>}</div>)}</div> : <div className="empty"><Truck /><b>No purchase orders</b><p>Add a supplier and place an order to begin replenishment.</p></div>}</section>
    {view==="receiving"&&receiving&&selectedOrder?<div className="modal-backdrop"><section className="modal procurement-modal receiving-modal" role="dialog" aria-modal="true" aria-labelledby="receiving-dialog-title"><header><div><span className="eyebrow">GOODS RECEIPT</span><h2 id="receiving-dialog-title">Receive {receiving.order.order_number}</h2><p>{receiving.order.supplier_name} · Record only quantities physically accepted.</p></div></header><form action={receive}><div className="receiving-lines"><div className="receiving-line heading"><span>Product</span><span>Ordered</span><span>Received</span><span>Receive now</span><span>Value</span></div>{receiving.lines.map(line=>{const remaining=line.quantity-line.received_quantity,quantity=Number(receiptQuantities[line.id]??0)||0;return <div className="receiving-line" key={line.id}><span><b>{line.name}</b><small>{line.sku}</small></span><span>{line.quantity}</span><span>{line.received_quantity}</span><label><span className="sr-only">Receive quantity for {line.name}</span><input aria-label={`Receive quantity for ${line.name}`} type="number" min="0" max={remaining} step="1" disabled={!remaining} value={receiptQuantities[line.id]??"0"} onChange={event=>setReceiptQuantities(current=>({...current,[line.id]:event.target.value}))}/><small>{remaining} remaining</small></label><strong>{money(quantity*line.unit_cost_cents)}</strong></div>})}</div><label>Receiving / discrepancy note<textarea name="note" maxLength={500} placeholder="Damaged cartons, backorder details, delivery reference…"/></label>{receiving.receipts.length>0&&<div className="receipt-history"><b>Previous receipts</b>{receiving.receipts.map(receipt=><div key={receipt.id}><span>{new Date(receipt.created_at).toLocaleString()} · {receipt.received_by}</span><span>{receipt.unit_count} units · {money(receipt.total_cents)}</span></div>)}</div>}{error&&<div className="error" role="alert">{error}</div>}<footer><button type="button" className="secondary" disabled={busy} onClick={()=>{setView(null);setReceiving(null);setSelectedOrder(null);setError("")}}>Cancel</button><button className="primary" disabled={busy}>{busy?"Posting receipt…":"Post goods receipt"}</button></footer></form></section></div>:
    view === "delivery" && selectedOrder ? <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="delivery-dialog-title"><header><div><span className="eyebrow">VENDOR OUTBOX</span><h2 id="delivery-dialog-title">Send {selectedOrder.order_number}</h2><p>Queue a message and track its acknowledgement without storing provider secrets.</p></div></header><form action={delivery}><label>Channel<select value={deliveryChannel} onChange={(event) => setDeliveryChannel(event.target.value as typeof deliveryChannel)} autoFocus><option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="telegram">Telegram</option></select></label><label>Destination<input key={deliveryChannel} name="destination" required maxLength={254} defaultValue={deliveryChannel === "email" ? selectedOrder.supplier_email ?? "" : selectedOrder.supplier_phone ?? ""} placeholder={deliveryChannel === "email" ? "purchasing@supplier.com" : "Phone or chat ID"} /></label><label>Message<textarea name="message" maxLength={2000} defaultValue={`Please review purchase order ${selectedOrder.order_number} totaling ${money(selectedOrder.total_cents)} and confirm availability.`} /></label><p className="integration-note">An external email or chat adapter performs delivery. RPOS owns the outbox, audit trail, and status lifecycle.</p>{error && <div className="error" role="alert">{error}</div>}<footer><button type="button" className="secondary" disabled={busy} onClick={() => { setView(null); setSelectedOrder(null); setError(""); }}>Cancel</button><button className="primary" disabled={busy}>{busy ? "Queuing…" : "Queue vendor message"}</button></footer></form></section></div> : view && <div className="modal-backdrop"><section className={`modal${view === "order" ? " procurement-modal" : ""}`} role="dialog" aria-modal="true" aria-labelledby="procurement-dialog-title"><header><div><span className="eyebrow">SUPPLY CHAIN</span><h2 id="procurement-dialog-title">{view === "supplier" ? "Add supplier" : "Create purchase order"}</h2>{view === "order" && <p>Build one order with all products required from this supplier.</p>}</div></header><form action={view === "supplier" ? supplier : order}>{view === "supplier" ? <><label>Name<input name="name" required minLength={2} maxLength={120} autoFocus /></label><label>Email<input name="email" type="email" maxLength={254} /></label><label>Phone<input name="phone" maxLength={32} /></label></> : <><label>Supplier<select name="supplierId" required defaultValue="" autoFocus><option value="" disabled>Select supplier</option>{data.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label><div className="po-product-picker" aria-label="Available products"><div><b>Available products</b><span>Drag into the order or select to add</span></div><div>{data.items.map((item) => { const selected = lines.some((line) => line.itemId === item.id); return <button type="button" key={item.id} draggable={!selected} disabled={selected} className={draggingItemId === item.id ? "dragging" : ""} onDragStart={(event) => { event.dataTransfer.setData("text/plain", item.id); event.dataTransfer.effectAllowed = "copy"; setDraggingItemId(item.id); }} onDragEnd={() => { setDraggingItemId(null); setDropActive(false); }} onClick={() => addProduct(item.id)}><GripVertical /><span><b>{item.name}</b><small>{item.sku} · {item.on_hand} on hand</small></span></button>; })}</div></div><div className={`po-lines${dropActive ? " drop-active" : ""}`} aria-label="Purchase order drop area" onDragEnter={(event) => { event.preventDefault(); setDropActive(true); }} onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropActive(false); }} onDrop={(event) => { event.preventDefault(); addProduct(event.dataTransfer.getData("text/plain") || draggingItemId || ""); }}><div className="po-lines-heading"><b>Order lines</b><span>{dropActive ? "Drop product here" : `${lines.length} ${lines.length === 1 ? "product" : "products"}`}</span></div>{lines.map((line, index) => <div className="po-line" key={line.key}><span className="po-line-number">{index + 1}</span><label>Product<select name={`item-${line.key}`} aria-label={`Product ${index + 1}`} required value={line.itemId} onChange={(event) => updateLine(line.key, "itemId", event.target.value)}><option value="" disabled>Select product</option>{data.items.map((item) => <option key={item.id} value={item.id} disabled={lines.some((other) => other.key !== line.key && other.itemId === item.id)}>{item.name} · {item.sku}</option>)}</select></label><label>Quantity<input name={`quantity-${line.key}`} aria-label={`Quantity ${index + 1}`} type="number" min="1" max="100000" step="1" required value={line.quantity} onChange={(event) => updateLine(line.key, "quantity", event.target.value)} /></label><label>Unit cost<input name={`unit-cost-${line.key}`} aria-label={`Unit cost ${index + 1}`} type="number" min="0" max="1000000" step="0.01" required value={line.unitCost} onChange={(event) => updateLine(line.key, "unitCost", event.target.value)} /></label><button type="button" className="icon-button" aria-label={`Remove line ${index + 1}`} onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}><Trash2 /></button></div>)}<div className="po-lines-footer"><button type="button" className="secondary" onClick={() => setLines((current) => [...current, newLine()])} disabled={lines.length >= Math.min(200, data.items.length)}><Plus />Add blank line</button><div><span>Estimated order total</span><strong>{money(estimatedTotal)}</strong></div></div></div><label>Supplier note<textarea name="note" maxLength={500} placeholder="Delivery window, contact, or receiving instructions" /></label></>}{error && <div className="error" role="alert">{error}</div>}<footer><button type="button" className="secondary" disabled={busy} onClick={() => { setView(null); setLines([]); setError(""); }}>Cancel</button><button className="primary" disabled={busy}>{busy ? "Saving…" : view === "order" ? `Create order · ${money(estimatedTotal)}` : "Save supplier"}</button></footer></form></section></div>}
  </>;
}
