// Tremor's six templates with their sample content (/templates), kept for reference
import { RiArrowRightUpLine, RiBarChartBoxLine, RiDashboardLine, RiGlobalLine, RiLineChartLine, RiRocketLine, RiTaskLine } from "@remixicon/react";
import { Link } from "react-router";
import { Card } from "./dashboard/src/components/Card";
import { Badge } from "./dashboard/src/components/Badge";

const AREAS = [
  { to: "/dashboard", icon: RiDashboardLine, name: "Dashboard", tpl: "Dashboard", desc: "Usage overview, details table and settings (general, billing, users)." },
  { to: "/insights", icon: RiBarChartBoxLine, name: "Insights", tpl: "Insights", desc: "Reports and transactions with filters, audit log, billing, users, sign-in and onboarding." },
  { to: "/overview", icon: RiLineChartLine, name: "Analytics", tpl: "Overview", desc: "Support, retention, workflow and agents dashboards." },
  { to: "/planner", icon: RiTaskLine, name: "Planner", tpl: "Planner", desc: "Quotes overview, monitoring and audits." },
  { to: "/site", icon: RiGlobalLine, name: "Website", tpl: "Database", desc: "Marketing site: home, about, pricing and changelog." },
  { to: "/solar", icon: RiRocketLine, name: "Landing page", tpl: "Solar", desc: "A one-page product landing site." },
];

export default function Home() {
  return (
    <div className="font-inter min-h-screen bg-gray-50 antialiased dark:bg-gray-950">
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-50">Tremor templates</h1>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-500">Tremor's six templates with their sample content, kept for reference. <Link to="/" className="font-medium text-blue-600 hover:underline dark:text-blue-400">Back to Skwyd Hub</Link></p>
        <ul role="list" className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {AREAS.map(a => (
            <li key={a.to}>
              <Card className="group relative h-full transition hover:bg-gray-50 dark:hover:bg-gray-900">
                <div className="flex items-center justify-between">
                  <span className="flex size-10 items-center justify-center rounded-md border border-gray-200 text-gray-700 dark:border-gray-800 dark:text-gray-300"><a.icon className="size-5" aria-hidden="true" /></span>
                  <Badge variant="neutral">{a.tpl}</Badge>
                </div>
                <h2 className="mt-4 text-sm font-semibold text-gray-900 dark:text-gray-50">
                  <Link to={a.to} className="focus:outline-hidden"><span className="absolute inset-0" aria-hidden="true" />{a.name}</Link>
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-500">{a.desc}</p>
                <RiArrowRightUpLine className="absolute end-4 bottom-4 size-4 text-gray-400 group-hover:text-gray-600 dark:text-gray-600 dark:group-hover:text-gray-400" aria-hidden="true" />
              </Card>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
