import { useState, useEffect, useRef } from "react"
import { useNavigate } from "react-router-dom"
import { Loader2, AlertCircle } from "lucide-react"
import PhoneAuthShell, { primaryBtn, secondaryBtn, fieldBox, errorLine } from "@store/components/user/auth/PhoneAuthShell"
import { RiderScene } from "@/shared/brand/Scenes"
import { deliveryAPI } from "@store/api"
import { setAuthData as storeAuthData } from "@store/utils/auth"
import { resolveDeviceFcmToken, registerWebPushForCurrentModule } from "@store/utils/firebaseMessaging"

export default function DeliveryOTP() {
  const navigate = useNavigate()
  const [otp, setOtp] = useState(["", "", "", ""])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [resendTimer, setResendTimer] = useState(0)
  const [authData, setAuthData] = useState(null)
  const [showNameInput, setShowNameInput] = useState(false)
  const [name, setName] = useState("")
  const [nameError, setNameError] = useState("")
  const [verifiedOtp, setVerifiedOtp] = useState("")
  const [pendingMessage, setPendingMessage] = useState("")
  const [isRejected, setIsRejected] = useState(false)
  const [rejectionReason, setRejectionReason] = useState("")
  const [deviceToken, setDeviceToken] = useState(null)
  const [activePlatform, setActivePlatform] = useState("web")
  const [focusedIndex, setFocusedIndex] = useState(0)
  const [keyboardOffset, setKeyboardOffset] = useState(0)
  const inputRefs = useRef([])

  useEffect(() => {
    const stored = sessionStorage.getItem("deliveryAuthData")
    if (stored) {
      setAuthData(JSON.parse(stored))
    } else {
      const token = localStorage.getItem("delivery_accessToken")
      const authenticated = localStorage.getItem("delivery_authenticated") === "true"
      if (token && authenticated) {
        try {
          const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
          if (payload.exp > Math.floor(Date.now() / 1000)) {
            navigate("/food/delivery", { replace: true })
            return
          }
        } catch (e) {}
      }
      navigate("/food/delivery/login", { replace: true })
      return
    }

    setResendTimer(60)
    const timer = setInterval(() => {
      setResendTimer((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [navigate])

  useEffect(() => {
    if (typeof window === "undefined") return
    const viewport = window.visualViewport
    if (!viewport) return
    const updateKeyboardState = () => {
      const keyboardHeight = Math.max(0, window.innerHeight - viewport.height)
      setKeyboardOffset(keyboardHeight > 120 ? keyboardHeight : 0)
    }
    updateKeyboardState()
    viewport.addEventListener("resize", updateKeyboardState)
    viewport.addEventListener("scroll", updateKeyboardState)
    return () => {
      viewport.removeEventListener("resize", updateKeyboardState)
      viewport.removeEventListener("scroll", updateKeyboardState)
    }
  }, [])

  useEffect(() => {
    if (inputRefs.current[0] && otp.every(digit => digit === "")) {
      setTimeout(() => inputRefs.current[0]?.focus(), 100)
    }
  }, [otp])

  const handleChange = (index, value) => {
    if (value && !/^\d$/.test(value)) return
    const newOtp = [...otp]
    newOtp[index] = value
    setOtp(newOtp)
    setError("")
    if (value && index < 3) inputRefs.current[index + 1]?.focus()
    if (!showNameInput && newOtp.every((digit) => digit !== "") && newOtp.length === 4) {
      handleVerify(newOtp.join(""))
    }
  }

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace") {
      if (otp[index]) {
        const newOtp = [...otp]
        newOtp[index] = ""
        setOtp(newOtp)
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus()
        const newOtp = [...otp]
        newOtp[index - 1] = ""
        setOtp(newOtp)
      }
    }
  }

  const handlePaste = (e) => {
    e.preventDefault()
    const digits = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4).split("")
    const newOtp = [...otp]
    digits.forEach((digit, i) => { if (i < 4) newOtp[i] = digit })
    setOtp(newOtp)
    if (!showNameInput && digits.length === 4) handleVerify(newOtp.join(""))
    else inputRefs.current[digits.length]?.focus()
  }

  const handleVerify = async (otpValue = null) => {
    if (showNameInput) return
    const code = otpValue || otp.join("")
    if (code.length !== 4) return
    setIsLoading(true)
    setError("")
    try {
      const phone = authData?.phone
      const purpose = authData?.purpose || "login"
      let fcmToken = null;
      let platform = "web";
      try {
        const resolved = await resolveDeviceFcmToken("delivery", { allowPrompt: true });
        fcmToken = resolved?.token || null;
        platform = resolved?.platform || "web";
      } catch (e) {}
      setDeviceToken(fcmToken);
      setActivePlatform(platform);

      const response = await deliveryAPI.verifyOTP(phone, code, purpose, null, fcmToken, platform)
      const data = response?.data?.data || response?.data || {}
      if (data.pendingApproval === true) {
        setIsLoading(false); setPendingMessage(data.message); setIsRejected(data.isRejected || false); setRejectionReason(data.rejectionReason || "");
        return
      }
      if (data.needsRegistration === true) {
        sessionStorage.removeItem("deliveryAuthData")
        sessionStorage.setItem("deliveryNeedsRegistration", "true")
        sessionStorage.setItem("deliverySignupDetails", JSON.stringify({ name: "", phone: phone.replace(/\D/g, "").slice(-10), countryCode: "+91" }))
        setIsLoading(false); navigate("/food/delivery/signup/details", { replace: true });
        return
      }
      const { accessToken, refreshToken, user } = data
      if (accessToken && user) {
        storeAuthData("delivery", accessToken, user, refreshToken)
        window.dispatchEvent(new Event("deliveryAuthChanged"))
        registerWebPushForCurrentModule("/food/delivery", { force: true }).catch(() => {})
        setTimeout(() => navigate("/food/delivery", { replace: true }), 500)
      }
    } catch (err) { setError(err?.response?.data?.message || "Invalid OTP."); setIsLoading(false); }
  }

  const handleSubmitName = async () => {
    if (!name.trim()) { setNameError("Name required"); return; }
    setIsLoading(true); setError(""); try {
      const response = await deliveryAPI.verifyOTP(authData?.phone, verifiedOtp, authData?.purpose || "login", name.trim(), deviceToken, activePlatform)
      const { accessToken, refreshToken, user } = response?.data?.data || response?.data || {}
      if (accessToken && user) {
        storeAuthData("delivery", accessToken, user, refreshToken)
        window.dispatchEvent(new Event("deliveryAuthChanged"))
        registerWebPushForCurrentModule("/food/delivery", { force: true }).catch(() => {})
        navigate("/food/delivery", { replace: true })
      }
    } catch (err) { setError("Failed to complete setup."); } finally { setIsLoading(false); }
  }

  const handleResend = async () => {
    if (resendTimer > 0) return
    setIsLoading(true); setError("")
    try { await deliveryAPI.sendOTP(authData?.phone, authData?.purpose || "login"); setResendTimer(60); }
    catch (err) { setError("Resend failed."); } finally { setIsLoading(false); }
    setOtp(["", "", "", ""]); setShowNameInput(false); setName(""); setVerifiedOtp("")
  }

  if (!authData) return null

  const title = isRejected ? "Not approved" : pendingMessage ? "Waiting for approval" : showNameInput ? "What's your name?" : "Check your messages"
  const subtitle = pendingMessage
    ? pendingMessage
    : showNameInput
      ? "Customers see this when you bring their order."
      : `Enter the 4-digit code sent to ${authData?.phone || "your number"}`

  return (
    <PhoneAuthShell
      tone="ink"
      headline="Pick up. Ride. Get paid."
      blurb="Orders, routes and earnings in one app."
      Scene={RiderScene}
      title={title}
      subtitle={subtitle}
      onBack={() => navigate("/food/delivery/login")}
      bottomInset={keyboardOffset > 0 ? keyboardOffset : 0}
    >
      {pendingMessage ? (
        <div className="space-y-4">
          {isRejected && rejectionReason ? (
            <div className="rounded-[18px] bg-red-50 p-4 text-[15px] text-red-700">
              <p className="font-bold">Reason</p>
              <p>{rejectionReason}</p>
            </div>
          ) : null}
          {isRejected ? (
            <button type="button" onClick={() => navigate("/food/delivery/signup/details")} className={primaryBtn}>Apply again</button>
          ) : null}
          <button type="button" onClick={() => navigate("/food/delivery/login")} className={secondaryBtn}>Back to sign in</button>
        </div>
      ) : showNameInput ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleSubmitName()
          }}
          className="space-y-4"
        >
          <label className={fieldBox}>
            <span className="sr-only">Full name</span>
            <input
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => { setName(e.target.value); setNameError("") }}
              placeholder="Full name"
              className="h-full w-full bg-transparent px-4 text-[17px] font-semibold outline-none placeholder:font-normal placeholder:text-[#6B8583]"
            />
          </label>
          {nameError ? <p role="alert" className={errorLine}>{nameError}</p> : null}
          <button type="submit" disabled={isLoading || name.trim().length < 2} className={primaryBtn}>
            {isLoading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
            {isLoading ? "Saving…" : "Start riding"}
          </button>
        </form>
      ) : (
        <div className="space-y-6 text-center">
          <div className="flex justify-center gap-3" role="group" aria-label="Verification code">
            {otp.map((digit, index) => (
              <input
                key={index}
                ref={(el) => (inputRefs.current[index] = el)}
                type="text"
                inputMode="numeric"
                autoComplete={index === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${index + 1}`}
                maxLength={1}
                value={digit}
                onChange={(e) => handleChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onPaste={handlePaste}
                onFocus={() => setFocusedIndex(index)}
                onBlur={() => setFocusedIndex(null)}
                disabled={isLoading}
                className={`h-16 w-14 rounded-[18px] border-2 bg-white text-center text-[26px] font-bold outline-none ${
                  focusedIndex === index ? "border-app-primary ring-4 ring-app-teal/25" : "border-app-line"
                }`}
              />
            ))}
          </div>
          {isLoading ? <p role="status" className="flex items-center justify-center gap-2 text-[15px] text-app-muted"><Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Checking the code…</p> : null}
          {resendTimer > 0 ? (
            <p className="text-[15px] text-app-muted">Send again in <span className="font-bold tabular-nums text-app-primary">{resendTimer}s</span></p>
          ) : (
            <button type="button" onClick={handleResend} disabled={isLoading} className="min-h-11 px-4 text-[15px] font-bold text-app-primary underline-offset-2 hover:underline">Send the code again</button>
          )}
        </div>
      )}
      {error ? (
        <p role="alert" className={`mt-5 ${errorLine}`}>
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      ) : null}
    </PhoneAuthShell>
  )
}
