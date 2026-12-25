import { useNavigate } from "react-router-dom"
import PhoneAuthShell, { primaryBtn } from "@store/components/user/auth/PhoneAuthShell"
import { useCompanyName } from "@store/hooks/useCompanyName"
import { RiderScene } from "@/shared/brand/Scenes"

const steps = [
  "Go online when you are ready to ride.",
  "Accept an order and pick it up from the shop.",
  "Deliver it, then see your earnings in the app.",
]

const getUserName = () => {
  try {
    const userData = localStorage.getItem("delivery_user")
    return (userData && JSON.parse(userData)?.name) || ""
  } catch {
    return ""
  }
}

export default function DeliveryWelcome() {
  const companyName = useCompanyName()
  const navigate = useNavigate()
  const userName = getUserName()

  return (
    <PhoneAuthShell
      tone="ink"
      headline="Pick up. Ride. Get paid."
      blurb="Orders, routes and earnings in one app."
      Scene={RiderScene}
      title={userName ? `Welcome, ${userName}` : "Welcome"}
      subtitle={`Thanks for joining ${companyName} as a rider.`}
    >
      <ol className="space-y-3">
        {steps.map((step, index) => (
          <li key={step} className="flex items-center gap-3 rounded-[18px] bg-app-tint px-4 py-3.5 text-[16px] font-medium">
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-app-primary text-[15px] font-bold text-white">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
      <button type="button" onClick={() => navigate("/food/delivery", { replace: true })} className={`${primaryBtn} mt-8`}>
        Open rider app
      </button>
    </PhoneAuthShell>
  )
}
