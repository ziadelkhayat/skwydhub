import { RiAddBoxLine, RiCalendarEventLine, RiApps2Line, RiArchive2Line, RiArchiveLine, RiArrowLeftRightLine, RiBankCardLine, RiBarChartBoxLine, RiBookLine, RiBookOpenLine, RiBox3Line, RiBriefcaseLine, RiBuilding2Line, RiCalculatorLine, RiCalendarScheduleLine, RiChat3Line, RiClipboardLine, RiCoinsLine, RiCoupon3Line, RiCustomerService2Line, RiDashboardLine, RiDeviceLine, RiDiscountPercentLine, RiExchangeDollarLine, RiFileList3Line, RiFileTextLine, RiFileTransferLine, RiFlowChart, RiFolderLine, RiFoldersLine, RiGift2Line, RiGitBranchLine, RiGlobalLine, RiGovernmentLine, RiGroupLine, RiHandCoinLine, RiInboxLine, RiIncreaseDecreaseLine, RiLeafLine, RiLineChartLine, RiListCheck3, RiListUnordered, RiMapPin2Line, RiMedalLine, RiMegaphoneLine, RiMoneyDollarCircleLine, RiPieChartLine, RiPriceTag3Line, RiPriceTagLine, RiQuestionAnswerLine, RiReceiptLine, RiRestaurantLine, RiSearchEyeLine, RiSettings3Line, RiSettings5Line, RiShapesLine, RiShieldUserLine, RiShoppingBag3Line, RiShoppingCart2Line, RiStackLine, RiStore2Line, RiTaskLine, RiTeamLine, RiTimeLine, RiToolsLine, RiTruckLine, RiUserAddLine, RiUserSettingsLine, RiUserStarLine } from "@remixicon/react";
import type { ComponentType } from "react";

export type SubItem = { key: string; path: string };
export type NavItem = { key: string; icon: ComponentType<{ className?: string }>; path?: string; subItems?: SubItem[] };

// Skwyd Hub back office menu, with Remix icons as in the Tremor dashboard template
const s = (key: string, path: string) => ({ key, path });

const mainItems: NavItem[] = [
  { icon: RiDashboardLine, key: "skSummary", path: "/" },
  { icon: RiShoppingBag3Line, key: "skOrders", path: "/orders" },
  { icon: RiCustomerService2Line, key: "skCallCenter", path: "/call-center" },
];
const salesItems: NavItem[] = [
  { icon: RiGroupLine, key: "skCustomers", path: "/customers" },
  { icon: RiCalendarEventLine, key: "skReservations", path: "/reservations" },
  { icon: RiBarChartBoxLine, key: "skReports", subItems: [s("skSalesReports", "/sales-reports"), s("skInventoryReports", "/inventory-reports"), s("skBusinessReports", "/business-reports"), s("skAnalysisReports", "/analysis-reports"), s("skEmployeeReports", "/employee-reports")] },
];
const stockItems: NavItem[] = [
  { icon: RiBookOpenLine, key: "skCatalog", subItems: [s("skItems", "/products"), s("skCategories", "/categories"), s("skVariants", "/variants"), s("skModifiers", "/modifiers"), s("skAllergens", "/allergens")] },
  { icon: RiStore2Line, key: "skSalesChannels", path: "/branch-menu" },
  { icon: RiArchive2Line, key: "skInventory", subItems: [s("skInvItems", "/inv-items"), s("skInvCategories", "/inv-categories"), s("skWarehouses", "/warehouses"), s("skSuppliers", "/suppliers"), s("skPurchaseOrders", "/po"), s("skPurchasing", "/purchase-orders"), s("skTransferOrders", "/transfer-orders"), s("skTransfers", "/transfers"), s("skProduction", "/production"), s("skInventoryCount", "/inventory-count"), s("skQtyAdj", "/quantity-adjustments"), s("skCostAdj", "/cost-adjustments"), s("skSpotCheck", "/spot-check"), s("skOrderTx", "/order-transactions"), s("skCountSheets", "/count-sheets")] },
  { icon: RiGlobalLine, key: "skWebOrdering", subItems: [s("skWebSettings", "/online-ordering"), s("skDeliveryZones", "/delivery-zones"), s("skDeliveryCharges", "/delivery-charges")] },
  { icon: RiPriceTag3Line, key: "skMarketing", subItems: [s("skDiscounts", "/discounts"), s("skLoyalty", "/loyalty"), s("skGiftCards", "/gift-cards"), s("skPromotions", "/promotions"), s("skCoupons", "/coupons")] },
];
const businessItems: NavItem[] = [
  { icon: RiUserSettingsLine, key: "skEmployees", subItems: [s("skEmployeeList", "/users"), s("skRoles", "/roles"), s("skSchedule", "/schedule"), s("skTimeClock", "/time-clock"), s("skRequests", "/requests"), s("skPayroll", "/payroll"), s("skDocuments", "/documents"), s("skChats", "/team-chat"), s("skTasks", "/tasks"), s("skKnowledge", "/knowledge")] },
  { icon: RiSettings5Line, key: "skManage", subItems: [s("skBrands", "/brands"), s("skStores", "/branches"), s("skDevices", "/devices"), s("skTaxes", "/taxes"), s("skCurrency", "/currency"), s("skPaymentMethods", "/payment-methods"), s("skOrderSources", "/order-sources"), s("skCharges", "/charges"), s("skKitchenFlows", "/kitchen-flows"), s("skReasons", "/reasons"), s("skTags", "/tags"), s("skApplications", "/applications")] },
  { icon: RiApps2Line, key: "skMarketplace", path: "/marketplace" },
];

/** an icon for each page of a menu group (shown under the group in the sidebar) */
export const SUB_ICONS: Record<string, ComponentType<{ className?: string }>> = { skSalesReports: RiLineChartLine, skInventoryReports: RiArchiveLine, skBusinessReports: RiBriefcaseLine, skAnalysisReports: RiPieChartLine, skEmployeeReports: RiUserStarLine, skDiscounts: RiDiscountPercentLine, skLoyalty: RiMedalLine, skGiftCards: RiGift2Line, skPromotions: RiMegaphoneLine, skCoupons: RiCoupon3Line, skItems: RiRestaurantLine, skCategories: RiFolderLine, skModifiers: RiListCheck3, skModifierOptions: RiListUnordered, skVariants: RiShapesLine, skCombos: RiStackLine, skAllergens: RiLeafLine, skInvItems: RiBox3Line, skInvCategories: RiFolderLine, skWarehouses: RiBuilding2Line, skSuppliers: RiTruckLine, skPurchaseOrders: RiFileList3Line, skPurchasing: RiShoppingCart2Line, skTransferOrders: RiFileTransferLine, skTransfers: RiArrowLeftRightLine, skProduction: RiToolsLine, skInventoryCount: RiCalculatorLine, skQtyAdj: RiIncreaseDecreaseLine, skCostAdj: RiExchangeDollarLine, skSpotCheck: RiSearchEyeLine, skOrderTx: RiReceiptLine, skCountSheets: RiClipboardLine, skWebSettings: RiSettings3Line, skDeliveryZones: RiMapPin2Line, skDeliveryCharges: RiMoneyDollarCircleLine, skEmployeeList: RiTeamLine, skRoles: RiShieldUserLine, skSchedule: RiCalendarScheduleLine, skTimeClock: RiTimeLine, skRequests: RiInboxLine, skPayroll: RiHandCoinLine, skDocuments: RiFileTextLine, skChats: RiChat3Line, skTasks: RiTaskLine, skKnowledge: RiBookLine, skApplications: RiUserAddLine, skBrands: RiPriceTagLine, skStores: RiStore2Line, skDevices: RiDeviceLine, skTaxes: RiGovernmentLine, skTaxGroups: RiFoldersLine, skCurrency: RiCoinsLine, skPaymentMethods: RiBankCardLine, skOrderSources: RiGitBranchLine, skCharges: RiAddBoxLine, skKitchenFlows: RiFlowChart, skReasons: RiQuestionAnswerLine, skTags: RiPriceTag3Line };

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
