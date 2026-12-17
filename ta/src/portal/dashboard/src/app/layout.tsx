import { ThemeProvider } from "next-themes"
import { Inter } from "@/portal/shim/font"

import { Sidebar } from "@/portal/dashboard/src/components/ui/navigation/Sidebar"

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <>
      <div data-portal="dashboard"
        className={`${inter.className} overflow-y-scroll scroll-auto antialiased selection:bg-indigo-100 selection:text-indigo-700 dark:bg-gray-950`}
        
      >
        <div className="mx-auto max-w-(--breakpoint-2xl)">
          <ThemeProvider defaultTheme="system" attribute="class">
            <Sidebar />
            <main className="lg:pl-72">{children}</main>
          </ThemeProvider>
        </div>
      </div>
    </>
  )
}
