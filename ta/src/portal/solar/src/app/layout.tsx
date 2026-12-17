import { GeistSans } from "@/portal/shim/font"

import Footer from "@/portal/solar/src/components/ui/Footer"
import { NavBar } from "@/portal/solar/src/components/ui/Navbar"

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <>
      <div data-portal="solar"
        className={`${GeistSans.className} min-h-screen overflow-x-hidden scroll-auto bg-gray-50 antialiased selection:bg-orange-100 selection:text-orange-600`}
      >
        <NavBar />
        {children}
        <Footer />
      </div>
    </>
  )
}
