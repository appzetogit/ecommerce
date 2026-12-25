import { Link } from "react-router-dom"
import { ArrowRight, Check } from "lucide-react"
import { useStoreMode } from "@store/context/StoreModeContext"
import { useDeliveryLocation } from "@store/context/DeliveryLocationContext"
import { ParcelScene, RiderScene, ShopfrontScene } from "@/shared/brand/Scenes"
import AppSectionHeading from "./AppSectionHeading"

/** The two live services, each with what it really does and a button that opens it. */
export function WaysToShop() {
  const { isQuick } = useStoreMode()
  const { setCommerceMode } = useDeliveryLocation()
  const open = (mode) => {
    setCommerceMode(mode)
    window.scrollTo({ top: 0, behavior: "auto" })
  }
  const ways = [
    {
      key: "standard", name: "Shop", current: !isQuick, Scene: ParcelScene, tone: "bg-app-mist",
      line: "The full range, sent by courier.",
      facts: ["Buy from several stores in one checkout", "Track each parcel", "Ask for a return from your orders"],
    },
    {
      key: "quick", name: "Quick", current: isQuick, Scene: RiderScene, tone: "bg-[#D5F0E5]",
      line: "What nearby stores have, brought by a rider.",
      facts: ["Shows only stores that reach you", "Watch the rider on the map", "Its own bag, separate from Shop"],
    },
  ]
  return (
    <section aria-label="Two ways to shop" className="font-app">
      <AppSectionHeading title="Two ways to shop" />
      <div className="grid gap-4 px-4 lg:grid-cols-[1.15fr_1fr] lg:gap-6 lg:px-0">
        {ways.map(({ key, name, current, Scene, tone, line, facts }) => (
          <article key={key} className={`group flex flex-col items-center gap-4 rounded-[28px] p-6 text-center sm:flex-row sm:text-left lg:p-8 ${tone}`}>
            <div className="flex-1">
              <h3 className="font-app-display text-[30px] font-extrabold leading-none text-app-ink lg:text-[40px]">{name}</h3>
              <p className="mt-1.5 text-[16px] font-semibold text-app-ink lg:text-[18px]">{line}</p>
              <ul className="mt-3 inline-block space-y-1.5 text-left text-[15px] text-app-ink">
                {facts.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 h-[18px] w-[18px] shrink-0 text-app-primary" strokeWidth={3} aria-hidden="true" /> {f}
                  </li>
                ))}
              </ul>
              <div className="mt-5">
                {current ? (
                  <Link to={key === "quick" ? "/quick/categories" : "/categories"} className="az-btn az-btn-pop">
                    Browse {name} <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </Link>
                ) : (
                  <button type="button" onClick={() => open(key)} className="az-btn az-btn-plain">
                    Open {name} <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
            <Scene className="az-scene order-first w-[170px] shrink-0 sm:order-none lg:w-[210px]" />
          </article>
        ))}
      </div>
    </section>
  )
}

/** Ways to earn: open a store, or ride. Both lead to the real sign-up pages. */
export function EarnWithUs({ brandName }) {
  return (
    <section aria-label="Sell or deliver" className="px-4 font-app lg:px-0">
      <div className="grid items-center gap-6 overflow-hidden rounded-[28px] bg-app-primary-darker p-6 text-center lg:grid-cols-[1fr_320px] lg:rounded-[36px] lg:px-14 lg:py-10 lg:text-left">
        <div>
          <h2 className="font-app-display text-[30px] font-extrabold leading-[1.08] text-white lg:text-[44px]">Got a shop? Put it in the phone.</h2>
          <p className="mx-auto mt-2 max-w-[48ch] text-[16px] text-[#CFE5E3] lg:mx-0 lg:text-[18px]">
            Add your products, choose Shop, Quick or both, and take orders on {brandName}.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3 lg:justify-start">
            <Link to="/seller/signup" className="az-btn az-btn-pop">Open your store</Link>
            <Link to="/food/delivery/login" className="az-btn az-btn-ghost">Ride with us</Link>
          </div>
        </div>
        <ShopfrontScene line="#FFFFFF" className="az-scene mx-auto w-[220px] lg:w-full" />
      </div>
    </section>
  )
}
