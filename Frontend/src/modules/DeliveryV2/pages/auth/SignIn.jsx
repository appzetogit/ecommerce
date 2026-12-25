import { useState, useEffect, useRef } from "react"
import { useNavigate, Link } from "react-router-dom"
import { deliveryAPI } from "@store/api"
import { clearModuleAuth } from "@store/utils/auth"
import { Loader2, AlertCircle } from "lucide-react"
import PhoneAuthShell, { primaryBtn, phoneBox, errorLine } from "@store/components/user/auth/PhoneAuthShell"
import { RiderScene } from "@/shared/brand/Scenes"

const linkClass = "font-semibold text-app-primary underline-offset-2 hover:underline"

export default function DeliverySignIn() {
  const navigate = useNavigate()
  const phoneInputRef = useRef(null)
  const [formData, setFormData] = useState({
    phone: "",
    countryCode: "+91",
  })
  const [error, setError] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [keyboardInset, setKeyboardInset] = useState(0)

  useEffect(() => {
    const stored = sessionStorage.getItem("deliveryAuthData")
    if (stored) {
      try {
        const data = JSON.parse(stored)
        if (data.phone) {
          const phoneDigits = data.phone.replace("+91", "").trim()
          setFormData(prev => ({ ...prev, phone: phoneDigits }))
        }
      } catch (err) { }
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return undefined
    const updateKeyboardInset = () => {
      const viewport = window.visualViewport
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      setKeyboardInset(inset > 0 ? inset : 0)
    }
    updateKeyboardInset()
    window.visualViewport.addEventListener("resize", updateKeyboardInset)
    window.visualViewport.addEventListener("scroll", updateKeyboardInset)
    return () => {
      window.visualViewport.removeEventListener("resize", updateKeyboardInset)
      window.visualViewport.removeEventListener("scroll", updateKeyboardInset)
    }
  }, [])

  const validatePhone = (phone) => {
    if (!phone || phone.trim() === "") return "Phone number required"
    const digitsOnly = phone.replace(/\D/g, "")
    if (digitsOnly.length !== 10) return "Must be 10 digits"
    if (!["6", "7", "8", "9"].includes(digitsOnly[0])) return "Invalid number"
    return ""
  }

  const handleSendOTP = async () => {
    setError("")
    const phoneError = validatePhone(formData.phone)
    if (phoneError) {
      setError(phoneError)
      return
    }

    const fullPhone = `${formData.countryCode} ${formData.phone}`.trim()

    try {
      setIsSending(true)
      clearModuleAuth("delivery")
      await deliveryAPI.sendOTP(fullPhone, "login")
      sessionStorage.setItem("deliveryAuthData", JSON.stringify({
        method: "phone",
        phone: fullPhone,
        isSignUp: false,
        purpose: "login",
        module: "delivery",
      }))
      navigate("/food/delivery/otp")
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to send OTP")
    } finally {
      setIsSending(false)
    }
  }

  const handlePhoneChange = (e) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 10)
    setFormData(prev => ({ ...prev, phone: value }))
    if (error) setError(validatePhone(value))
  }

  return (
    <PhoneAuthShell
      tone="ink"
      headline="Pick up. Ride. Get paid."
      blurb="Orders, routes and earnings in one app."
      Scene={RiderScene}
      title="Rider sign in"
      subtitle="Enter your mobile number. We will text you a code."
      bottomInset={keyboardInset}
      footer={
        <>
          <Link to="/food/delivery/terms" className={linkClass}>Terms</Link> · <Link to="/food/delivery/profile/privacy" className={linkClass}>Privacy</Link> · <Link to="/food/delivery/help/content" className={linkClass}>Support</Link>
        </>
      }
    >
      <form onSubmit={handleSendOTP} className="space-y-4">
        <label className={phoneBox}>
          <span className="sr-only">Mobile number</span>
          <span className="flex h-full items-center border-r-2 border-app-line px-4 text-[17px] font-bold">+91</span>
          <input
            ref={phoneInputRef}
            type="tel"
            maxLength={10}
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="Mobile number"
            value={formData.phone}
            onChange={handlePhoneChange}
            className="h-full w-full bg-transparent px-4 text-[17px] font-semibold tracking-wide outline-none placeholder:font-normal placeholder:text-[#6B8583]"
          />
        </label>
        {error ? (
          <p role="alert" className={errorLine}>
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        ) : null}
        <button type="submit" disabled={isSending || formData.phone.length !== 10} className={primaryBtn}>
          {isSending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
          {isSending ? "Sending…" : "Send code"}
        </button>
      </form>
    </PhoneAuthShell>
  )
}
