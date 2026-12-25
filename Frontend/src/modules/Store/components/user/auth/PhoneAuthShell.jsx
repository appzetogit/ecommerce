import { useNavigate } from "react-router-dom"
import { ArrowLeft } from "lucide-react"
import { brandLogoOnDark, brandLogoOnLight } from "@/config/brandMark"
import { APP_CONFIG } from "@/config/constants"

/**
 * Every phone-number sign-in (customer, seller, rider): the form sits on the
 * screen of the logo's phone. From lg a coloured side carries the headline and
 * a scene; below that the phone fills the display and the side becomes its top.
 */
const TONES = {
  teal: { side: "bg-app-teal", body: "lg:bg-[#29AD81]", ink: "text-app-ink", logo: brandLogoOnLight },
  green: { side: "bg-[#29AD81]", body: "lg:bg-app-teal", ink: "text-app-ink", logo: brandLogoOnLight },
  ink: { side: "bg-app-primary-darker", body: "lg:bg-[#29AD81]", ink: "text-white", logo: brandLogoOnDark },
}

export default function PhoneAuthShell({ tone = "teal", headline, blurb, Scene, title, subtitle, onBack, footer, bottomInset = 0, children }) {
  const navigate = useNavigate()
  const back = onBack || (() => (window.history.length > 1 ? navigate(-1) : navigate("/")))
  const t = TONES[tone] || TONES.teal
  const sceneLine = tone === "ink" ? "#FFFFFF" : undefined

  return (
    <div className={`relative flex min-h-[100dvh] flex-col font-app text-app-ink lg:grid lg:grid-cols-[1.1fr_1fr] ${t.side}`}>
      <button
        type="button"
        onClick={back}
        aria-label="Back"
        className="absolute left-3 top-[max(12px,env(safe-area-inset-top))] z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white text-app-ink active:scale-95 lg:left-6 lg:top-6"
      >
        <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
      </button>

      <div className={`relative flex flex-col items-center px-6 pb-9 pt-5 text-center lg:justify-center lg:px-14 lg:py-10 lg:text-left xl:px-20 ${t.ink}`}>
        <div className="flex w-full max-w-[560px] flex-col items-center lg:items-start">
          <span className="rounded-2xl bg-white px-3 py-1.5 lg:px-4 lg:py-2">
            <img src={brandLogoOnLight()} alt={APP_CONFIG.NAME} className="h-[52px] w-auto max-w-[180px] object-contain lg:h-[76px] lg:max-w-[260px]" />
          </span>
          <p className="mt-6 hidden font-app-display text-[52px] font-extrabold leading-[1.03] lg:block xl:text-[62px]">{headline}</p>
          {blurb ? <p className="mt-3 hidden max-w-[42ch] text-[18px] font-medium lg:block">{blurb}</p> : null}
          {Scene ? <Scene line={sceneLine} moving className="az-scene mt-3 h-[84px] w-auto lg:mt-8 lg:h-[230px]" /> : null}
        </div>
      </div>

      <div className="flex flex-1 lg:items-center lg:justify-center lg:bg-white lg:p-8">
        {/* The phone: a frame only where there is room for one. */}
        <div className={`relative flex w-full flex-1 flex-col rounded-t-[32px] bg-white lg:max-w-[430px] lg:flex-none lg:rounded-[44px] lg:px-3 lg:pb-14 lg:pt-11 ${t.body}`}>
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 hidden translate-x-[7px] translate-y-[-7px] rounded-[44px] border-[3px] border-app-ink lg:block" />
          <span aria-hidden="true" className="absolute left-1/2 top-5 hidden h-1.5 w-16 -translate-x-1/2 rounded-full bg-app-pop lg:block" />
          <span aria-hidden="true" className="absolute bottom-4 left-1/2 hidden h-6 w-6 -translate-x-1/2 rounded-full bg-app-pop lg:block" />
          <div
            className="relative flex w-full flex-1 flex-col px-6 pb-[max(20px,env(safe-area-inset-bottom))] pt-7 max-lg:mx-auto max-lg:max-w-md lg:min-h-[520px] lg:rounded-[10px] lg:bg-white lg:pt-9"
            style={bottomInset ? { paddingBottom: bottomInset + 20 } : undefined}
          >
            <div className="text-center">
              {title ? <h1 className="font-app-display text-[30px] font-extrabold leading-[1.1] text-app-ink">{title}</h1> : null}
              {subtitle ? <p className="mx-auto mt-1.5 max-w-[36ch] text-[15.5px] leading-snug text-app-muted">{subtitle}</p> : null}
            </div>
            <div className="mt-6 flex flex-1 flex-col">{children}</div>
            {footer ? <div className="mt-6 text-center text-[14px] text-app-muted">{footer}</div> : null}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Yellow main action and white second action, both with the logo's offset outline. */
export const primaryBtn = "az-btn az-btn-pop w-full disabled:cursor-not-allowed disabled:opacity-55"
export const secondaryBtn = "az-btn az-btn-plain w-full disabled:cursor-not-allowed disabled:opacity-55"

export const phoneBox =
  "flex h-[58px] items-center overflow-hidden rounded-[18px] border-2 border-app-primary bg-white focus-within:ring-4 focus-within:ring-app-teal/25"
export const fieldBox =
  "flex h-[58px] items-center overflow-hidden rounded-[18px] border-2 border-app-line bg-white focus-within:border-app-primary focus-within:ring-4 focus-within:ring-app-teal/25"
export const errorLine = "flex items-center justify-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-[14px] font-semibold text-red-700"
