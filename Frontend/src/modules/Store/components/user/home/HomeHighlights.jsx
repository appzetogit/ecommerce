import { useMemo } from "react"
import { Link } from "react-router-dom"
import { useStoreMode } from "@store/context/StoreModeContext"
import { categorySlugOf } from "@store/utils/categorySlug"
import { categoryImage } from "./homeCatalogue"
import AppSectionHeading from "./AppSectionHeading"

// Familiar main categories first. One with one of these names takes its slot;
// whatever is missing is filled from the other main categories.
const PREFERRED = [["men"], ["women"], ["kids"], ["footwear"], ["accessories"], ["bags"], ["cosmetics", "beauty", "makeup"]]

/** Main categories as square photos, seven of them plus "View All". */
export function CategoryGrid({ categories = [], groups }) {
  const { storePath } = useStoreMode()
  const tiles = useMemo(() => {
    const seen = new Set()
    const mains = categories
      .filter((c) => c?.name && !c.parentId)
      .filter((c) => {
        const key = c.name.trim().toLowerCase()
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
    const byName = new Map(mains.map((c) => [c.name.trim().toLowerCase(), c]))
    const picked = PREFERRED.map((names) => names.map((n) => byName.get(n)).find(Boolean)).filter(Boolean)
    const rest = mains.filter((c) => !picked.includes(c))
    return [...picked, ...rest].slice(0, 7)
  }, [categories])
  if (!tiles.length) return null

  const label = "mt-1.5 block truncate text-center text-[12px] font-semibold text-app-ink lg:mt-2.5 lg:text-[15px]"
  return (
    <section aria-label="Shop by category" className="px-4 font-app lg:px-0">
      <AppSectionHeading title="Pick an aisle" className="px-0!" />
      <div className="grid grid-cols-4 gap-x-2.5 gap-y-3.5 lg:grid-cols-8 lg:gap-x-5">
        {tiles.map((c) => {
          const image = categoryImage(c) || groups?.get(String(c.id))?.cover || ""
          return (
            <Link key={c.id} to={storePath(`/category/${categorySlugOf(c)}`)} className="group min-w-0 active:scale-[0.97]">
              <span className="block aspect-square overflow-hidden rounded-2xl bg-app-alt lg:rounded-[24px] lg:shadow-[0_2px_8px_rgba(3,42,39,0.06)]">
                {image ? (
                  <img
                    src={image}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover lg:transition-transform lg:duration-300 lg:group-hover:scale-[1.05]"
                  />
                ) : (
                  <span className="flex h-full items-center justify-center text-[22px] font-bold text-app-primary" aria-hidden="true">
                    {c.name.charAt(0).toUpperCase()}
                  </span>
                )}
              </span>
              <span className={`${label} group-hover:text-app-primary`}>{c.name}</span>
            </Link>
          )
        })}
        <Link to={storePath("/categories")} className="group min-w-0 active:scale-[0.97]">
          <span className="flex aspect-square items-center justify-center rounded-2xl bg-app-pop transition-colors group-hover:bg-[#F0E300] lg:rounded-[24px]">
            <span aria-hidden="true" className="grid grid-cols-2 gap-1 lg:gap-1.5">
              {[0, 1, 2, 3].map((n) => (
                <span key={n} className="h-2.5 w-2.5 rounded-full border-2 border-app-primary-deep lg:h-3.5 lg:w-3.5" />
              ))}
            </span>
          </span>
          <span className={label}>View All</span>
        </Link>
      </div>
    </section>
  )
}
