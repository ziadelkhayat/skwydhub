import Footer from "@/portal/database/src/components/ui/Footer"
import { Navigation } from "@/portal/database/src/components/ui/Navbar"
import { ThemeProvider } from "next-themes"
import { Inter } from "@/portal/shim/font"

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
      <div data-portal="database"
        className={`${inter.className} min-h-screen scroll-auto antialiased selection:bg-indigo-100 selection:text-indigo-700 dark:bg-gray-950`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          disableTransitionOnChange
        >
          <Navigation />
          {children}
          <Footer />
        </ThemeProvider>
      </div>
    </>
  )
}
