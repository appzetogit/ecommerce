import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { creatorsAdminAPI } from "@/services/api"
import { mediaUrl } from "@store/components/user/desktop/desktopCart"
import { formatCurrency, formatDateTime, errorMessage } from "../reports/reportShared"

const TABS = [["posts", "Posts"], ["comments", "Reported comments"], ["categories", "Categories"], ["engagement", "Engagement"], ["creators", "Creators"], ["kyc", "PAN & bank checks"], ["withdrawals", "Withdrawals"], ["settings", "Settings"]]

const REJECT_REASONS = [
  "The product is not clearly visible",
  "The photo or video is too dark or blurry",
  "The product shown is not the one tagged",
  "The video is too short",
  "This does not look like your own photo or video",
]

const btn = "px-3 py-1.5 rounded-md text-sm font-medium border disabled:opacity-50"
const primary = `${btn} bg-slate-900 text-white border-slate-900`
const plain = `${btn} bg-white text-slate-700 border-slate-300`
const danger = `${btn} bg-white text-red-700 border-red-300`
const input = "w-full border border-slate-300 rounded-md px-3 py-2 text-sm"

/** Loads `fetcher()` on mount and whenever its identity changes. */
function useLoad(fetcher, fallback) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(() => {
    setLoading(true)
    return fetcher()
      .then((res) => setData(res?.data?.data ?? null))
      .catch((e) => { setData(null); toast.error(errorMessage(e, fallback)) })
      .finally(() => setLoading(false))
  }, [fetcher, fallback])
  useEffect(() => { load() }, [load])
  return { data, loading, load }
}

/** Runs one action at a time; `busy` is the id it is running for. */
function useAction(load) {
  const [busy, setBusy] = useState("")
  const run = async (id, action, done) => {
    setBusy(id)
    try {
      await action()
      toast.success(done)
      await load()
      return true
    } catch (e) {
      toast.error(errorMessage(e, "That did not work. Try again."))
      return false
    } finally {
      setBusy("")
    }
  }
  return { busy, run }
}

function Loading() {
  return <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
}
const Empty = ({ children }) => <p className="py-16 text-center text-sm text-slate-500">{children}</p>

function Filter({ value, onChange, options }) {
  return (
    <div className="flex flex-wrap gap-2 mb-3">
      {options.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={value === key ? primary : plain}>{label}</button>
      ))}
    </div>
  )
}

function Pager({ page, setPage, total, pageSize }) {
  const pages = Math.max(1, Math.ceil((total || 0) / (pageSize || 20)))
  if (pages < 2) return null
  return (
    <div className="flex items-center justify-end gap-3 mt-3 text-sm text-slate-600">
      <button type="button" className={plain} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>{page} of {pages}</span>
      <button type="button" className={plain} disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  )
}

/** Asks for one line of text (a reason or a reference) before an action. */
function Ask({ title, label, suggestions = [], confirm, onConfirm, onClose }) {
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setSending(true)
    if (await onConfirm(text.trim())) onClose()
    else setSending(false)
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <form onSubmit={submit} className="bg-white rounded-lg p-5 w-full max-w-md space-y-3">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => setText(s)} className="block w-full text-left text-sm px-3 py-2 rounded-md border border-slate-200 hover:bg-slate-50">{s}</button>
        ))}
        <label className="block text-sm text-slate-700">{label}
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={300} className={`${input} mt-1`} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className={plain} onClick={onClose}>Cancel</button>
          <button type="submit" className={primary} disabled={!text.trim() || sending}>{confirm}</button>
        </div>
      </form>
    </div>
  )
}

function Posts() {
  const [status, setStatus] = useState("PENDING")
  const [page, setPage] = useState(1)
  const [rejecting, setRejecting] = useState(null)
  const fetcher = useCallback(
    () => creatorsAdminAPI.getPosts(["reported", "featured"].includes(status) ? { [status]: true, page } : { status, page }), [status, page])
  const { data, loading, load } = useLoad(fetcher, "Failed to load posts")
  const { busy, run } = useAction(load)
  const { data: categories } = useLoad(creatorsAdminAPI.getCategories, "Failed to load categories")
  const moveTo = (p, slug) => {
    const next = p.categories.includes(slug) ? p.categories.filter((c) => c !== slug) : [...p.categories, slug]
    run(p.id, () => creatorsAdminAPI.curatePost(p.id, { categories: next }), "Categories saved")
  }
  return (
    <>
      <Filter value={status} onChange={(s) => { setStatus(s); setPage(1) }} options={[
        ["PENDING", `To review${data?.pending ? ` (${data.pending})` : ""}`], ["APPROVED", "Live"], ["featured", "Featured"], ["REJECTED", "Not approved"], ["reported", "Reported by shoppers"],
      ]} />
      {loading ? <Loading /> : !data?.posts?.length ? <Empty>No posts here.</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.posts.map((p) => (
            <article key={p.id} className="border border-slate-200 rounded-lg overflow-hidden bg-white flex flex-col">
              {p.type === "video"
                ? <video src={mediaUrl(p.mediaUrl)} poster={mediaUrl(p.coverUrl) || undefined} controls preload="none" className="w-full h-80 object-contain bg-black" />
                : <a href={mediaUrl(p.mediaUrl)} target="_blank" rel="noreferrer"><img src={mediaUrl(p.mediaUrl)} alt={p.caption || "Post"} loading="lazy" className="w-full h-80 object-contain bg-slate-100" /></a>}
              <div className="p-3 space-y-2 text-sm flex-1 flex flex-col">
                <p className="font-medium text-slate-900">@{p.creator.handle} <span className="font-normal text-slate-500">· {p.categories.join(", ")}{p.type === "video" ? ` · ${p.durationSec}s` : ""}</span></p>
                {p.caption && <p className="text-slate-700 line-clamp-3">{p.caption}</p>}
                {p.products.map((t) => (
                  <div key={t.id} className="flex items-center gap-2">
                    <img src={mediaUrl(t.image)} alt="" className="w-9 h-11 object-cover rounded" />
                    <span className="text-slate-700 line-clamp-2">{t.name}</span>
                  </div>
                ))}
                {p.reports > 0 && <p className="text-red-700">{p.reports} report{p.reports === 1 ? "" : "s"}{p.reportNotes.length ? `: ${[...new Set(p.reportNotes)].join("; ")}` : ""}</p>}
                {p.rejectionReason && <p className="text-red-700">{p.rejectionReason}</p>}
                <p className="text-xs text-slate-500">{formatDateTime(p.createdAt)}{p.status === "APPROVED" ? ` · ${p.views} views · ${p.likes} likes · ${p.comments} comments · ${p.clicks} taps` : ""}</p>
                {p.status === "APPROVED" && (
                  <details><summary className="cursor-pointer text-slate-600">Change categories</summary>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">{(categories || []).filter((c) => c.isActive).map((c) => (
                      <label key={c.slug} className="flex items-center gap-1"><input type="checkbox" checked={p.categories.includes(c.slug)} disabled={busy === p.id} onChange={() => moveTo(p, c.slug)} />{c.name}</label>
                    ))}</div>
                  </details>
                )}
                <div className="flex flex-wrap gap-2 mt-auto pt-1">
                  {p.status === "APPROVED" && <button type="button" aria-pressed={p.featured} className={p.featured ? primary : plain} disabled={busy === p.id} onClick={() => run(p.id, () => creatorsAdminAPI.curatePost(p.id, { featured: !p.featured }), p.featured ? "No longer featured" : "Featured at the top")}>{p.featured ? "Featured" : "Feature"}</button>}
                  {p.status !== "APPROVED" && <button type="button" className={primary} disabled={busy === p.id} onClick={() => run(p.id, () => creatorsAdminAPI.reviewPost(p.id, { status: "APPROVED" }), "Post is live")}>Approve</button>}
                  {p.status !== "REJECTED" && <button type="button" className={danger} disabled={busy === p.id} onClick={() => setRejecting(p)}>{p.status === "APPROVED" ? "Take down" : "Reject"}</button>}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      <Pager page={page} setPage={setPage} total={data?.total} pageSize={data?.pageSize} />
      {rejecting && (
        <Ask title={`Reject @${rejecting.creator.handle}'s post`} label="Reason (the creator sees this)" suggestions={REJECT_REASONS} confirm="Reject post" onClose={() => setRejecting(null)}
          onConfirm={(reason) => run(rejecting.id, () => creatorsAdminAPI.reviewPost(rejecting.id, { status: "REJECTED", reason }), "Post rejected")} />
      )}
    </>
  )
}

function CreatorList() {
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  const fetcher = useCallback(() => creatorsAdminAPI.getCreators({ search: query, page }), [query, page])
  const { data, loading, load } = useLoad(fetcher, "Failed to load creators")
  const { busy, run } = useAction(load)
  const toggle = (c) => {
    const status = c.status === "active" ? "suspended" : "active"
    if (status === "suspended" && !window.confirm(`Suspend @${c.handle}? Their posts are hidden and they cannot earn or withdraw.`)) return
    run(c.id, () => creatorsAdminAPI.updateCreator(c.id, { status }), status === "active" ? "Creator restored" : "Creator suspended")
  }
  return (
    <>
      <form className="flex gap-2 mb-3 max-w-md" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search) }}>
        <input aria-label="Search by handle" placeholder="Search by handle" value={search} onChange={(e) => setSearch(e.target.value)} className={input} />
        <button type="submit" className={plain}>Search</button>
      </form>
      {loading ? <Loading /> : !data?.creators?.length ? <Empty>No creators yet.</Empty> : (
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500 border-b">{["Creator", "Level", "Posts", "Followers", "Joined", "Celebrity", ""].map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
          <tbody>{data.creators.map((c) => (
            <tr key={c.id} className="border-b border-slate-100">
              <td className="py-2 pr-4"><span className="font-medium text-slate-900">@{c.handle}</span> <span className="text-slate-500">{c.name}</span></td>
              <td className="py-2 pr-4 capitalize">{c.tier}</td><td className="py-2 pr-4">{c.posts}</td><td className="py-2 pr-4">{c.followers}</td>
              <td className="py-2 pr-4 whitespace-nowrap">{formatDateTime(c.joinedAt)}</td>
              <td className="py-2 pr-4"><input type="checkbox" aria-label={`@${c.handle} is a celebrity`} checked={c.isCelebrity} disabled={busy === c.id} onChange={() => run(c.id, () => creatorsAdminAPI.updateCreator(c.id, { isCelebrity: !c.isCelebrity }), c.isCelebrity ? "Removed from Celebrities" : "Added to Celebrities")} /></td>
              <td className="py-2 text-right"><button type="button" className={c.status === "active" ? danger : plain} disabled={busy === c.id} onClick={() => toggle(c)}>{c.status === "active" ? "Suspend" : "Restore"}</button></td>
            </tr>))}</tbody>
        </table></div>
      )}
      <Pager page={page} setPage={setPage} total={data?.total} pageSize={data?.pageSize} />
    </>
  )
}

function ReportedComments() {
  const { data, loading, load } = useLoad(creatorsAdminAPI.getReportedComments, "Failed to load comments")
  const { busy, run } = useAction(load)
  if (loading) return <Loading />
  if (!data?.length) return <Empty>No reported comments.</Empty>
  return (
    <ul className="divide-y divide-slate-100">{data.map((c) => (
      <li key={c.id} className="py-3 flex flex-wrap items-center gap-3 text-sm">
        <div className="flex-1 min-w-60"><p className="text-slate-900 break-words">{c.text}</p><p className="text-xs text-slate-500">{c.name} · {formatDateTime(c.createdAt)} · <span className="text-red-700">{c.reports} report{c.reports === 1 ? "" : "s"}</span></p></div>
        <button type="button" className={plain} disabled={busy === c.id} onClick={() => run(c.id, () => creatorsAdminAPI.moderateComment(c.id, false), "Comment kept")}>Keep</button>
        <button type="button" className={danger} disabled={busy === c.id} onClick={() => run(c.id, () => creatorsAdminAPI.moderateComment(c.id, true), "Comment removed")}>Remove</button>
      </li>))}</ul>
  )
}

function Categories() {
  const { data, loading, load } = useLoad(creatorsAdminAPI.getCategories, "Failed to load categories")
  const { busy, run } = useAction(load)
  const [name, setName] = useState("")
  // Every row is renumbered, so old rows with the same position still sort.
  const move = (i, by) => {
    const order = [...data]
    order.splice(i + by, 0, ...order.splice(i, 1))
    run(data[i]._id, async () => { for (const [sort, c] of order.entries()) if (c.sort !== sort) await creatorsAdminAPI.updateCategory(c._id, { sort }) }, "Order saved")
  }
  return (
    <div className="max-w-xl">
      <p className="text-sm text-slate-600 mb-3">All, Following, Celebrities and Trending are always shown. These sit between them, and creators choose from them.</p>
      <form className="flex gap-2 mb-3" onSubmit={async (e) => { e.preventDefault(); if (await run("new", () => creatorsAdminAPI.createCategory({ name }), "Category added")) setName("") }}>
        <input aria-label="New category name" placeholder="New category" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} className={input} />
        <button type="submit" className={primary} disabled={!name.trim() || busy === "new"}>Add</button>
      </form>
      {loading && !data ? <Loading /> : (data || []).map((c, i) => (
        <div key={c._id} className="flex items-center gap-2 py-2 border-b border-slate-100 text-sm">
          <span className={`flex-1 ${c.isActive ? "text-slate-900" : "text-slate-400"}`}>{c.name}{c.isActive ? "" : " (off)"}</span>
          <button type="button" className={plain} aria-label={`Move ${c.name} up`} disabled={!i || !!busy} onClick={() => move(i, -1)}>↑</button>
          <button type="button" className={plain} aria-label={`Move ${c.name} down`} disabled={i === data.length - 1 || !!busy} onClick={() => move(i, 1)}>↓</button>
          <button type="button" className={plain} disabled={!!busy} onClick={() => { const next = window.prompt("Category name", c.name)?.trim(); if (next && next !== c.name) run(c._id, () => creatorsAdminAPI.updateCategory(c._id, { name: next }), "Category renamed") }}>Rename</button>
          <button type="button" className={plain} disabled={!!busy} onClick={() => run(c._id, () => creatorsAdminAPI.updateCategory(c._id, { isActive: !c.isActive }), c.isActive ? "Category is off" : "Category is on")}>{c.isActive ? "Turn off" : "Turn on"}</button>
          <button type="button" className={danger} disabled={!!busy} onClick={() => window.confirm(`Delete ${c.name}?`) && run(c._id, () => creatorsAdminAPI.deleteCategory(c._id), "Category deleted")}>Delete</button>
        </div>))}
    </div>
  )
}

const MEASURES = [["views", "Views"], ["likes", "Likes"], ["comments", "Comments"], ["saves", "Saves"], ["shares", "Shares"], ["clicks", "Product taps"]]

function Engagement() {
  const [days, setDays] = useState("30")
  const fetcher = useCallback(() => creatorsAdminAPI.getEngagement({ days }), [days])
  const { data, loading } = useLoad(fetcher, "Failed to load engagement")
  const head = (first) => <thead><tr className="text-left text-slate-500 border-b">{[first, ...MEASURES.map(([, l]) => l)].map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
  const cells = (row) => MEASURES.map(([k]) => <td key={k} className="py-2 pr-4 tabular-nums">{(row[k] || 0).toLocaleString("en-IN")}</td>)
  return (
    <>
      <Filter value={days} onChange={setDays} options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} />
      {loading ? <Loading /> : !data ? <Empty>Engagement could not be loaded.</Empty> : (
        <div className="space-y-6">
          <p className="text-sm text-slate-600">Posts that went live in this period, and everything they have collected since.</p>
          <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">{[["posts", "Live posts"], ["pending", "Waiting for review"], ["creators", "Active creators"], ...MEASURES].map(([k, l]) => (
            <div key={k} className="border border-slate-200 rounded-lg p-3"><dt className="text-xs text-slate-500">{l}</dt><dd className="text-xl font-semibold text-slate-900">{(data.totals[k] || 0).toLocaleString("en-IN")}</dd></div>))}</dl>
          {data.top.length > 0 && <div className="overflow-x-auto"><h2 className="font-medium text-slate-900">Most viewed posts</h2><table className="w-full text-sm">{head("Post")}
            <tbody>{data.top.map((p) => <tr key={p.id} className="border-b border-slate-100"><td className="py-2 pr-4"><span className="font-medium">@{p.creator.handle}</span> <span className="text-slate-500">{(p.caption || p.products[0]?.name || "").slice(0, 60)}</span></td>{cells(p)}</tr>)}</tbody></table></div>}
          {data.categories.length > 0 && <div className="overflow-x-auto"><h2 className="font-medium text-slate-900">By category</h2><table className="w-full text-sm">{head("Category")}
            <tbody>{data.categories.map((c) => <tr key={c.slug} className="border-b border-slate-100"><td className="py-2 pr-4 capitalize">{c.slug.replaceAll("-", " ")} <span className="text-slate-500">({c.posts})</span></td>{cells(c)}</tr>)}</tbody></table></div>}
        </div>
      )}
    </>
  )
}

const Bank = ({ kyc }) => (
  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
    {[["Name on PAN", kyc?.panName], ["PAN", kyc?.pan], ["Account", kyc?.accountNumber], ["IFSC", kyc?.ifsc]].map(([k, v]) => (
      <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd className="font-mono text-slate-900 break-all">{v || "—"}</dd></div>
    ))}
  </dl>
)

function Kyc() {
  const [status, setStatus] = useState("pending")
  const [rejecting, setRejecting] = useState(null)
  const fetcher = useCallback(() => creatorsAdminAPI.getKyc({ status }), [status])
  const { data, loading, load } = useLoad(fetcher, "Failed to load details")
  const { busy, run } = useAction(load)
  return (
    <>
      <Filter value={status} onChange={setStatus} options={[["pending", "To check"], ["verified", "Verified"], ["rejected", "Rejected"]]} />
      {loading ? <Loading /> : !data?.length ? <Empty>Nothing here.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">{data.map((c) => (
          <div key={c.id} className="border border-slate-200 rounded-lg p-4 space-y-3">
            <p className="font-medium text-slate-900">@{c.handle} <span className="font-normal text-slate-500">{c.name}</span></p>
            <Bank kyc={c.kyc} />
            {c.kyc.rejectionReason && <p className="text-sm text-red-700">{c.kyc.rejectionReason}</p>}
            {status === "pending" && <div className="flex gap-2">
              <button type="button" className={primary} disabled={busy === c.id} onClick={() => run(c.id, () => creatorsAdminAPI.reviewKyc(c.id, { status: "verified" }), "Details verified")}>Verify</button>
              <button type="button" className={danger} disabled={busy === c.id} onClick={() => setRejecting(c)}>Reject</button>
            </div>}
          </div>))}</div>
      )}
      {rejecting && <Ask title={`Reject @${rejecting.handle}'s details`} label="What should they correct?" suggestions={["The name does not match the PAN", "The bank details are wrong"]} confirm="Reject" onClose={() => setRejecting(null)}
        onConfirm={(reason) => run(rejecting.id, () => creatorsAdminAPI.reviewKyc(rejecting.id, { status: "rejected", reason }), "Details rejected")} />}
    </>
  )
}

function Withdrawals() {
  const [status, setStatus] = useState("REQUESTED")
  const [page, setPage] = useState(1)
  const [asking, setAsking] = useState(null)
  const fetcher = useCallback(() => creatorsAdminAPI.getWithdrawals({ status, page }), [status, page])
  const { data, loading, load } = useLoad(fetcher, "Failed to load withdrawals")
  const { run } = useAction(load)
  const resolve = (w, body, done) => run(w.id, () => creatorsAdminAPI.resolveWithdrawal(w.id, body), done)
  return (
    <>
      <Filter value={status} onChange={(s) => { setStatus(s); setPage(1) }} options={[["REQUESTED", "To pay"], ["PAID", "Paid"], ["REJECTED", "Rejected"]]} />
      {status === "REQUESTED" && <p className="text-sm text-slate-600 mb-3">Send the money from your bank first, then mark it paid with the transfer reference. Nothing is transferred from here.</p>}
      {loading ? <Loading /> : !data?.withdrawals?.length ? <Empty>Nothing here.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">{data.withdrawals.map((w) => (
          <div key={w.id} className="border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex justify-between gap-3"><p className="font-medium text-slate-900">@{w.creator.handle} <span className="font-normal text-slate-500">{w.creator.name}</span></p><p className="font-semibold text-slate-900">{formatCurrency(w.amount)}</p></div>
            {w.creator.status === "suspended" && <p className="text-sm text-red-700">This creator is suspended.</p>}
            {w.bank && <Bank kyc={w.bank} />}
            <p className="text-xs text-slate-500">Asked {formatDateTime(w.createdAt)}{w.processedAt ? ` · done ${formatDateTime(w.processedAt)}` : ""}</p>
            {(w.reference || w.note) && <p className="text-sm text-slate-700">{w.reference || w.note}</p>}
            {w.status === "REQUESTED" && <div className="flex gap-2">
              <button type="button" className={primary} onClick={() => setAsking([w, "PAID"])}>Mark paid</button>
              <button type="button" className={danger} onClick={() => setAsking([w, "REJECTED"])}>Reject</button>
            </div>}
          </div>))}</div>
      )}
      <Pager page={page} setPage={setPage} total={data?.total} pageSize={data?.pageSize} />
      {asking && (asking[1] === "PAID"
        ? <Ask title={`${formatCurrency(asking[0].amount)} sent to @${asking[0].creator.handle}?`} label="Bank transfer reference (UTR)" confirm="Mark paid" onClose={() => setAsking(null)} onConfirm={(reference) => resolve(asking[0], { status: "PAID", reference }, "Marked paid")} />
        : <Ask title="Reject this withdrawal" label="Reason (the creator sees this). The money goes back to their available balance." confirm="Reject" onClose={() => setAsking(null)} onConfirm={(note) => resolve(asking[0], { status: "REJECTED", note }, "Withdrawal rejected")} />)}
    </>
  )
}

const FIELDS = [
  ["stylistPercent", "Stylist commission (%)", "3 or more approved posts"],
  ["maestroPercent", "Maestro commission (%)", "6 photos and 2 videos"],
  ["trendsetterPercent", "Trendsetter commission (%)", "15 photos and 15 videos"],
  ["photoBonusCoins", "Coins for an approved photo", ""],
  ["videoBonusCoins", "Coins for an approved video", ""],
  ["bonusPostLimit", "Posts that earn the bonus", "Counted per creator"],
  ["clickCoins", "Coins per new product tap", "Each shopper counts once per product"],
  ["dailyClickLimit", "Most paid taps per day", "Per creator"],
  ["coinExpiryDays", "Coins expire after (days)", ""],
  ["attributionDays", "Sale window after a tap (days)", "The last creator tapped gets the sale"],
  ["minWithdrawal", "Smallest withdrawal (₹)", ""],
  ["minVideoSeconds", "Shortest video (seconds)", ""],
]

function SettingsTab() {
  const { data, loading, load } = useLoad(creatorsAdminAPI.getSettings, "Failed to load settings")
  const [form, setForm] = useState({})
  const { busy, run } = useAction(load)
  useEffect(() => { if (data) setForm(data) }, [data])
  if (loading && !data) return <Loading />
  if (!data) return <Empty>Settings could not be loaded.</Empty>
  const toggle = () => {
    if (!data.isEnabled && !window.confirm("Open GlamStream to all customers? They can then post, and earn coins and commission at the rates below.")) return
    run("switch", () => creatorsAdminAPI.updateSettings({ isEnabled: !data.isEnabled }), data.isEnabled ? "GlamStream is closed" : "GlamStream is open")
  }
  return (
    <form className="space-y-4 max-w-3xl" onSubmit={(e) => {
      e.preventDefault()
      run("save", () => creatorsAdminAPI.updateSettings(Object.fromEntries(FIELDS.map(([k]) => [k, form[k]]))), "Settings saved")
    }}>
      <div className="flex items-center justify-between gap-4 border border-slate-200 rounded-lg p-4">
        <div><p className="font-medium text-slate-900">GlamStream is {data.isEnabled ? "open" : "closed"}</p><p className="text-sm text-slate-600">{data.isEnabled ? "Customers can watch, post and earn." : "It is hidden in the app and nobody can earn."}</p></div>
        <button type="button" className={data.isEnabled ? danger : primary} disabled={busy === "switch"} onClick={toggle}>{data.isEnabled ? "Close" : "Open"}</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{FIELDS.map(([key, label, hint]) => (
        <label key={key} className="text-sm text-slate-700">{label}
          <input type="number" min="0" step={key.endsWith("Percent") ? "0.5" : "1"} required value={form[key] ?? ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={`${input} mt-1`} />
          {hint && <span className="text-xs text-slate-500">{hint}</span>}
        </label>))}</div>
      <p className="text-sm text-slate-600">Commission is paid by the platform, not taken from the seller. It becomes payable once the return period ends. New rates apply to taps from now on.</p>
      <button type="submit" className={primary} disabled={busy === "save"}>Save settings</button>
    </form>
  )
}

const VIEWS = { posts: Posts, comments: ReportedComments, categories: Categories, engagement: Engagement, creators: CreatorList, kyc: Kyc, withdrawals: Withdrawals, settings: SettingsTab }

/** GlamStream: review shopper posts, creators, their payouts and the programme's settings. */
export default function Creators() {
  const [tab, setTab] = useState("posts")
  const View = VIEWS[tab]
  return (
    <div className="p-2 lg:p-3 bg-slate-50 min-h-screen">
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
        <h1 className="text-lg font-semibold text-slate-900 mb-3">GlamStream & Glam Clan</h1>
        <div className="flex gap-1 border-b border-slate-200 mb-4 overflow-x-auto" role="tablist">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
              className={`px-3 py-2 text-sm whitespace-nowrap border-b-2 -mb-px ${tab === key ? "border-slate-900 text-slate-900 font-medium" : "border-transparent text-slate-500"}`}>{label}</button>
          ))}
        </div>
        <View />
      </div>
    </div>
  )
}
