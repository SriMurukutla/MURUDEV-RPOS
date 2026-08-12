"use client";
import {
  calculateCart,
  money,
  type Receipt,
  type TenderMethod,
} from "@/lib/domain";
import {
  ArrowLeft,
  Banknote,
  Check,
  CreditCard,
  GripVertical,
  Minus,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  ShoppingBag,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
type Item = {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  priceCents: number;
  taxBps: number;
  category: string;
  onHand: number;
};
type Customer = {
  id: string;
  name: string;
  number: string;
  email: string | null;
};
type Connector = {id:string;name:string;provider:string;mode:string};
type OrderPreset={id:string;orderNumber:string;customerId:string|null;lines:Array<{itemId:string;quantity:number}>}|null;
export function POS({
  initialItems,
  initialCustomers,
  initialConnectors,
  hasShift: initialShift,
  initialOrder,
}: {
  initialItems: Item[];
  initialCustomers: Customer[];
  initialConnectors: Connector[];
  hasShift: boolean;
  initialOrder: OrderPreset;
}) {
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState("All"),
    [cart, setCart] = useState<Record<string, number>>(()=>Object.fromEntries(initialOrder?.lines.map(line=>[line.itemId,line.quantity])??[])),
    [hasShift, setHasShift] = useState(initialShift),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [receipt, setReceipt] = useState<Receipt | null>(null),
    [customerId, setCustomerId] = useState(initialOrder?.customerId??""),
    [paymentOpen, setPaymentOpen] = useState(false),
    [tenderMethod, setTenderMethod] = useState<TenderMethod>("cash"),
    [tendered, setTendered] = useState(""),
    [paymentReference, setPaymentReference] = useState(""),
    [connectorId,setConnectorId]=useState(""),
    [splitPayment, setSplitPayment] = useState(false),
    [cashPart, setCashPart] = useState(""),
    [draggingId, setDraggingId] = useState<string | null>(null),
    [dropActive, setDropActive] = useState(false);
  const pending = useRef<{
      fingerprint: string;
      idempotencyKey: string;
    } | null>(null),
    categories = ["All", ...new Set(initialItems.map((i) => i.category))],
    items = initialItems.filter(
      (i) =>
        (category === "All" || i.category === category) &&
        `${i.name} ${i.sku} ${i.barcode}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    ),
    lines = Object.entries(cart)
      .filter(([, q]) => q > 0)
      .map(([id, q]) => ({ item: initialItems.find((i) => i.id === id)!, q })),
    totals = calculateCart(
      lines.map(({ item, q }) => ({
        priceCents: item.priceCents,
        quantity: q,
        taxBps: item.taxBps,
      })),
    ),
    total = totals.totalCents;
  const add = (i: Item) =>
    setCart((c) => ({ ...c, [i.id]: Math.min(i.onHand, (c[i.id] || 0) + 1) }));
  const dropItem = (id: string) => {
    const item = initialItems.find((i) => i.id === id);
    if (item?.onHand) add(item);
    setDraggingId(null);
    setDropActive(false);
  };
  async function open() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/shifts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "open", amountCents: 10000 }),
        }),
        j = await r.json();
      r.ok
        ? setHasShift(true)
        : setError(j.error?.message ?? "Unable to open shift");
    } catch {
      setError("Unable to reach RPOS. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function pay() {
    setBusy(true);
    setError("");
    const cashCents = splitPayment ? Math.round(Number(cashPart) * 100) : Math.round(Number(tendered) * 100);
    const payments = splitPayment
      ? [{ method: "cash" as const, amountCents: cashCents }, { method: "card_manual" as const, amountCents: total - cashCents, reference: paymentReference.trim(), connectorId:connectorId||null }]
      : [{ method: tenderMethod, amountCents: tenderMethod === "cash" ? cashCents : total, reference: paymentReference.trim() || null, connectorId:tenderMethod==="card_manual"?connectorId||null:null }];
    if (payments.some((payment) => !Number.isSafeInteger(payment.amountCents) || payment.amountCents <= 0) || (tenderMethod === "cash" && !splitPayment && cashCents < total)) {
      setError(splitPayment ? "Enter a cash portion between zero and the sale total." : "Cash received must cover the sale total.");
      setBusy(false);
      return;
    }
    const fingerprint = JSON.stringify({
      lines: lines.map((l) => ({ itemId: l.item.id, quantity: l.q })),
      payments,
      customerId: customerId || null,
      salesOrderId: initialOrder?.id ?? null,
    });
    if (pending.current?.fingerprint !== fingerprint)
      pending.current = { fingerprint, idempotencyKey: crypto.randomUUID() };
    try {
      const r = await fetch("/api/checkout", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...JSON.parse(fingerprint),
            idempotencyKey: pending.current.idempotencyKey,
          }),
          credentials: "same-origin",
        }),
        j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(j.error?.message ?? "Checkout could not be completed.");
        return;
      }
      pending.current = null;
      setReceipt(j.data);
      setCart({});
      setCustomerId("");
      setPaymentOpen(false);
      setTendered("");
      setPaymentReference("");
    } catch {
      setError("Unable to reach RPOS. Retry this sale safely.");
    } finally {
      setBusy(false);
    }
  }
  if (receipt)
    return (
      <main className="pos-receipt">
        <article className="receipt">
          <div className="receipt-check">
            <Check />
          </div>
          <span className="eyebrow">SALE COMPLETE</span>
          <h1>{money(receipt.totalCents)}</h1>
          <p>{receipt.receiptNumber}</p>
          {receipt.customer && (
            <div className="receipt-customer">
              <UserRound />
              <span>
                <b>{receipt.customer.name}</b>
                <small>{receipt.customer.customerNumber}</small>
              </span>
            </div>
          )}
          <div className="receipt-lines">
            {receipt.lines.map((l) => (
              <div key={l.sku}>
                <span>
                  {l.quantity} × {l.name}
                </span>
                <b>{money(l.totalCents)}</b>
              </div>
            ))}
          </div>
          <div className="receipt-total">
            <span>Total</span>
            <b>{money(receipt.totalCents)}</b>
          </div>
          <div className="receipt-lines">
            <div>
              <span>Payment</span>
              <b>
                {receipt.payments.length > 1 ? "Split payment" : receipt.payments[0].method === "cash" ? "Cash" : receipt.payments[0].method === "card_manual" ? "Card terminal" : "Other"}
              </b>
            </div>
            <div>
              <span>Tendered</span>
              <b>{money(receipt.tenderedCents)}</b>
            </div>
            {receipt.changeCents > 0 && (
              <div>
                <span>Change</span>
                <b>{money(receipt.changeCents)}</b>
              </div>
            )}
            {receipt.payments.map((payment, index) => <div key={`${payment.method}-${index}`}><span>{payment.method === "cash" ? "Cash" : payment.connectorName ?? (payment.method === "card_manual" ? "Card terminal" : "Other")}{payment.reference ? ` · ${payment.reference}` : ""}</span><b>{money(payment.amountCents)}</b></div>)}
          </div>
          <small>
            External tenders record a reference only; RPOS does not collect card
            details.
          </small>
          <button className="primary wide" onClick={() => setReceipt(null)}>
            <ShoppingBag />
            New sale
          </button>
          <button className="secondary wide" onClick={() => window.print()}>
            <Printer />
            Print receipt
          </button>
        </article>
      </main>
    );
  return (
    <main className="pos-layout">
      <section className="pos-products">
        <header className="pos-header">
          <Link href="/erp" aria-label="Back">
            <ArrowLeft />
          </Link>
          <div>
            <span className="eyebrow">POINT OF SALE</span>
            <h1>New sale</h1>
          </div>
          <div className={hasShift ? "shift-pill open" : "shift-pill"}>
            ● {hasShift ? "Shift open" : "Shift closed"}
          </div>
        </header>
        {initialOrder&&<div className="notice success">Fulfilling confirmed order <b>{initialOrder.orderNumber}</b>. Checkout validates its exact products and customer before recording payment.</div>}
        <div className="search-large">
          <Search />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, SKU, or scan barcode…"
            autoFocus
          />
          <span>
            <ScanBarcode />
            F2
          </span>
        </div>
        <div className="category-tabs">
          {categories.map((c) => (
            <button
              className={category === c ? "active" : ""}
              onClick={() => setCategory(c)}
              key={c}
            >
              {c}
            </button>
          ))}
        </div>
        <p className="drag-hint">
          <GripVertical /> Drag an item to the current sale, or select it to add.
        </p>
        <div className="product-grid">
          {items.map((i, index) => (
            <button
              className={`product-card${draggingId === i.id ? " dragging" : ""}`}
              onClick={() => add(i)}
              key={i.id}
              disabled={!i.onHand}
              draggable={!!i.onHand}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "copy";
                e.dataTransfer.setData("text/rpos-item", i.id);
                setDraggingId(i.id);
              }}
              onDragEnd={() => {
                setDraggingId(null);
                setDropActive(false);
              }}
            >
              <div className={`product-art art-${index % 6}`}>
                <span>
                  {i.name
                    .split(" ")
                    .map((x) => x[0])
                    .slice(0, 2)
                    .join("")}
                </span>
              </div>
              <div>
                <b>{i.name}</b>
                <span>{i.sku}</span>
                <footer>
                  <strong>{money(i.priceCents)}</strong>
                  <small>{i.onHand} in stock</small>
                </footer>
              </div>
            </button>
          ))}
        </div>
      </section>
      <aside
        className={`cart${dropActive ? " drop-active" : ""}`}
        aria-label="Current sale drop area"
        onDragEnter={(e) => { e.preventDefault(); setDropActive(true); }}
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; setDropActive(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropActive(false); }}
        onDrop={(e) => { e.preventDefault(); dropItem(e.dataTransfer.getData("text/rpos-item") || draggingId || ""); }}
      >
        <div className="drop-message" aria-hidden={!dropActive}>
          <ShoppingBag /> Drop to add to sale
        </div>
        <div className="cart-head">
          <div>
            <h2>Current sale</h2>
            <span>{lines.reduce((n, l) => n + l.q, 0)} items</span>
          </div>
          {lines.length > 0 && (
            <button
              aria-label="Clear cart"
              className="icon-button"
              onClick={() => setCart({})}
            >
              <Trash2 />
            </button>
          )}
        </div>
        <div className="cart-customer">
          <label>
            <UserRound />
            <span>
              <b>Customer</b>
              <small>Optional · links purchase history</small>
            </span>
          </label>
          <select
            aria-label="Customer"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
          >
            <option value="">Walk-in customer</option>
            {initialCustomers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.number}
              </option>
            ))}
          </select>
        </div>
        <div className="cart-lines">
          {lines.length ? (
            lines.map(({ item, q }) => (
              <div className="cart-line" key={item.id}>
                <div>
                  <b>{item.name}</b>
                  <span>{money(item.priceCents)} each</span>
                </div>
                <strong>{money(item.priceCents * q)}</strong>
                <div className="quantity">
                  <button
                    aria-label={`Decrease ${item.name}`}
                    onClick={() =>
                      setCart((c) => ({ ...c, [item.id]: Math.max(0, q - 1) }))
                    }
                  >
                    <Minus />
                  </button>
                  <span>{q}</span>
                  <button
                    aria-label={`Increase ${item.name}`}
                    onClick={() => add(item)}
                  >
                    <Plus />
                  </button>
                </div>
                <button
                  aria-label={`Remove ${item.name}`}
                  className="remove"
                  onClick={() =>
                    setCart((c) => {
                      const n = { ...c };
                      delete n[item.id];
                      return n;
                    })
                  }
                >
                  <X />
                </button>
              </div>
            ))
          ) : (
            <div className="empty cart-empty">
              <ShoppingBag />
              <b>Your cart is empty</b>
              <p>Drag an item here or select one to start a sale.</p>
            </div>
          )}
        </div>
        <div className="cart-summary">
          <div>
            <span>Subtotal</span>
            <b>{money(totals.subtotalCents)}</b>
          </div>
          <div>
            <span>Estimated tax</span>
            <b>{money(totals.taxCents)}</b>
          </div>
          <div className="grand-total">
            <span>Total</span>
            <b>{money(total)}</b>
          </div>
          {!paymentOpen && error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {!hasShift ? (
            <button className="primary wide" disabled={busy} onClick={open}>
              {busy ? "Opening…" : "Open shift with $100.00"}
            </button>
          ) : (
            <button
              className="primary wide pay-button"
              disabled={!lines.length || busy}
              onClick={() => {
                setError("");
                setTendered((total / 100).toFixed(2));
                setSplitPayment(false);
                setCashPart((total / 200).toFixed(2));
                setPaymentOpen(true);
              }}
            >
              Take payment · {money(total)}
            </button>
          )}
          <small className="tender-note">
            Cash, external card terminal, or another tender.
          </small>
        </div>
      </aside>
      {paymentOpen && (
        <div className="modal-backdrop">
          <section
            className="modal payment-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-title"
          >
            <header>
              <div>
                <span className="eyebrow">CHECKOUT</span>
                <h2 id="payment-title">Record payment</h2>
                <p>{money(total)} due</p>
              </div>
              <button
                className="icon-button"
                aria-label="Close"
                onClick={() => setPaymentOpen(false)}
              >
                <X />
              </button>
            </header>
            <div className="tender-options">
              {(
                [
                  ["cash", "Cash", Banknote],
                  ["card_manual", "Card terminal", CreditCard],
                  ["other", "Other", CreditCard],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  className={tenderMethod === value ? "active" : ""}
                  onClick={() => setTenderMethod(value)}
                >
                  <Icon />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <label className="split-toggle"><input type="checkbox" checked={splitPayment} onChange={(event) => { setSplitPayment(event.target.checked); setError(""); }} /> Split between cash and card terminal</label>
            {splitPayment ? (
              <div className="split-payment-fields">
                <label className="payment-field">Cash portion<div className="money-input"><span>$</span><input aria-label="Cash portion" inputMode="decimal" value={cashPart} onChange={(event) => setCashPart(event.target.value)} /></div><small>Card portion: {money(Math.max(0,total-Math.round(Number(cashPart||0)*100)))}</small></label>
                <label className="payment-field">Terminal / gateway<select aria-label="Split payment connector" value={connectorId} onChange={e=>setConnectorId(e.target.value)}><option value="">Unconfigured external terminal</option>{initialConnectors.map(connector=><option key={connector.id} value={connector.id}>{connector.name} · {connector.provider.replace("_"," ")} ({connector.mode})</option>)}</select><input aria-label="Split card reference" value={paymentReference} onChange={(event)=>setPaymentReference(event.target.value)} maxLength={80} placeholder="Approval or transaction ID" /></label>
              </div>
            ) : tenderMethod === "cash" ? (
              <label className="payment-field">
                Cash received
                <div className="money-input">
                  <span>$</span>
                  <input
                    aria-label="Cash received"
                    inputMode="decimal"
                    value={tendered}
                    onChange={(e) => setTendered(e.target.value)}
                  />
                </div>
                <small>
                  Change due:{" "}
                  {money(
                    Math.max(
                      0,
                      Math.round(Number(tendered || 0) * 100) - total,
                    ),
                  )}
                </small>
              </label>
            ) : (
              <label className="payment-field">
                {tenderMethod === "card_manual"
                  ? "Terminal / gateway reference"
                  : "Payment reference (optional)"}
                {tenderMethod === "card_manual" && <select aria-label="Payment connector" value={connectorId} onChange={e=>setConnectorId(e.target.value)}><option value="">Unconfigured external terminal</option>{initialConnectors.map(connector=><option key={connector.id} value={connector.id}>{connector.name} · {connector.provider.replace("_"," ")} ({connector.mode})</option>)}</select>}
                <input
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  maxLength={80}
                  placeholder="Approval or transaction ID"
                />
                <small>
                  Never enter a card number, CVV, or sensitive payment data.
                </small>
              </label>
            )}
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            <footer>
              <button
                className="secondary"
                onClick={() => setPaymentOpen(false)}
              >
                Cancel
              </button>
              <button
                className="primary"
                disabled={
                  busy ||
                  ((tenderMethod === "card_manual" || splitPayment) && !paymentReference.trim())
                }
                onClick={pay}
              >
                {busy ? "Recording…" : `Complete ${money(total)} sale`}
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}
