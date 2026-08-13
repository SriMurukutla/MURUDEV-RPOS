import {hashSync} from "bcryptjs";
import type {Client,Statement} from "./db.ts";

export const DEMO_PASSWORD="RposDemo!2026";

export const demoBusinesses=[
  {slug:"cafe",name:"Northstar Café",industry:"Cafe & Bakery",currency:"USD",timezone:"America/Chicago",city:"Chicago",email:"cafe@rpos.local",products:["Espresso","Cold Brew","Oat Latte","Blueberry Muffin","Turkey Panini","Matcha Tea","Chocolate Croissant","House Blend Beans","Ceramic Mug","Sparkling Water"]},
  {slug:"grocery",name:"Green Basket Market",industry:"Grocery",currency:"CAD",timezone:"America/Toronto",city:"Toronto",email:"grocery@rpos.local",products:["Whole Milk","Sourdough Loaf","Free Range Eggs","Honeycrisp Apples","Basmati Rice","Greek Yogurt","Olive Oil","Baby Spinach","Ground Coffee","Laundry Detergent"]},
  {slug:"fashion",name:"Loom & Line",industry:"Fashion Retail",currency:"GBP",timezone:"Europe/London",city:"London",email:"fashion@rpos.local",products:["Linen Shirt","Classic Chinos","Wool Cardigan","Canvas Tote","Silk Scarf","Leather Belt","Denim Jacket","Pleated Skirt","Crew Socks","Rain Coat"]},
  {slug:"pharmacy",name:"WellSpring Pharmacy",industry:"Pharmacy",currency:"EUR",timezone:"Europe/Berlin",city:"Berlin",email:"pharmacy@rpos.local",products:["Vitamin C","First Aid Kit","Hand Sanitizer","Digital Thermometer","Mineral Sunscreen","Saline Spray","Cotton Pads","Heat Patch","Toothpaste","Moisturizing Lotion"]},
  {slug:"electronics",name:"Circuit House",industry:"Electronics",currency:"JPY",timezone:"Asia/Tokyo",city:"Tokyo",email:"electronics@rpos.local",products:["USB-C Cable","Wireless Mouse","Mechanical Keyboard","Portable Charger","Noise-Canceling Headphones","Web Camera","Laptop Stand","Smart Plug","Memory Card","Bluetooth Speaker"]},
  {slug:"restaurant",name:"Saffron Table",industry:"Restaurant",currency:"INR",timezone:"Asia/Kolkata",city:"Mumbai",email:"restaurant@rpos.local",products:["Butter Chicken","Paneer Tikka","Vegetable Biryani","Garlic Naan","Mango Lassi","Masala Chai","Dal Makhani","Samosa Plate","Gulab Jamun","Tandoori Platter"]},
  {slug:"hardware",name:"BuildRight Hardware",industry:"Hardware",currency:"AUD",timezone:"Australia/Sydney",city:"Sydney",email:"hardware@rpos.local",products:["Claw Hammer","Tape Measure","Cordless Drill","Safety Glasses","Paint Brush","Wood Screws","Adjustable Wrench","Work Gloves","LED Work Light","Tool Box"]},
  {slug:"beauty",name:"Aurora Beauty Studio",industry:"Beauty & Salon",currency:"AED",timezone:"Asia/Dubai",city:"Dubai",email:"beauty@rpos.local",products:["Signature Haircut","Blow Dry","Hydrating Facial","Gel Manicure","Spa Pedicure","Hair Serum","Body Lotion","Brow Styling","Massage Session","Gift Voucher"]},
  {slug:"books",name:"Page & Pine Books",industry:"Bookstore",currency:"SGD",timezone:"Asia/Singapore",city:"Singapore",email:"books@rpos.local",products:["Modern Fiction","Business Strategy","Children's Stories","Travel Journal","Fountain Pen","Art Sketchbook","Cookbook","Science Guide","Desk Planner","Canvas Bookmark"]},
  {slug:"fitness",name:"Pulse Fitness Supply",industry:"Fitness",currency:"BRL",timezone:"America/Sao_Paulo",city:"São Paulo",email:"fitness@rpos.local",products:["Yoga Mat","Resistance Bands","Kettlebell","Training Gloves","Foam Roller","Protein Shaker","Jump Rope","Gym Towel","Balance Ball","Water Bottle"]}
] as const;

export async function seedDemoBusinesses(client:Client){
  const passwordHash=hashSync(DEMO_PASSWORD,10),now=new Date().toISOString();
  for(const [businessIndex,business] of demoBusinesses.entries()){
    const tenant=`tenant-${business.slug}`;
    if((await client.execute({sql:"SELECT 1 FROM tenants WHERE id=?",args:[tenant]})).rows[0])continue;
    const company=`company-${business.slug}`,location=`location-${business.slug}`,user=`user-${business.slug}`,register=`register-${business.slug}`,category=`category-${business.slug}`,tax=`tax-standard-${tenant}`;
    const statements:Statement[]=[
      {sql:"INSERT INTO tenants VALUES(?,?,?,?)",args:[tenant,business.name,"active",now]},
      {sql:"INSERT INTO companies VALUES(?,?,?,?,?,?)",args:[company,tenant,business.name,`${business.name} Ltd`,business.currency,business.timezone]},
      {sql:"INSERT INTO locations VALUES(?,?,?,?,?,?)",args:[location,tenant,company,`${business.city} Main Outlet`,"store",`100 ${business.industry} Street, ${business.city}`]},
      {sql:"INSERT INTO users(id,tenant_id,email,password_hash,name,role,permissions,mfa_enabled,active,is_platform_admin,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",args:[user,tenant,business.email,passwordHash,`${business.industry} Manager`,"Administrator",JSON.stringify(["admin.manage","catalog.manage","inventory.manage","register.manage","pos.sell","customers.manage"]),0,1,0,now]},
      {sql:"INSERT INTO user_location_access VALUES(?,?,?,?,?)",args:[tenant,user,company,location,now]},
      {sql:"INSERT INTO tax_profiles VALUES(?,?,?,?,?,?,?,?)",args:[tax,tenant,"Standard","STANDARD",business.slug==="grocery"?500:business.slug==="restaurant"?500:1000,"Demo standard rate",1,now]},
      {sql:"INSERT INTO tax_profiles VALUES(?,?,?,?,?,?,?,?)",args:[`tax-exempt-${tenant}`,tenant,"Tax exempt","EXEMPT",0,"Non-taxable goods and services",1,now]},
      {sql:"INSERT INTO categories VALUES(?,?,?)",args:[category,tenant,business.industry]},
      {sql:"INSERT INTO registers VALUES(?,?,?,?,?)",args:[register,tenant,location,"Main counter","ready"]},
      {sql:"INSERT INTO tenant_subscriptions VALUES(?,?,?,?,?,?)",args:[tenant,"Business","active",25,null,now]}
    ];
    for(let productIndex=0;productIndex<100;productIndex++){
      const template=business.products[productIndex%business.products.length],variant=Math.floor(productIndex/business.products.length)+1,item=`item-${business.slug}-${String(productIndex+1).padStart(3,"0")}`,price=250+(businessIndex*75)+(productIndex%10)*175+variant*25,stock=12+(productIndex*7)%89;
      statements.push(
        {sql:"INSERT INTO items(id,tenant_id,category_id,name,sku,barcode,price_cents,tax_bps,active,created_at,tax_profile_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)",args:[item,tenant,category,`${template} · ${variant}`,`${business.slug.slice(0,3).toUpperCase()}-${String(productIndex+1).padStart(3,"0")}`,`${businessIndex+2}${String(productIndex+1).padStart(11,"0")}`,price,business.slug==="grocery"||business.slug==="restaurant"?500:1000,1,now,tax]},
        {sql:"INSERT INTO inventory(id,tenant_id,location_id,item_id,on_hand,version,reorder_point,reorder_quantity) VALUES(?,?,?,?,?,?,?,?)",args:[`inventory-${business.slug}-${productIndex+1}`,tenant,location,item,stock,0,15,30]}
      );
    }
    const shift=`shift-demo-${business.slug}`,day=now.slice(0,10);
    statements.push({sql:"INSERT INTO shifts VALUES(?,?,?,?,?,?,?,?,?)",args:[shift,tenant,register,user,"closed",10000,10000,`${day}T08:00:00.000Z`,`${day}T20:00:00.000Z`]});
    for(let saleIndex=0;saleIndex<24;saleIndex++){
      const itemIndex=(saleIndex*7)%100,item=`item-${business.slug}-${String(itemIndex+1).padStart(3,"0")}`,template=business.products[itemIndex%business.products.length],variant=Math.floor(itemIndex/business.products.length)+1,quantity=1+(saleIndex%3),unitPrice=250+(businessIndex*75)+(itemIndex%10)*175+variant*25,subtotal=unitPrice*quantity,taxBps=business.slug==="grocery"||business.slug==="restaurant"?500:1000,taxCents=Math.round(subtotal*taxBps/10000),total=subtotal+taxCents,hour=String(8+(saleIndex%12)).padStart(2,"0"),minute=String((saleIndex*13)%60).padStart(2,"0"),createdAt=`${day}T${hour}:${minute}:00.000Z`,sale=`sale-demo-${business.slug}-${saleIndex+1}`;
      statements.push(
        {sql:"INSERT INTO sales(id,tenant_id,location_id,shift_id,user_id,idempotency_key,receipt_number,subtotal_cents,tax_cents,total_cents,tendered_cents,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",args:[sale,tenant,location,shift,user,`demo-${business.slug}-${saleIndex+1}`,`${business.slug.toUpperCase()}-${String(saleIndex+1).padStart(5,"0")}`,subtotal,taxCents,total,total,createdAt]},
        {sql:"INSERT INTO sale_lines(id,sale_id,item_id,name,sku,quantity,unit_price_cents,tax_cents,total_cents) VALUES(?,?,?,?,?,?,?,?,?)",args:[`line-demo-${business.slug}-${saleIndex+1}`,sale,item,`${template} · ${variant}`,`${business.slug.slice(0,3).toUpperCase()}-${String(itemIndex+1).padStart(3,"0")}`,quantity,unitPrice,taxCents,total]},
        {sql:"INSERT INTO tenders(id,tenant_id,sale_id,shift_id,method,amount_cents,provider_reference,created_at) VALUES(?,?,?,?,?,?,?,?)",args:[`tender-demo-${business.slug}-${saleIndex+1}`,tenant,sale,shift,saleIndex%3===0?"cash":"card_manual",total,saleIndex%3===0?null:`DEMO-${business.slug}-${saleIndex+1}`,createdAt]}
      );
    }
    await client.batch(statements,"write");
  }
}
