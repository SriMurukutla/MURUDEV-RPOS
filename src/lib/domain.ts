export type Permission = "admin.manage"|"catalog.manage"|"inventory.manage"|"register.manage"|"pos.sell"|"customers.manage";
export type SessionUser = {id:string; tenantId:string; name:string; email:string; role:string; permissions:Permission[]; companyId:string; locationId:string; isPlatformAdmin?:boolean};
export type CartLine = {itemId:string; quantity:number};
export type TenderMethod = "cash"|"card_manual"|"other";
export type PaymentEntry = {method:TenderMethod;amountCents:number;reference?:string|null;connectorId?:string|null};
export type CheckoutInput = {idempotencyKey:string; lines:CartLine[]; payments:PaymentEntry[]; customerId?:string|null; salesOrderId?:string|null};
export type Receipt = {saleId:string; receiptNumber:string; createdAt:string; subtotalCents:number; taxCents:number; totalCents:number;tenderedCents:number;changeCents:number;payments:Array<{method:TenderMethod;amountCents:number;reference:string|null;connectorName:string|null;provider:string|null}>; customer:{id:string;name:string;customerNumber:string}|null; lines:Array<{name:string;sku:string;quantity:number;unitPriceCents:number;taxCents:number;totalCents:number}>};

export const money = (cents:number, currency="USD", locale?:string) => new Intl.NumberFormat(locale, {style:"currency",currency}).format(cents/100);
export function calculateLine(priceCents:number, quantity:number, taxBasisPoints:number) {
  const subtotalCents = priceCents * quantity;
  const taxCents = Math.round(subtotalCents * taxBasisPoints / 10_000);
  return {subtotalCents,taxCents,totalCents:subtotalCents+taxCents};
}

export function calculateCart(lines:Array<{priceCents:number;quantity:number;taxBps:number}>) {
  return lines.reduce((totals,line)=>{
    const value=calculateLine(line.priceCents,line.quantity,line.taxBps);
    return {subtotalCents:totals.subtotalCents+value.subtotalCents,taxCents:totals.taxCents+value.taxCents,totalCents:totals.totalCents+value.totalCents};
  },{subtotalCents:0,taxCents:0,totalCents:0});
}
