// Brand settings (Manage → Brands → a brand → Settings): the same tabs, fields, defaults and notes as the current portal (settings "brand_<id>").
/* eslint-disable */
type Ctx = { users: [string, string][]; pms: [string, string][]; stores: (b: any) => [string, string][]; groups: [string, string][]; sources: string[]; cur2: string };
export type Fld = { k: string; l: string; t: string; req?: number; o?: any; n?: string; ph?: string; none?: string; show?: (v: any) => boolean; v?: () => string };
type Tab = [string, string, string, Fld[]];
const BS_LANGS: [string, string][] = [["ar","عربي"],["en","English"],["es","Español"],["fr","Français"]];
export const APP_DEF: Record<string, any> = { requireCustPickup:true, requireCustDelivery:true, requireTable:false, stockAction:"ask", reasonRequired:true, discountApproval:false,
  rcptInvoice:true, rcptCustomer:true, rcptTax:true, rcptSource:false, ccDefaultSource:"",
  voidReasons:"", returnReasons:"Customer cancelled" };
export const BRAND_DEF: Record<string, any> = { printLang:"main", mainLang:"en", locLang:"ar", invoiceTitle:"", receiptHeader:"", receiptFooter:"", showOrderNo:true, showCalories:false, showSubtotal:true, showRounding:false,
  showCloser:false, showCreator:false, showCheckNo:false, hideFreeMods:false, phoneOnPickup:true,
  ccAgents:[], ccPayments:[], ccInactiveBranches:[], ccMenuGroup:"", ccInactiveTypes:[], ccDiscounts:true, ccCoupons:true, ccEdit:true, ccVoid:false, ccReadAllCc:true, ccReadAll:false, ccPriceTags:false, ccAvailability:true,
  presetTender:"", tenderCurrencies:"", tipsPct:"", uploadDelay:0, logoutMinutes:10, returnMode:"unlimited", returnMinutes:1440, orderTagTypes:[], rounding:"none",
  enableTips:false, discNeedsCustomer:false, voidNeedsCustomer:false, requireTableGuests:false, autoKitchenOnPay:false, autoSync:false, autoProductMix:false, autoTills:false, forceInvCount:false, autoCloseKiosk:false,
  preventOos:false, printPayReceipts:false, singleTill:false, requireCustAll:false, displayBg:"", kdsDefaultMods:false, kitchenSort:"added", invLogo:"", invHeader:"", invFooter:"", preventNegative:false, logo:"" };
export const BS_TABS = (c: Ctx): Tab[] => [
  ["receipt","Receipt","Receipt Settings",[
    {k:"logo",l:"Change Logo",t:"img",n:"Select an image to be used as the business logo."},
    {k:"printLang",l:"Print Language",t:"radio",req:1,o:[["main","Main"],["localized","Localized"],["both","Main & Localized"]],n:"Select a language or multiple languages for the receipt printer."},
    {k:"mainLang",l:"Main Langauge",t:"radio",req:1,o:BS_LANGS,n:"Select the main language to be used when printing the receipt"},
    {k:"locLang",l:"Localized Language",t:"radio",req:1,o:BS_LANGS,n:"Select the localized language to be used when printing the receipt"},
    {k:"secCurrency",l:"Secondary Receipt Currency",t:"info",v:()=>c.cur2 ? c.cur2 + " (set in Manage → Currency)" : "None · add one in Manage → Currency",n:"Choose one of the tendered currencies to display as a secondary currency on printed receipts."},
    {k:"receiptHeader",l:"Receipt Header",t:"area",n:"You can enter text here to show at the header of the receipts."},
    {k:"receiptFooter",l:"Receipt Footer",t:"area",n:"You can enter text here to show at the footer of the receipts."},
    {k:"invoiceTitle",l:"Invoice Title",t:"text",n:"You can enter text here to be printed as title in invoice."},
    {k:"showOrderNo",l:"Show Order Number",t:"chk",n:"Show or hide order number from the receipts."},
    {k:"showCalories",l:"Show Calories",t:"chk",n:"Check this to show calories in the receipts."},
    {k:"showSubtotal",l:"Show Subtotal",t:"chk",n:"Check this to show the receipt’s subtotal (before taxes) with the final price."},
    {k:"showRounding",l:"Show Rounding",t:"chk",n:"Check this to show the rounding amount in the receipts."},
    {k:"showCloser",l:"Show Closer Username",t:"chk",n:"Check this to show the order closer username in the receipts."},
    {k:"showCreator",l:"Show Creator Username",t:"chk",n:"Check this to show the order creator username in the receipts."},
    {k:"rcptInvoice",l:"Show Check Number",t:"chk",n:"Show or hide the check number on the receipts."},
    {k:"hideFreeMods",l:"Hide Free Modifier Options",t:"chk",n:"Check this to hide modifier options with zero price in the receipts."},
    {k:"phoneOnPickup",l:"Print customer phone number in pickup orders",t:"chk",n:"Enabling this will print the customer phone number on the receipt when the order type is pickup"},
    {k:"rcptCustomer",l:"Show Customer",t:"chk",n:"Print the customer's name (and phone) on the receipts."},
    {k:"rcptTax",l:"Show Tax",t:"chk",n:"Print the tax line on the receipts."},
    {k:"rcptSource",l:"Show Order Source",t:"chk",n:"Print the order source (Toters, Phone…) on the receipts."}]],
  ["call_center","Call Center","Call Center Ordering Settings",[
    {k:"ccAcceptWeb",l:"Accept Web & API Orders In The Call Center",t:"chk",n:"Web and API orders always show on the Call Center page. On: the call center accepts each one first, then the store accepts it on its POS. Off: they go straight to the store, and the call center can only view them."},
    {k:"webCcAutoAccept",l:"Accept Automatically",t:"chk",show:(v:any)=>v.ccAcceptWeb,n:"The call center accepts these orders automatically and sends them to the store. The store still accepts them on its POS, unless its device has Auto Accept Web & API Orders on."},
    {k:"ccDiscounts",l:"Allow Discounts",t:"chk",n:"Allow call center agents to make discounts."},
    {k:"ccCoupons",l:"Allow Coupons",t:"chk",n:"Allow call center agents to apply coupons on orders"},
    {k:"ccEdit",l:"Allow Editing Orders",t:"chk",n:"Allow Call Center Agents to Edit Active orders from the Call Center"},
    {k:"ccVoid",l:"Allow Voiding Active Orders",t:"chk",n:"Allow Call Center Agents to Void Active orders from the Call Center"},
    {k:"ccReadAllCc",l:"Allow agents to read all CC Orders",t:"chk",n:"Allow the agent to read orders created by other agents"},
    {k:"ccReadAll",l:"Allow agents to read all Orders",t:"chk",n:"Allow agents to view all orders from all Sources"},
    {k:"ccPriceTags",l:"Allow Price Tags",t:"chk",n:"Allow call center agents to apply price tags on orders"},
    {k:"ccAvailability",l:"Show Product Availability",t:"chk",n:"Show available and unavailable products to Call Center Agents based on local availability from the Cashier system"}]],
  ["cashier","Cashier App","Cashier App Settings",[
    {k:"logoutMinutes",l:"Inactive Users Logout(Minute)",t:"num",req:1,n:"For better security, if a user is not active for this long, the cashier will automatically logout."},
    {k:"returnMode",l:"Return Period",t:"radio",o:[["limited","Limited return period (minutes)"],["none","Return not allowed"],["unlimited","Unlimited return period"]],n:"How long after the order is closed can it be returned and refunded to the customer."},
    {k:"returnMinutes",l:"Return period (minutes)",t:"num",show:(v:any)=>v.returnMode==="limited"},
    {k:"orderTagTypes",l:"Require Order Tags for Orders",t:"multi",req:1,o:()=>[["pickup","Pick Up"],["delivery","Delivery"]],n:"Selected order types will require assigning orders tag in cashier",none:"None"},
    {k:"enableTips",l:"Enable Tips",t:"chk",n:"Allows the cashier to add tips to all types of orders."},
    {k:"discNeedsCustomer",l:"Discounts & Coupons Require Customer Info",t:"chk",n:"The cashier can’t add a discount or a coupon without assigning a customer."},
    {k:"voidNeedsCustomer",l:"Void Requires Customer Info",t:"chk",n:"The cashier can’t void an order without assigning a customer."},
    {k:"requireTableGuests",l:"Require Table and Guest count selection for DineIn orders",t:"chk",n:"For DineIn orders, require table number and guest count."},
    {k:"reasonRequired",l:"Always Ask For Void Reasons",t:"chk",n:"The cashier can’t void an order or product without a reason."},
    {k:"autoKitchenOnPay",l:"Auto Send To Kitchen After Full Payment",t:"chk",n:"When an order is fully paid, it will be sent to the kitchen screen and printer automatically."},
    {k:"autoSync",l:"Auto Data Sync At Start Of Day",t:"chk",n:"Syncs data automatically when the user logs in to the cashier app."},
    {k:"autoProductMix",l:"Auto Print Products Mix",t:"chk",n:"With End Of Day report, print the product mix automatically."},
    {k:"autoTills",l:"Auto Print Tills reports",t:"chk",n:"With End Of Day report, print the till summary reports automatically."},
    {k:"forceInvCount",l:"Force inventory count before end of day",t:"chk",n:"Cashier will not allow end of day if no inventory count is performed"},
    {k:"autoCloseKiosk",l:"Auto Close Kiosk Orders",t:"chk",n:"The cashier app will automatically close Kiosk orders when an order is fully paid and bumped in Kitchen Display System"},
    {k:"preventOos",l:"Prevent selling out-of-stock products",t:"chk",n:"When the users enable this option, it prevents the cashier app from selling stock products if they are out of stock"},
    {k:"printPayReceipts",l:"Print Payment Receipts for Active Orders",t:"chk",n:"This setting allows the Cashier to print the payment receipts for partial and custom amount payments added to the order."},
    {k:"singleTill",l:"Single Till Mode",t:"chk",n:"This setting allows one Cashier user to open a till at any given time during the business day."},
    {k:"requireCustAll",l:"Require customer info before closing any order",t:"chk",n:"This setting forces the cashier user to add customer info before closing any order."},
    {k:"requireCustPickup",l:"Pickup orders need the customer's name and phone",t:"chk"},
    {k:"requireCustDelivery",l:"Delivery orders need the customer's name, phone and address",t:"chk"},
    {k:"discountApproval",l:"Discounts need a manager's PIN",t:"chk",n:"Someone whose role allows discounts types their PIN to approve."},
    ]],
["kitchen","Kitchen","Kitchen Settings",[
    {k:"kdsDefaultMods",l:"Enable printing / showing default modifiers on kitchen receipt and kitchen display",t:"chk",n:"Check this to show default modifiers in the kitchen receipt as well as the kitchen display"},
    {k:"kitchenSort",l:"Kitchen Sorting Method",t:"radio",req:1,o:[["added","As added in the cashier"],["category","Based on menu categories sorting"]],n:"How order products will be sorted in the Kitchen Display and Kitchen Receipt"}]],
  ["inventory_transactions","Inventory Transactions","Inventory Transactions",[
    {k:"invLogo",l:"Upload Logo",t:"img",n:"You can select image here to show at the begining of the transactions when printing."},
    {k:"invHeader",l:"Header",t:"area",req:1,n:"You can enter text here to show at the header of the transactions when printing."},
    {k:"invFooter",l:"Footer",t:"area",req:1,n:"You can enter text here to show at the footer of the transactions when printing."},
    {k:"preventNegative",l:"Restrict inventory transactions to available quantities (Prevent Negative Stock)",t:"chk",n:"By enabling this setting, users will be prevented from entering quantities of items that exceed the quantities available in inventory transactions (production, transfer sending, quantity adjustment and return to supplier)"}]]
];
