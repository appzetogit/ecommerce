/** A home section's title: Baloo, left-aligned on a desktop, with a yellow block printed slightly off behind it. */
export default function AppSectionHeading({ title, subtitle = "", className = "" }) {
  return (
    <div className={`px-4 pb-3.5 text-center lg:px-0 lg:pb-5 lg:text-left ${className}`}>
      <h2 className="relative inline-block font-app-display text-[26px] font-bold leading-[1.15] text-app-ink lg:text-[36px]">
        <span aria-hidden="true" className="absolute -left-1.5 -right-2 bottom-[3px] h-[0.42em] rounded-full bg-app-pop lg:bottom-1.5" />
        <span className="relative">{title}</span>
      </h2>
      {subtitle ? <p className="mt-1 font-app text-[14px] text-app-muted lg:text-[16px]">{subtitle}</p> : null}
    </div>
  )
}
