export type Permission = "admin.manage"|"catalog.manage"|"inventory.manage"|"register.manage"|"pos.sell";
export type SessionUser = {id:string; tenantId:string; name:string; email:string; role:string; permissions:Permission[]; companyId:string; locationId:string};
export type CartLine = {itemId:string; quantity:number};
export type CheckoutInput = {idempotencyKey:string; lines:CartLine[]; tenderedCents:number};
export type Receipt = {saleId:string; receiptNumber:string; createdAt:string; subtotalCents:number; taxCents:number; totalCents:number; tenderedCents:number; changeCents:number; lines:Array<{name:string;sku:string;quantity:number;unitPriceCents:number;taxCents:number;totalCents:number}>};

export const money = (cents:number, currency="USD") => new Intl.NumberFormat("en-US", {style:"currency",currency}).format(cents/100);
export function calculateLine(priceCents:number, quantity:number, taxBasisPoints:number) {
  const subtotalCents = priceCents * quantity;
  const taxCents = Math.round(subtotalCents * taxBasisPoints / 10_000);
  return {subtotalCents,taxCents,totalCents:subtotalCents+taxCents};
}
