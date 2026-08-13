export type ReceiptTemplate={id:string;name:string;description:string;bestFor:string;paper:"58mm"|"80mm"|"letter";accent:string;className:string};

export const receiptTemplates:ReceiptTemplate[]=[
  {id:"classic",name:"Classic",description:"Familiar centered thermal receipt.",bestFor:"General retail",paper:"80mm",accent:"#17251f",className:"receipt-classic"},
  {id:"compact",name:"Compact",description:"Dense layout that saves paper.",bestFor:"High-volume counters",paper:"58mm",accent:"#1f2937",className:"receipt-compact"},
  {id:"modern",name:"Modern",description:"Bold total and clean spacing.",bestFor:"Contemporary stores",paper:"80mm",accent:"#176b4d",className:"receipt-modern"},
  {id:"minimal",name:"Minimal",description:"Quiet, ink-conscious typography.",bestFor:"Boutiques",paper:"80mm",accent:"#111827",className:"receipt-minimal"},
  {id:"market",name:"Market",description:"Friendly blocks and strong item rows.",bestFor:"Grocery and market",paper:"80mm",accent:"#b45309",className:"receipt-market"},
  {id:"cafe",name:"Café",description:"Warm hospitality styling.",bestFor:"Cafés and bakeries",paper:"80mm",accent:"#7c2d12",className:"receipt-cafe"},
  {id:"restaurant",name:"Restaurant",description:"Table-ready dining check format.",bestFor:"Restaurants",paper:"80mm",accent:"#991b1b",className:"receipt-restaurant"},
  {id:"luxury",name:"Signature",description:"Refined serif presentation.",bestFor:"Premium retail",paper:"80mm",accent:"#6b4f16",className:"receipt-luxury"},
  {id:"friendly",name:"Friendly",description:"Rounded, welcoming customer copy.",bestFor:"Family stores",paper:"80mm",accent:"#0369a1",className:"receipt-friendly"},
  {id:"bold",name:"Bold",description:"Maximum legibility at a glance.",bestFor:"Busy service desks",paper:"80mm",accent:"#111827",className:"receipt-bold"},
  {id:"eco",name:"Eco",description:"Short receipt with low-ink rules.",bestFor:"Sustainable retail",paper:"58mm",accent:"#3f6212",className:"receipt-eco"},
  {id:"pharmacy",name:"Pharmacy",description:"Structured details and clear totals.",bestFor:"Pharmacy and wellness",paper:"80mm",accent:"#0f766e",className:"receipt-pharmacy"},
  {id:"service",name:"Service",description:"Professional job-payment format.",bestFor:"Service businesses",paper:"80mm",accent:"#1d4ed8",className:"receipt-service"},
  {id:"gift",name:"Gift",description:"Price-conscious presentation for gifting.",bestFor:"Gift receipts",paper:"80mm",accent:"#9d174d",className:"receipt-gift"},
  {id:"invoice",name:"Detailed",description:"Wide tax and payment summary.",bestFor:"Business purchases",paper:"letter",accent:"#334155",className:"receipt-invoice"},
];

export function getReceiptTemplate(id:string){return receiptTemplates.find(template=>template.id===id)??receiptTemplates[0]}
