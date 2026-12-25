import { useState } from "react"
import { useNavigate, Link } from "react-router-dom"
import { AnimatePresence, motion } from "framer-motion"
import { AlertCircle, Loader2 } from "lucide-react"
import { sellerAPI } from "@store/api"
import AuthShell, { primaryBtn, secondaryBtn, phoneBox, errorLine } from "@store/components/user/auth/AuthShell"

/**
 * Seller sign-in in the storefront's look: Login / Create account, then the
 * mobile number and an OTP. A number with no store yet is taken to store
 * registration after the OTP, so "Create account" and "Login" share the flow.
 */
export default function SellerLogin() {
  const navigate = useNavigate()
  // welcome -> login | signup
  const [step, setStep] = useState(() => (sessionStorage.getItem("sellerLoginPhone") ? "login" : "welcome"))
  const [phone, setPhone] = useState(() => sessionStorage.getItem("sellerLoginPhone") || "")
  const [error, setError] = useState("")
  const [isSending, setIsSending] = useState(false)

  const validatePhone = (value) => {
    const digits = String(value || "").replace(/\D/g, "")
    if (!digits) return "Enter your mobile number"
    if (digits.length !== 10) return "Mobile number must be 10 digits"
    if (!["6", "7", "8", "9"].includes(digits[0])) return "Enter a valid Indian mobile number"
    return ""
  }

  const sendOTP = async (e) => {
    e.preventDefault()
    const phoneError = validatePhone(phone)
    if (phoneError) {
      setError(phoneError)
      return
    }
    const fullPhone = `+91 ${phone}`
    try {
      setIsSending(true)
      setError("")
      await sellerAPI.sendOTP(fullPhone, step === "signup" ? "register" : "login")
      sessionStorage.setItem(
        "sellerAuthData",
        JSON.stringify({ method: "phone", phone: fullPhone, isSignUp: step === "signup", module: "seller" }),
      )
      navigate("/seller/otp")
    } catch (apiErr) {
      setError(apiErr?.response?.data?.message || "Couldn't send the code. Please try again.")
    } finally {
      setIsSending(false)
    }
  }

  const goTo = (next) => {
    setError("")
    setStep(next)
  }

  return (
    <AuthShell
      title={step === "signup" ? "Open your store" : step === "login" ? "Welcome back" : "Seller sign in"}
      subtitle={
        step === "signup"
          ? "Verify your number, then add your store details."
          : step === "login"
            ? "Enter the mobile number you registered with."
            : "Manage your store, or open a new one."
      }
      onBack={step === "welcome" ? () => navigate("/") : () => goTo("welcome")}
      footer={
        <>
          <p>
            Are you a customer?{" "}
            <Link to="/" className="font-bold text-app-primary underline-offset-2 hover:underline">
              Go to the shop
            </Link>
          </p>
          <p className="mt-3 text-[13px] text-app-muted">
            <Link to="/seller/terms" className="underline">
              Terms
            </Link>
            {" · "}
            <Link to="/seller/privacy" className="underline">
              Privacy
            </Link>
            {" · "}
            <Link to="/seller/help-content" className="underline">
              Support
            </Link>
          </p>
        </>
      }
    >
      <AnimatePresence mode="wait">
        {step === "welcome" ? (
          <motion.div
            key="welcome"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="space-y-4"
          >
            <button type="button" className={primaryBtn} onClick={() => goTo("login")}>
              Log in
            </button>
            <button type="button" className={secondaryBtn} onClick={() => goTo("signup")}>
              Create account
            </button>
          </motion.div>
        ) : (
          <motion.form
            key={step}
            onSubmit={sendOTP}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="space-y-4"
            noValidate
          >
            <label className={phoneBox}>
              <span className="sr-only">Mobile number</span>
              <span className="flex h-full items-center border-r border-gray-200 px-4 text-[16px] font-bold text-gray-800">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                autoFocus
                maxLength={10}
                value={phone}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, "").slice(0, 10)
                  setPhone(value)
                  sessionStorage.setItem("sellerLoginPhone", value)
                  setError("")
                }}
                placeholder="Mobile Number"
                className="h-full w-full bg-transparent px-4 text-[17px] font-bold tracking-wider placeholder:font-medium placeholder:tracking-normal placeholder:text-gray-400 focus:outline-none"
              />
            </label>

            {error ? (
              <p role="alert" className={errorLine}>
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </p>
            ) : null}

            <button type="submit" className={primaryBtn} disabled={isSending || phone.length !== 10}>
              {isSending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
              {isSending ? "Sending Code…" : "Get OTP"}
            </button>

            <p className="text-center text-[14px] text-app-muted">
              {step === "signup" ? "Already selling with us? " : "New seller? "}
              <button type="button" onClick={() => goTo(step === "signup" ? "login" : "signup")} className="font-bold text-app-primary underline-offset-2 hover:underline">
                {step === "signup" ? "Login" : "Create account"}
              </button>
            </p>
          </motion.form>
        )}
      </AnimatePresence>
    </AuthShell>
  )
}
