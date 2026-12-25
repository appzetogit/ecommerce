import BrandLoader from "@/shared/brand/BrandLoader"

/** Shown while a route's code loads: any page may follow, so it promises no layout. */
export default function Loader() {
  return <BrandLoader />
}
