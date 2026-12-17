import { CallToAction } from "@/portal/solar/src/components/ui/CallToAction"
import FeatureDivider from "@/portal/solar/src/components/ui/FeatureDivider"
import Features from "@/portal/solar/src/components/ui/Features"
import { Hero } from "@/portal/solar/src/components/ui/Hero"
import { Map } from "@/portal/solar/src/components/ui/Map/Map"
import { SolarAnalytics } from "@/portal/solar/src/components/ui/SolarAnalytics"
import Testimonial from "@/portal/solar/src/components/ui/Testimonial"

export default function Home() {
  return (
    <main className="relative mx-auto flex flex-col">
      <div className="pt-56">
        <Hero />
      </div>
      <div className="mt-52 px-4 xl:px-0">
        <Features />
      </div>
      <div className="mt-32 px-4 xl:px-0">
        <Testimonial />
      </div>
      <FeatureDivider className="my-16 max-w-6xl" />
      <div className="px-4 xl:px-0">
        <Map />
      </div>
      <FeatureDivider className="my-16 max-w-6xl" />
      <div className="mt-12 mb-40 px-4 xl:px-0">
        <SolarAnalytics />
      </div>
      <div className="mt-10 mb-40 px-4 xl:px-0">
        <CallToAction />
      </div>
    </main>
  )
}
