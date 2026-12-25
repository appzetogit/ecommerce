/**
 * One illustration set, drawn the way the logo is: flat teal, green and yellow
 * shapes with a thin ink outline that sits slightly off the colour.
 */
const INK = "#032A27"
const TEAL = "#00A6A6"
const GREEN = "#29AD81"
const YELLOW = "#FFF200"

/** A shape and its offset outline. `as` is any SVG tag. */
function Off({ as: Tag = "path", fill, dx = 4, dy = -4, line = INK, ...shape }) {
  return (
    <>
      <Tag {...shape} fill={fill} />
      <Tag {...shape} fill="none" stroke={line} strokeWidth="2.5" strokeLinejoin="round" transform={`translate(${dx} ${dy})`} />
    </>
  )
}

const svgProps = { "aria-hidden": true, focusable: false, xmlns: "http://www.w3.org/2000/svg" }

/** A shopping bag with a tag. */
export function BagScene({ className = "", line = INK }) {
  return (
    <svg {...svgProps} viewBox="0 0 160 170" className={className}>
      <path d="M52 58V44a28 28 0 0 1 56 0v14" fill="none" stroke={line} strokeWidth="6" strokeLinecap="round" />
      <Off fill={YELLOW} line={line} d="M26 56h108l12 92a12 12 0 0 1-12 13H26a12 12 0 0 1-12-13z" />
      <circle cx="54" cy="78" r="5.5" fill={INK} />
      <circle cx="106" cy="78" r="5.5" fill={INK} />
      <path d="M54 100c8 22 44 22 52 0" fill="none" stroke={GREEN} strokeWidth="9" strokeLinecap="round" />
    </svg>
  )
}

/** A shop with a striped awning, an open door and a full window. */
export function ShopfrontScene({ className = "", line = INK }) {
  return (
    <svg {...svgProps} viewBox="0 0 320 250" className={className}>
      <Off as="rect" fill={TEAL} line={line} x="36" y="70" width="248" height="164" rx="16" />
      <Off as="rect" fill="#fff" line={line} x="58" y="124" width="116" height="78" rx="10" dx={3} dy={-3} />
      <Off as="rect" fill={YELLOW} line={line} x="198" y="118" width="62" height="116" rx="10" dx={3} dy={-3} />
      <circle cx="248" cy="178" r="5" fill={line} />
      <path d="M76 190v-30h22v30zM112 190v-42h16v42zM142 190v-24h18v24z" fill={GREEN} />
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <path key={n} d={`M${20 + n * 47} 58h47v26a23.500 23.500 0 0 1-47 0z`} fill={n % 2 ? "#fff" : TEAL} stroke={line} strokeWidth="2.5" />
      ))}
      <Off as="rect" fill={YELLOW} line={line} x="20" y="34" width="282" height="26" rx="10" />
      <path d="M10 236h300" stroke={line} strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

/** A rider's scooter with a parcel box. The wheels turn on hover or when `moving`. */
export function RiderScene({ className = "", moving = false, line = INK }) {
  const wheel = (cx) => (
    <g className={moving ? "az-wheel" : ""} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
      <circle cx={cx} cy="182" r="28" fill={line} />
      <circle cx={cx} cy="182" r="14" fill="#fff" />
      <path d={`M${cx} 170v24M${cx - 12} 182h24`} stroke={line} strokeWidth="3" />
    </g>
  )
  return (
    <svg {...svgProps} viewBox="0 0 320 230" className={className}>
      <path d="M14 96h38M2 122h38M20 148h28" stroke={TEAL} strokeWidth="6" strokeLinecap="round" />
      {wheel(100)}
      {wheel(252)}
      <Off fill={TEAL} line={line} d="M66 172c0-30 20-42 48-42h54l18 26h22l-14-84h22l26 96h-24c-14 0-14 14-32 14h-74c0-24-46-24-46-10z" />
      <path d="M196 72h34" stroke={line} strokeWidth="9" strokeLinecap="round" />
      <Off as="rect" fill={YELLOW} line={line} x="62" y="56" width="84" height="66" rx="12" />
      <path d="M104 56v24M92 80h24" stroke={line} strokeWidth="4" strokeLinecap="round" />
      <path d="M10 212h300" stroke={line} strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

/** A courier parcel, taped and labelled. */
export function ParcelScene({ className = "", line = INK }) {
  return (
    <svg {...svgProps} viewBox="0 0 200 170" className={className}>
      <Off as="rect" fill={GREEN} line={line} x="22" y="44" width="150" height="112" rx="14" />
      <path d="M82 44h30v44l-15-10-15 10z" fill={YELLOW} stroke={line} strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="120" y="116" width="38" height="24" rx="5" fill="#fff" stroke={line} strokeWidth="2.5" />
      <path d="M127 124h24M127 132h15" stroke={line} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

/** The logo's phone showing a control desk: orders, a chart and a switch. */
export function ConsoleScene({ className = "", line = INK }) {
  return (
    <svg {...svgProps} viewBox="0 0 340 260" className={className}>
      <Off as="rect" fill={GREEN} line={line} x="20" y="20" width="290" height="196" rx="24" dx={6} dy={-6} />
      <rect x="38" y="46" width="254" height="146" rx="8" fill={YELLOW} />
      <Off as="rect" fill="#fff" line={INK} x="54" y="62" width="104" height="50" rx="10" dx={3} dy={-3} />
      <path d="M68 80h46M68 94h70" stroke={TEAL} strokeWidth="7" strokeLinecap="round" />
      <Off as="rect" fill="#fff" line={INK} x="54" y="126" width="104" height="50" rx="10" dx={3} dy={-3} />
      <rect x="68" y="142" width="40" height="20" rx="10" fill={TEAL} />
      <circle cx="98" cy="152" r="7" fill="#fff" />
      <path d="M184 176v-36M210 176v-60M236 176v-46M262 176V84" stroke={TEAL} strokeWidth="16" strokeLinecap="round" />
      <path d="M130 216h70l10 30h-90z" fill={TEAL} stroke={line} strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}
