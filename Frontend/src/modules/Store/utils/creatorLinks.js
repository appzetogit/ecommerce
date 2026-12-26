import apiClient from "@/services/api/axios"
import { isModuleAuthenticated } from "./auth"

/**
 * A creator's link (/product/<id>?ref=<handle>) credits them if the shopper
 * buys. Taps made signed out are kept in the browser and sent after sign-in,
 * which has to happen before an order.
 */
const KEY = "creatorTaps"
const WEEK = 7 * 24 * 60 * 60 * 1000

const read = () => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]")
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}
const write = (list) => {
  try {
    list.length ? localStorage.setItem(KEY, JSON.stringify(list)) : localStorage.removeItem(KEY)
  } catch { /* private browsing: the tap is simply not credited */ }
}

export async function sendCreatorTaps() {
  const taps = read()
  if (!taps.length || !isModuleAuthenticated("user")) return
  write([])
  for (const { at, ...tap } of taps) {
    if (Date.now() - at > WEEK) continue
    await apiClient.post("/creators/clicks", tap, { contextModule: "user" }).catch(() => {})
  }
}

export function recordCreatorTap(productId, handle) {
  if (!/^[a-f0-9]{24}$/i.test(productId || "") || !handle) return
  write([...read(), { handle, productId, at: Date.now() }].slice(-20))
  sendCreatorTaps()
}

if (typeof window !== "undefined") window.addEventListener("userAuthChanged", sendCreatorTaps)
