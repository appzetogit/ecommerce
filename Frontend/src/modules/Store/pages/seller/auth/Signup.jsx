import { useState } from "react"
import { useNavigate, Link } from "react-router-dom"
import { AlertCircle, Loader2 } from "lucide-react"
import { sellerAPI } from "@store/api"
import AuthShell, { primaryBtn, phoneBox, fieldBox, errorLine } from "@store/components/user/auth/AuthShell"

export default function SellerSignup() {
  const navigate = useNavigate()
  const [formData, setFormData] = useState({
    phone: "",
    countryCode: "+91",
    name: "",
  })
  const [errors, setErrors] = useState({
    phone: "",
    name: "",
  })
  const [isLoading, setIsLoading] = useState(false)
  const [apiError, setApiError] = useState("")

  const validatePhone = (phone) => {
    if (!phone.trim()) {
      return "Phone number is required"
    }
    const cleanPhone = phone.replace(/[\s\-\(\)]/g, "")
    const phoneRegex = /^\d{7,15}$/
    if (!phoneRegex.test(cleanPhone)) {
      return "Phone number must be 7-15 digits"
    }
    return ""
  }

  const validateName = (name) => {
    if (!name.trim()) {
      return "Store name is required"
    }
    if (name.trim().length < 2) {
      return "Store name must be at least 2 characters"
    }
    if (name.trim().length > 50) {
      return "Store name must be less than 50 characters"
    }
    return ""
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData({
      ...formData,
      [name]: value,
    })

    // Real-time validation
    if (name === "phone") {
      setErrors({ ...errors, phone: validatePhone(value) })
    } else if (name === "name") {
      setErrors({ ...errors, name: validateName(value) })
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsLoading(true)
    setApiError("")

    // Validate
    let hasErrors = false
    const newErrors = { phone: "", name: "" }

    const phoneError = validatePhone(formData.phone)
    newErrors.phone = phoneError
    if (phoneError) hasErrors = true

    const nameError = validateName(formData.name)
    newErrors.name = nameError
    if (nameError) hasErrors = true

    setErrors(newErrors)

    if (hasErrors) {
      setIsLoading(false)
      return
    }

    // Build full phone number
    const fullPhone = `${formData.countryCode} ${formData.phone}`.trim()

    try {
      // Send OTP with purpose 'register'
      await sellerAPI.sendOTP(fullPhone, "register")

      // Store auth data in sessionStorage for OTP page
      const authData = {
        method: "phone",
        phone: fullPhone,
        name: formData.name,
        isSignUp: true,
        module: "seller",
      }
      sessionStorage.setItem("sellerAuthData", JSON.stringify(authData))

      navigate("/seller/otp")
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        "Failed to send OTP. Please try again."
      setApiError(message)
    } finally {
      setIsLoading(false)
    }
  }

  const inputClass =
    "h-full w-full bg-transparent px-4 text-[17px] font-semibold text-app-ink outline-none placeholder:font-normal placeholder:text-[#6B8583]"

  return (
    <AuthShell
      title="Open your store"
      subtitle="Name your store and verify your number. The details come next."
      onBack={() => navigate("/seller/login")}
      footer={
        <>
          Already selling? <Link to="/seller/login" className="font-bold text-app-primary underline-offset-2 hover:underline">Log in</Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="name" className="mb-1.5 block text-[15px] font-bold">Store name</label>
          <div className={fieldBox}>
            <input id="name" name="name" type="text" autoComplete="organization" value={formData.name} onChange={handleChange} placeholder="As customers know it" className={inputClass} aria-invalid={Boolean(errors.name)} required />
          </div>
          {errors.name ? <p role="alert" className={`mt-2 ${errorLine}`}>{errors.name}</p> : null}
        </div>
        <div>
          <label htmlFor="phone" className="mb-1.5 block text-[15px] font-bold">Mobile number</label>
          <div className={phoneBox}>
            <span className="flex h-full items-center border-r-2 border-app-line px-4 text-[17px] font-bold">{formData.countryCode}</span>
            <input id="phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" value={formData.phone} onChange={handleChange} placeholder="Mobile number" className={inputClass} aria-invalid={Boolean(errors.phone)} required />
          </div>
          {errors.phone ? <p role="alert" className={`mt-2 ${errorLine}`}>{errors.phone}</p> : null}
        </div>
        {apiError && !errors.phone ? (
          <p role="alert" className={errorLine}>
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> {apiError}
          </p>
        ) : null}
        <button type="submit" disabled={isLoading} className={primaryBtn}>
          {isLoading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
          {isLoading ? "Sending…" : "Send code"}
        </button>
      </form>
    </AuthShell>
  )
}
