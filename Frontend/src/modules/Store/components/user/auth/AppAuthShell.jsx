import { BagScene } from "@/shared/brand/Scenes"
import PhoneAuthShell from "./PhoneAuthShell"

/** Customer sign-in and OTP. */
export default function AppAuthShell(props) {
  return (
    <PhoneAuthShell
      tone="teal"
      headline="Your bag is one tap away."
      blurb="Sign in to order, track deliveries and use your coins."
      Scene={BagScene}
      {...props}
    />
  )
}

export { primaryBtn, secondaryBtn, phoneBox, fieldBox, errorLine } from "./PhoneAuthShell"
