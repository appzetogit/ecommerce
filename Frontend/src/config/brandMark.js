import { APP_CONFIG } from "./constants"

// Absolute, so `img.src !== brandMark` checks in onError handlers compare like
// with like, and printed invoices opened in a blank window still find the file.
const asset = (path) => (typeof window !== "undefined" ? new URL(path, window.location.origin).href : path)

/** The bundled logos: full colour for light surfaces, white lettering for dark ones. */
export const BRAND_LOGO_ON_LIGHT = "/brand/logo.svg"
export const BRAND_LOGO_COMPACT = "/brand/logo-compact.svg"
export const BRAND_LOGO_ON_DARK = "/brand/logo-on-dark.svg"
export const BRAND_ICON = "/brand/icon.svg"

const escapeXml = (s) =>
  String(s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c]))

/**
 * A company name drawn as an image, for pages that know a name that is not the
 * configured brand. The configured brand has a real logo, so it gets that.
 */
export const brandMarkUrl = (name = APP_CONFIG.NAME) => {
  if (!name || name === APP_CONFIG.NAME) return asset(BRAND_LOGO_ON_LIGHT)
  const text = escapeXml(name)
  const width = Math.max(120, text.length * 22)
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="48" viewBox="0 0 ${width} 48">` +
    `<text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" ` +
    `font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="30" font-weight="700" fill="#032A27">${text}</text>` +
    `</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Fallback wherever a logo is expected and none is uploaded in Business Settings. */
const brandMark = brandMarkUrl()

export default brandMark

// Same key as @store/utils/businessSettings (kept local to avoid a config -> module import).
const SETTINGS_KEY_CANDIDATES = ["store_business_settings"]

const cachedLogoUrl = () => {
  try {
    for (const key of SETTINGS_KEY_CANDIDATES) {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const url = JSON.parse(raw)?.logo?.url
      if (url) return url
    }
  } catch {
    /* no storage */
  }
  return ""
}

/**
 * Logo for dark surfaces: the Business Settings logo when one is uploaded, else
 * the bundled one. Pass settings when you already have them; otherwise the
 * cached settings are read.
 */
export const brandLogoOnDark = (settings) => settings?.logo?.url || (settings ? "" : cachedLogoUrl()) || BRAND_LOGO_ON_DARK

/** The same for light surfaces. */
export const brandLogoOnLight = (settings) => settings?.logo?.url || (settings ? "" : cachedLogoUrl()) || BRAND_LOGO_ON_LIGHT
