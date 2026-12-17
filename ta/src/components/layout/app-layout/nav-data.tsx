import { RiAddBoxLine, RiApps2Fill, RiArchive2Fill, RiArchive2Line, RiArrowLeftRightLine, RiBankCardLine, RiBarChartBoxFill, RiBookLine, RiBookOpenFill, RiBox3Line, RiBriefcaseLine, RiBuilding2Line, RiCalculatorLine, RiCalendarCheckLine, RiCalendarScheduleLine, RiChat3Line, RiClipboardLine, RiCoinsLine, RiCoupon3Line, RiCustomerService2Fill, RiDashboardFill, RiDeviceLine, RiDiscountPercentLine, RiExchangeDollarLine, RiFileList3Line, RiFileTextLine, RiFileTransferLine, RiFolder3Line, RiFoldersLine, RiGift2Line, RiGitBranchLine, RiGlobalFill, RiGovernmentLine, RiGroupFill, RiHandCoinLine, RiInboxLine, RiIncreaseDecreaseLine, RiLeafLine, RiListCheck3, RiListUnordered, RiMapPin2Line, RiMedalLine, RiMegaphoneLine, RiMoneyDollarCircleLine, RiPieChart2Line, RiPriceTag3Fill, RiPriceTag3Line, RiQuestionAnswerLine, RiReceiptLine, RiRestaurant2Line, RiSearchEyeLine, RiSettings3Line, RiShapesLine, RiShieldUserLine, RiShoppingBag3Fill, RiStackLine, RiStore2Fill, RiTaskLine, RiTeamLine, RiTimeLine, RiToolsLine, RiTruckLine, RiUserAddLine, RiUserSettingsFill, RiUserStarLine } from "@remixicon/react";
import type { ComponentType } from "react";

export type SubItem = { key: string; path: string };
// menu icons: the solid (Fill) Remix icons, as the Foodics Console menu uses filled icons
export type NavItem = { key: string; icon: ComponentType<{ className?: string }>; path?: string; subItems?: SubItem[] };

// Skwyd Hub back office menu, with Remix icons as in the Tremor dashboard template
const s = (key: string, path: string) => ({ key, path });

const mainItems: NavItem[] = [
  { icon: RiDashboardFill, key: "skSummary", path: "/" },
  { icon: RiShoppingBag3Fill, key: "skOrders", path: "/orders" },
  { icon: RiCustomerService2Fill, key: "skCallCenter", path: "/call-center" },
];
const salesItems: NavItem[] = [
  { icon: RiGroupFill, key: "skCustomers", path: "/customers" },
  { icon: RiCalendarCheckLine, key: "skReservations", path: "/reservations" },
  { icon: RiBarChartBoxFill, key: "skReports", subItems: [s("skSalesReports", "/sales-reports"), s("skInventoryReports", "/inventory-reports"), s("skBusinessReports", "/business-reports"), s("skAnalysisReports", "/analysis-reports"), s("skEmployeeReports", "/employee-reports")] },
];
const stockItems: NavItem[] = [
  { icon: RiBookOpenFill, key: "skCatalog", subItems: [s("skItems", "/products"), s("skCategories", "/categories"), s("skVariants", "/variants"), s("skModifiers", "/modifiers"), s("skAllergens", "/allergens")] },
  { icon: RiStore2Fill, key: "skSalesChannels", path: "/branch-menu" },
  { icon: RiArchive2Fill, key: "skInventory", subItems: [s("skInvItems", "/inv-items"), s("skInvCategories", "/inv-categories"), s("skWarehouses", "/warehouses"), s("skSuppliers", "/suppliers"), s("skPurchaseOrders", "/po"), s("skPurchasing", "/purchase-orders"), s("skTransferOrders", "/transfer-orders"), s("skTransfers", "/transfers"), s("skProduction", "/production"), s("skInventoryCount", "/inventory-count"), s("skQtyAdj", "/quantity-adjustments"), s("skCostAdj", "/cost-adjustments"), s("skSpotCheck", "/spot-check"), s("skOrderTx", "/order-transactions"), s("skCountSheets", "/count-sheets")] },
  { icon: RiGlobalFill, key: "skWebOrdering", subItems: [s("skWebSettings", "/online-ordering"), s("skDeliveryZones", "/delivery-zones"), s("skDeliveryCharges", "/delivery-charges")] },
  { icon: RiPriceTag3Fill, key: "skMarketing", subItems: [s("skDiscounts", "/discounts"), s("skLoyalty", "/loyalty"), s("skGiftCards", "/gift-cards"), s("skPromotions", "/promotions"), s("skCoupons", "/coupons")] },
];
const businessItems: NavItem[] = [
  { icon: RiUserSettingsFill, key: "skEmployees", subItems: [s("skEmployeeList", "/users"), s("skRoles", "/roles"), s("skSchedule", "/schedule"), s("skTimeClock", "/time-clock"), s("skRequests", "/requests"), s("skPayroll", "/payroll"), s("skDocuments", "/documents"), s("skChats", "/team-chat"), s("skTasks", "/tasks"), s("skKnowledge", "/knowledge")] },
  { icon: RiSettings3Line, key: "skManage", subItems: [s("skBrands", "/brands"), s("skStores", "/branches"), s("skDevices", "/devices"), s("skTaxes", "/taxes"), s("skCurrency", "/currency"), s("skPaymentMethods", "/payment-methods"), s("skOrderSources", "/order-sources"), s("skCharges", "/charges"), s("skKitchenFlows", "/kitchen-flows"), s("skReasons", "/reasons"), s("skTags", "/tags"), s("skApplications", "/applications")] },
  { icon: RiApps2Fill, key: "skMarketplace", path: "/marketplace" },
];

/** an icon for each page of a menu group (shown under the group in the sidebar) */
export const SUB_ICONS: Record<string, ComponentType<{ className?: string }>> = { skSalesReports: RiBarChartBoxFill, skInventoryReports: RiArchive2Line, skBusinessReports: RiBriefcaseLine, skAnalysisReports: RiPieChart2Line, skEmployeeReports: RiUserStarLine, skDiscounts: RiDiscountPercentLine, skLoyalty: RiMedalLine, skGiftCards: RiGift2Line, skPromotions: RiMegaphoneLine, skCoupons: RiCoupon3Line, skItems: RiRestaurant2Line, skCategories: RiFolder3Line, skModifiers: RiListCheck3, skModifierOptions: RiListUnordered, skVariants: RiShapesLine, skCombos: RiStackLine, skAllergens: RiLeafLine, skInvItems: RiBox3Line, skInvCategories: RiFolder3Line, skWarehouses: RiBuilding2Line, skSuppliers: RiTruckLine, skPurchaseOrders: RiFileList3Line, skPurchasing: RiShoppingBag3Fill, skTransferOrders: RiFileTransferLine, skTransfers: RiArrowLeftRightLine, skProduction: RiToolsLine, skInventoryCount: RiCalculatorLine, skQtyAdj: RiIncreaseDecreaseLine, skCostAdj: RiExchangeDollarLine, skSpotCheck: RiSearchEyeLine, skOrderTx: RiReceiptLine, skCountSheets: RiClipboardLine, skWebSettings: RiSettings3Line, skDeliveryZones: RiMapPin2Line, skDeliveryCharges: RiMoneyDollarCircleLine, skEmployeeList: RiTeamLine, skRoles: RiShieldUserLine, skSchedule: RiCalendarScheduleLine, skTimeClock: RiTimeLine, skRequests: RiInboxLine, skPayroll: RiHandCoinLine, skDocuments: RiFileTextLine, skChats: RiChat3Line, skTasks: RiTaskLine, skKnowledge: RiBookLine, skApplications: RiUserAddLine, skBrands: RiPriceTag3Line, skStores: RiStore2Fill, skDevices: RiDeviceLine, skTaxes: RiGovernmentLine, skTaxGroups: RiFoldersLine, skCurrency: RiCoinsLine, skPaymentMethods: RiBankCardLine, skOrderSources: RiGitBranchLine, skCharges: RiAddBoxLine, skKitchenFlows: RiGitBranchLine, skReasons: RiQuestionAnswerLine, skTags: RiPriceTag3Line };

export const LABELS: Record<string, string> = {
  skSummary: "Summary", skOrders: "Orders", skCallCenter: "Call Center", skCustomers: "Customers", skReservations: "Reservations", skReports: "Reports",
  skSalesReports: "Sales Reports", skInventoryReports: "Inventory Reports", skBusinessReports: "Business Reports", skAnalysisReports: "Analysis Reports", skEmployeeReports: "Employee Reports",
  skMarketing: "Marketing", skDiscounts: "Discounts", skLoyalty: "Loyalty", skGiftCards: "Gift Cards", skPromotions: "Promotions", skCoupons: "Coupons",
  skCatalog: "Catalog", skItems: "Items", skCategories: "Categories", skModifiers: "Modifiers", skModifierOptions: "Modifier Options", skVariants: "Variants", skCombos: "Combos", skAllergens: "Allergens", skSalesChannels: "Sales Channels",
  skInventory: "Inventory", skInvItems: "Products", skInvCategories: "Categories", skWarehouses: "Warehouses", skSuppliers: "Suppliers", skPurchasing: "Purchasing", skTransfers: "Transfers", skProduction: "Production", skInventoryCount: "Inventory Count", skPurchaseOrders: "Purchase Orders", skTransferOrders: "Transfer Orders", skQtyAdj: "Quantity Adjustment", skCostAdj: "Cost Adjustment", skSpotCheck: "Inventory Spot Check", skOrderTx: "Order Transactions", skCountSheets: "Count Sheet",
  skWebOrdering: "Web Ordering", skWebSettings: "Settings", skDeliveryZones: "Delivery Zones", skDeliveryCharges: "Delivery Charges",
  skEmployees: "Employee Management", skEmployeeList: "Employees", skRoles: "Roles", skSchedule: "Schedule", skTimeClock: "Time Clock", skRequests: "Requests", skPayroll: "Payroll", skDocuments: "Documents", skChats: "Chats", skApplications: "Applications", skTasks: "Tasks", skKnowledge: "Knowledge Base",
  skManage: "Manage", skBrands: "Brands", skStores: "Stores", skDevices: "Devices", skTaxes: "Taxes & Groups", skTaxGroups: "Tax Groups", skCurrency: "Currency", skPaymentMethods: "Payment Methods", skOrderSources: "Order Sources", skCharges: "Charges", skKitchenFlows: "Kitchen Flows", skReasons: "Reasons", skTags: "Tags",
  skMarketplace: "Marketplace", skSubscription: "Subscription",
};
const ALL_ITEMS = [...mainItems, ...salesItems, ...stockItems, ...businessItems];
/** title + section of a path, for the page header and breadcrumb */
export function pageOf(path: string): { title: string; section?: string } {
  for (const n of ALL_ITEMS) {
    if (n.path === path) return { title: LABELS[n.key] };
    const sub = n.subItems?.find(x => x.path === path);
    if (sub) return { title: LABELS[sub.key], section: LABELS[n.key] };
  }
  return { title: "" };
}

export const SECTIONS: { label: string; items: NavItem[] }[] = [
  { label: "Menu", items: mainItems }, { label: "Sales", items: salesItems }, { label: "Menu & Stock", items: stockItems }, { label: "Business", items: businessItems },
];

/** the menu group a page belongs to (a group opens in the sidebar to list its pages) */
export function groupOf(path: string): NavItem | undefined {
  return ALL_ITEMS.find(n => n.subItems?.some(x => path === x.path || path.startsWith(x.path + "/")));
}
