import { brandLogoOnDark } from "@/config/brandMark"
import { ConsoleScene } from "@/shared/brand/Scenes"
import { useCompanyName } from "@store/hooks/useCompanyName"

/** Left side of the admin sign-in and password reset screens. */
export default function AdminAuthHero() {
  const companyName = useCompanyName()
  return (
    <div className="flex h-full w-full flex-col justify-between overflow-hidden bg-app-primary-darker p-8 xl:p-12">
      <img src={brandLogoOnDark()} alt={companyName} className="h-[84px] w-auto max-w-[260px] self-start object-contain" />
      <div>
        <ConsoleScene line="#FFFFFF" className="az-scene h-[min(34vh,280px)] w-auto" />
        <h1 className="mt-6 font-app-display text-[44px] font-extrabold leading-[1.05] text-white xl:text-[54px]">The desk behind every order.</h1>
        <p className="mt-2 max-w-[46ch] text-[17px] text-[#CFE5E3]">Sellers, catalogue, orders, riders, payouts and rewards for Shop and Quick.</p>
      </div>
      <p className="text-[13px] text-[#8FBDB9]">&copy; {new Date().getFullYear()} {companyName}</p>
    </div>
  )
}
