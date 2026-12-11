// The pages of the open menu group (Catalog, Inventory, Reports…) as Tremor line tabs on top of the page (links, same look as Tabs variant="line").
import { TAB_SCROLL } from "@/skwyd/ui/Section";
import { RiAddBoxLine, RiArchiveLine, RiArrowLeftRightLine, RiBankCardLine, RiBookLine, RiBox3Line, RiBriefcaseLine, RiBuilding2Line, RiCalculatorLine, RiCalendarScheduleLine, RiChat3Line, RiClipboardLine, RiCoinsLine, RiCoupon3Line, RiDeviceLine, RiDiscountPercentLine, RiExchangeDollarLine, RiFileList3Line, RiFileTextLine, RiFileTransferLine, RiFlowChart, RiFolderLine, RiFoldersLine, RiGift2Line, RiGitBranchLine, RiGovernmentLine, RiHandCoinLine, RiInboxLine, RiIncreaseDecreaseLine, RiLeafLine, RiLineChartLine, RiListCheck3, RiListUnordered, RiMapPin2Line, RiMedalLine, RiMegaphoneLine, RiMoneyDollarCircleLine, RiPieChartLine, RiPriceTag3Line, RiPriceTagLine, RiQuestionAnswerLine, RiReceiptLine, RiRestaurantLine, RiSearchEyeLine, RiSettings3Line, RiShapesLine, RiShieldUserLine, RiShoppingCart2Line, RiStackLine, RiStore2Line, RiTaskLine, RiTeamLine, RiTimeLine, RiToolsLine, RiTruckLine, RiUserAddLine, RiUserStarLine } from "@remixicon/react";
import { Link, useLocation } from "react-router";
import { useEffect, useRef } from "react";
import { TabNavigation, TabNavigationLink } from "@/components/tremor/TabNavigation";
import { useAccess } from "@/lib/access";
import { LABELS, groupOf } from "./nav-data";

/** an icon for each tab */
const ICONS: Record<string, React.ComponentType<{ className?: string }>> = { skSalesReports: RiLineChartLine, skInventoryReports: RiArchiveLine, skBusinessReports: RiBriefcaseLine, skAnalysisReports: RiPieChartLine, skEmployeeReports: RiUserStarLine, skDiscounts: RiDiscountPercentLine, skLoyalty: RiMedalLine, skGiftCards: RiGift2Line, skPromotions: RiMegaphoneLine, skCoupons: RiCoupon3Line, skItems: RiRestaurantLine, skCategories: RiFolderLine, skModifiers: RiListCheck3, skModifierOptions: RiListUnordered, skVariants: RiShapesLine, skCombos: RiStackLine, skAllergens: RiLeafLine, skInvItems: RiBox3Line, skInvCategories: RiFolderLine, skWarehouses: RiBuilding2Line, skSuppliers: RiTruckLine, skPurchaseOrders: RiFileList3Line, skPurchasing: RiShoppingCart2Line, skTransferOrders: RiFileTransferLine, skTransfers: RiArrowLeftRightLine, skProduction: RiToolsLine, skInventoryCount: RiCalculatorLine, skQtyAdj: RiIncreaseDecreaseLine, skCostAdj: RiExchangeDollarLine, skSpotCheck: RiSearchEyeLine, skOrderTx: RiReceiptLine, skCountSheets: RiClipboardLine, skWebSettings: RiSettings3Line, skDeliveryZones: RiMapPin2Line, skDeliveryCharges: RiMoneyDollarCircleLine, skEmployeeList: RiTeamLine, skRoles: RiShieldUserLine, skSchedule: RiCalendarScheduleLine, skTimeClock: RiTimeLine, skRequests: RiInboxLine, skPayroll: RiHandCoinLine, skDocuments: RiFileTextLine, skChats: RiChat3Line, skTasks: RiTaskLine, skKnowledge: RiBookLine, skApplications: RiUserAddLine, skBrands: RiPriceTagLine, skStores: RiStore2Line, skDevices: RiDeviceLine, skTaxes: RiGovernmentLine, skTaxGroups: RiFoldersLine, skCurrency: RiCoinsLine, skPaymentMethods: RiBankCardLine, skOrderSources: RiGitBranchLine, skCharges: RiAddBoxLine, skKitchenFlows: RiFlowChart, skReasons: RiQuestionAnswerLine, skTags: RiPriceTag3Line };


export function GroupTabs() {
  const { pathname } = useLocation(), { canOpen } = useAccess();
  const g = groupOf(pathname);
  const subs = g ? g.subItems!.filter(x => canOpen(x.path)) : [];
  // on a phone the row scrolls sideways: bring the open page's tab into view
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [pathname]);
  if (!g) return null;
  const isOn = (x: { path: string }) => pathname === x.path || pathname.startsWith(x.path + "/");
  const tab = (x: { key: string; path: string }) => { const Icon = ICONS[x.key]; return <>{Icon && <Icon className="size-4 shrink-0" aria-hidden="true" />}{LABELS[x.key]}</>; };
  return (
    <div ref={box} className="relative mb-6">
      {/* the open page's name as the page title, large, above the group's tabs (as on pages without tabs) */}
      {(() => { const on = subs.find(isOn); return on ? <h1 className="mb-4 text-lg font-semibold break-words text-gray-900 sm:text-xl dark:text-gray-50">{LABELS[on.key]}</h1> : null; })()}
      {/* Tremor's TabNavigation: one row of line tabs that scrolls sideways when it doesn't fit; icon and label spaced as in Tremor's example */}
      <TabNavigation aria-label={LABELS[g.key]} className={TAB_SCROLL}>
        {subs.map(x => <TabNavigationLink key={x.path} asChild active={isOn(x)} className="inline-flex gap-2"><Link to={x.path} aria-current={isOn(x) ? "page" : undefined}>{tab(x)}</Link></TabNavigationLink>)}
      </TabNavigation>
    </div>
  );
}
