/**
 * The Appzeto loader: the logo's phone with the A hopping on its screen.
 * index.html paints the same markup before any code loads (`az-splash`), so
 * the splash, this loader and the page follow each other with no colour jump.
 */
export default function BrandLoader({ className = "", label = "Loading", inline = false }) {
  return (
    <div role="status" aria-label={label} className={`${inline ? "az-splash az-splash-inline" : "az-splash"} ${className}`}>
      <span className="az-splash-phone" aria-hidden="true">
        <img src="/brand/phone.svg" alt="" />
        <img src="/brand/letter-a.svg" alt="" className="az-splash-a" />
      </span>
    </div>
  )
}
