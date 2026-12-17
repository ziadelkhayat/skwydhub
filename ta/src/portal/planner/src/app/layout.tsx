import { SidebarProvider, SidebarTrigger } from "@/portal/planner/src/components/Sidebar"
import { AppSidebar } from "@/portal/planner/src/components/ui/navigation/AppSidebar"
import { Breadcrumbs } from "@/portal/planner/src/components/ui/navigation/Breadcrumbs"
import { ThemeProvider } from "next-themes"
import localFont from "@/portal/shim/font"

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
})
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
})

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const defaultOpen = document.cookie.split("; ").includes("sidebar:state=true")

  return (
    <>
      <div data-portal="planner"
        className={`${geistSans.variable} ${geistMono.variable} bg-white-50 h-full antialiased dark:bg-gray-950`}
      >
        <ThemeProvider
          defaultTheme="system"
          disableTransitionOnChange
          attribute="class"
        >
          <SidebarProvider defaultOpen={defaultOpen}>
            <AppSidebar />
            <div className="w-full">
              <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-950">
                <SidebarTrigger className="-ml-1" />
                <div className="mr-2 h-4 w-px bg-gray-200 dark:bg-gray-800" />
                <Breadcrumbs />
              </header>
              <main>{children}</main>
            </div>
          </SidebarProvider>
        </ThemeProvider>
      </div>
    </>
  )
}
