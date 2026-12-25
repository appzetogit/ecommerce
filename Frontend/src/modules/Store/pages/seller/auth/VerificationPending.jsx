import { useEffect, useMemo, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { Clock3, ShieldCheck } from "lucide-react"
import AuthShell, { primaryBtn } from "@store/components/user/auth/AuthShell"
import { useCompanyName } from "@store/hooks/useCompanyName"
import { sellerAPI } from "@store/api"
import {
  clearSellerPendingPhone,
  getModuleToken,
  getSellerPendingPhone,
} from "@store/utils/auth"

export default function VerificationPending() {
  const companyName = useCompanyName()
  const navigate = useNavigate()
  const location = useLocation()
  const [checkingStatus, setCheckingStatus] = useState(true)

  const pendingPhone = useMemo(() => {
    return (
      location.state?.phone ||
      getSellerPendingPhone() ||
      ""
    )
  }, [location.state?.phone])

  useEffect(() => {
    let cancelled = false

    const checkApprovalStatus = async () => {
      const token = getModuleToken("seller")
      if (!token) {
        if (!cancelled) setCheckingStatus(false)
        return
      }

      try {
        const response = await sellerAPI.getCurrentSeller()
        const seller =
          response?.data?.data?.seller ||
          response?.data?.seller ||
          response?.data?.data?.user ||
          response?.data?.user

        if (cancelled) return

        if (String(seller?.status || "").toLowerCase() === "approved") {
          clearSellerPendingPhone()
          navigate("/seller", { replace: true })
          return
        }
      } catch (_) {
        // Keep the pending screen visible if the status check fails.
      } finally {
        if (!cancelled) setCheckingStatus(false)
      }
    }

    checkApprovalStatus()

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        checkApprovalStatus()
      }
    }

    window.addEventListener("focus", handleVisibilityOrFocus)
    document.addEventListener("visibilitychange", handleVisibilityOrFocus)

    return () => {
      cancelled = true
      window.removeEventListener("focus", handleVisibilityOrFocus)
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus)
    }
  }, [navigate])

  const backToLogin = () => {
    clearSellerPendingPhone()
    navigate("/seller/login", { replace: true })
  }

  return (
    <AuthShell
      title="Your store is under review"
      subtitle={`${companyName} has your details. Your dashboard opens once our team approves your store.`}
      onBack={backToLogin}
    >
      <div className="flex justify-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-4 py-2 text-[15px] font-semibold text-amber-900">
          <Clock3 className="h-5 w-5" aria-hidden="true" />
          Verification pending
        </span>
      </div>
      <p className="mt-2 min-h-[20px] text-center text-[14px] text-app-muted" aria-live="polite">
        {checkingStatus ? "Checking the latest status..." : ""}
      </p>

      <div className="mt-4 flex items-start gap-3 rounded-[18px] border-2 border-app-line bg-app-tint p-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-app-primary" aria-hidden="true" />
        <div className="text-[15px] leading-snug text-app-ink">
          <p className="font-bold">What happens next</p>
          <p className="mt-1">We will notify you once the verification is approved.</p>
          {pendingPhone ? (
            <p className="mt-2 text-app-muted">
              Registered phone: <span className="font-semibold text-app-ink">{pendingPhone}</span>
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-auto pt-8">
        <button type="button" className={primaryBtn} onClick={backToLogin}>
          Back to login
        </button>
      </div>
    </AuthShell>
  )
}
