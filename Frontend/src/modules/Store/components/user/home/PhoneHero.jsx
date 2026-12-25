import { useMemo } from "react"
import { Link } from "react-router-dom"
import { ArrowRight, Zap } from "lucide-react"
import { useStoreMode } from "@store/context/StoreModeContext"
import { useDeliveryLocation } from "@store/context/DeliveryLocationContext"
import { productImage, productPrice, rupees } from "./homeCatalogue"

/**
 * The first screen: the logo's phone with real products popping out of it, as
 * the A does in the logo. Products come from the catalogue on the page; until
 * there are some, the phone shows the logo's own A. CSS animation only, resting
 * in the final position, so nothing depends on the motion running.
 */

// Where each card rests around the phone.
const SPOTS = [
  "left-[1%] top-[12%] -rotate-6",
  "right-[0%] top-[5%] rotate-6",
  "left-[5%] bottom-[7%] rotate-3",
  "right-[2%] bottom-[14%] -rotate-3",
]

function PopCard({ product, spot, delay, storePath }) {
  const price = productPrice(product)
  return (
    <Link
      to={storePath(`/product/${product._id}`)}
      aria-label={`${product.name}${price ? `, ${rupees(price)}` : ""}`}
      className={`absolute z-10 block w-[31%] max-w-[150px] ${spot} rounded-[18px] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-app-ink`}
    >
      <span className="az-pop az-off block rounded-[18px] bg-white p-1.5" style={{ animationDelay: `${delay}ms` }}>
        <img src={productImage(product)} alt="" decoding="async" className="aspect-[4/5] w-full rounded-[13px] bg-app-alt object-cover object-top" />
        {price ? <span className="block pt-1 text-center font-app-display text-[14px] font-bold leading-tight text-app-ink lg:text-[17px]">{rupees(price)}</span> : null}
      </span>
    </Link>
  )
}

export default function PhoneHero({ products = [] }) {
  const { storePath, isQuick } = useStoreMode()
  const { setCommerceMode } = useDeliveryLocation()

  // One product per category first, so the four cards show the range.
  const picks = useMemo(() => {
    const withPhoto = products.filter((p) => p?._id && productImage(p))
    const seen = new Set()
    const first = withPhoto.filter((p) => {
      const key = String(p.categoryId || p.categoryName || p._id)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    return [...first, ...withPhoto.filter((p) => !first.includes(p))].slice(0, 4)
  }, [products])

  return (
    <section aria-labelledby="az-hero-title" className="relative overflow-hidden bg-app-teal font-app lg:rounded-[36px]">
      <div className="grid grid-cols-1 items-center gap-2 px-4 pb-0 pt-7 lg:grid-cols-[1.05fr_1fr] lg:gap-6 lg:px-14 lg:pt-0">
        <div className="text-center lg:py-12 lg:text-left">
          <h1 id="az-hero-title" className="font-app-display text-[clamp(32px,10vw,38px)] font-extrabold leading-[1.02] text-app-ink lg:text-[62px] xl:text-[70px]">
            {isQuick ? "Need it now? Tap, pop, done." : "The shops near you, inside one phone."}
          </h1>
          <p className="mx-auto mt-3 max-w-[34ch] text-[16px] font-medium leading-snug text-app-ink lg:mx-0 lg:mt-4 lg:max-w-[40ch] lg:text-[19px]">
            {isQuick
              ? "A nearby rider brings it from a store in your area."
              : "Browse real stores, pay once, and follow every order to your door."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3 [&>*]:whitespace-nowrap max-lg:[&>*]:gap-1.5 max-lg:[&>*]:px-3 max-lg:[&>*]:text-[16px] lg:mt-7 lg:justify-start">
            <Link to={storePath("/categories")} className="az-btn az-btn-pop">
              Start shopping <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
            <button type="button" onClick={() => setCommerceMode(isQuick ? "standard" : "quick")} className="az-btn az-btn-plain">
              {isQuick ? null : <Zap className="h-5 w-5" fill="currentColor" aria-hidden="true" />}
              {isQuick ? "Go to Shop" : "Try Quick"}
            </button>
          </div>
        </div>

        <div className="relative mx-auto h-[330px] w-full max-w-[420px] lg:h-[470px] lg:max-w-[560px]">
          <div className="az-phone-in absolute left-1/2 top-3 w-[172px] -translate-x-1/2 lg:top-7 lg:w-[250px]">
            <img src="/brand/phone.svg" alt="" className="block w-full" />
            <img src="/brand/letter-a.svg" alt="" className="az-hop absolute inset-0 w-full" />
          </div>
          {picks.map((p, i) => (
            <PopCard key={p._id} product={p} spot={SPOTS[i]} delay={180 + i * 90} storePath={storePath} />
          ))}
        </div>
      </div>
    </section>
  )
}
