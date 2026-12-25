import { ShopfrontScene } from "@/shared/brand/Scenes"
import PhoneAuthShell from "./PhoneAuthShell"

/** Seller sign-in and OTP. */
export default function AuthShell(props) {
  return (
    <PhoneAuthShell
      tone="green"
      headline="Your shop, open on every phone."
      blurb="Products, orders, timings and payouts in one place."
      Scene={ShopfrontScene}
      {...props}
    />
  )
}

export { primaryBtn, secondaryBtn, errorLine, phoneBox, fieldBox } from "./PhoneAuthShell"
