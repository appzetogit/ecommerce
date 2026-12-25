export const SELLER_BRAND = "#00A6A6"
export const SELLER_BRAND_RGB = "0,166,166"
export const SELLER_BRAND_INK = "#007373"
export const SELLER_BRAND_HOVER = "#008C8C"

export const ONBOARDING_FONT =
  "'Mukta', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"

export const ONBOARDING_STEPS = [
  { id: 1, title: "Seller Info", subtitle: "Name, owner & location" },
  { id: 2, title: "Photos & Hours", subtitle: "Store photos & timings" },
  { id: 3, title: "Legal Documents", subtitle: "PAN, GST & bank" },
]

export const ONBOARDING_SECTION =
  "rounded-2xl border border-app-line bg-white shadow-[0_2px_16px_rgba(15,23,42,0.06)]"

export const ONBOARDING_SECTION_INNER = "p-5 sm:p-6 lg:p-7 space-y-5"

export const ONBOARDING_SECTION_FULL =
  "rounded-2xl border border-app-line bg-white shadow-[0_2px_16px_rgba(15,23,42,0.06)] p-5 sm:p-6 lg:p-7 space-y-5"

export const ONBOARDING_SECTION_TITLE =
  "font-app-display text-lg sm:text-xl font-bold text-app-ink tracking-tight"

export const ONBOARDING_SECTION_DESC = "text-sm text-app-muted leading-relaxed"

export const ONBOARDING_LABEL = "text-sm font-medium text-app-ink"

export const ONBOARDING_HINT = "text-xs text-app-muted leading-relaxed mt-1.5"

export const ONBOARDING_INPUT =
  "mt-2 h-11 rounded-xl border border-app-line bg-white text-sm text-app-ink shadow-sm transition-all placeholder:text-app-muted focus-visible:ring-2 focus-visible:ring-wh-brand/20 focus-visible:border-wh-brand/50 disabled:cursor-not-allowed disabled:bg-app-tint disabled:text-app-muted"

export const ONBOARDING_TEXTAREA =
  "mt-2 min-h-[96px] rounded-xl border border-app-line bg-white text-sm text-app-ink shadow-sm transition-all placeholder:text-app-muted focus-visible:ring-2 focus-visible:ring-wh-brand/20 focus-visible:border-wh-brand/50 disabled:bg-app-tint"

export const ONBOARDING_CHIP_BASE =
  "px-4 py-2 text-sm font-medium rounded-xl border transition-all duration-200"

export const ONBOARDING_CHIP_ACTIVE =
  "bg-wh-brand text-white border-wh-brand shadow-sm shadow-wh-brand/20"

export const ONBOARDING_CHIP_INACTIVE =
  "bg-white text-app-ink border-app-line hover:border-app-primary/40 hover:bg-app-tint"

export const ONBOARDING_DAY_ACTIVE =
  "bg-wh-brand text-white border-wh-brand shadow-sm shadow-wh-brand/15"

export const ONBOARDING_DAY_INACTIVE =
  "bg-app-tint text-app-ink border-app-line hover:border-app-primary/40 hover:bg-white"

export const ONBOARDING_UPLOAD_BOX =
  "mt-2 rounded-xl border border-dashed border-app-primary/40 bg-app-tint px-4 py-4 transition-colors hover:border-wh-brand/40 hover:bg-wh-brand/5"

export const ONBOARDING_UPLOAD_BTN =
  "h-10 rounded-xl border-app-line text-sm font-medium text-app-ink hover:border-wh-brand/30 hover:bg-wh-brand/5 hover:text-wh-brand-ink"

export const ONBOARDING_INFO_BOX =
  "rounded-2xl border border-wh-brand/15 bg-wh-brand/5 p-5 sm:p-6"

export const ONBOARDING_PLAN_CARD =
  "flex h-full flex-col rounded-2xl border border-app-line bg-white p-5 shadow-sm transition-all hover:border-wh-brand/25 hover:shadow-md"

export const ONBOARDING_DOC_PREVIEW =
  "mt-3 relative w-full max-w-[160px] sm:max-w-[180px] lg:max-w-[200px] aspect-[4/3] rounded-xl overflow-hidden border border-app-line bg-app-tint shadow-sm"

export const chipClass = (active, disabled = false) =>
  `${ONBOARDING_CHIP_BASE} ${active ? ONBOARDING_CHIP_ACTIVE : ONBOARDING_CHIP_INACTIVE} ${
    disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
  }`
