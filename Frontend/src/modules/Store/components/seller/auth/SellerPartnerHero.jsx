import { brandLogoOnLight } from "@/config/brandMark"
import { ShopfrontScene } from "@/shared/brand/Scenes"
import { useCompanyName } from "@store/hooks/useCompanyName"

/** Side panel of the seller onboarding steps. */
export default function SellerPartnerHero({ compact = false }) {
  const companyName = useCompanyName()
  return (
    <div className={`flex h-full w-full flex-col overflow-hidden bg-[#29AD81] ${compact ? "p-6 xl:p-8" : "p-8 xl:p-10"}`}>
      <span className="self-start rounded-2xl bg-white px-4 py-2">
        <img src={brandLogoOnLight()} alt={companyName} className="h-[60px] w-auto max-w-[220px] object-contain" />
      </span>
      <h1 className="mt-8 font-app-display text-[36px] font-extrabold leading-[1.05] text-app-ink xl:text-[44px]">Set up shop.</h1>
      <p className="mt-2 text-[17px] font-medium text-app-ink">Fill in each step. You can edit most of it later.</p>
      <ShopfrontScene className="az-scene mt-8 w-full max-w-[320px]" />
    </div>
  )
}
