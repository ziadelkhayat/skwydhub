import CodeExample from "@/portal/database/src/components/ui/CodeExample"
import Cta from "@/portal/database/src/components/ui/Cta"
import Features from "@/portal/database/src/components/ui/Features"
import { GlobalDatabase } from "@/portal/database/src/components/ui/GlobalDatabase"
import Hero from "@/portal/database/src/components/ui/Hero"
import LogoCloud from "@/portal/database/src/components/ui/LogoCloud"

export default function Home() {
  return (
    <main className="flex flex-col overflow-hidden">
      <Hero />
      <LogoCloud />
      <GlobalDatabase />
      <CodeExample />
      <Features />
      <Cta />
    </main>
  )
}
