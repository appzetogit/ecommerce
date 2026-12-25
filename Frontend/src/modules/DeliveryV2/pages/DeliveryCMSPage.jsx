import { useNavigate } from "react-router-dom"
import { useState, useEffect } from "react"
import { ArrowLeft, Lock, Loader2, Mail, Phone } from "lucide-react"
import { motion } from "framer-motion"
import api from "@store/api"
import { useCompanyName } from "@store/hooks/useCompanyName"
import { getSupportEmail } from "@store/utils/businessSettings"

export default function DeliveryCMSPage({ endpoint, title: defaultTitle, module = "DELIVERY" }) {
  const companyName = useCompanyName()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [pageData, setPageData] = useState({
    title: defaultTitle,
    content: '',
    email: '',
    mobile: ''
  })

  useEffect(() => {
    fetchPageData()
  }, [endpoint, module])

  const fetchPageData = async () => {
    try {
      setLoading(true)
      console.log(`[CMS] Fetching: ${endpoint}?module=${module}`)
      
      const response = await api.get(endpoint, {
        params: { module }
      })
      
      console.log(`[CMS] Response for ${endpoint}:`, response.data)
      
      const data = response.data?.data || response.data
      
      if (data && typeof data === 'object') {
        // If data is the legal object directly
        if ('content' in data) {
          setPageData({
            title: data.title || defaultTitle,
            content: data.content || '',
            email: data.email || '',
            mobile: data.mobile || ''
          })
        } 
        // If data is the result object from service { key, module, data: { ... } }
        else if (data.data && typeof data.data === 'object' && 'content' in data.data) {
          setPageData({
            title: data.data.title || defaultTitle,
            content: data.data.content || '',
            email: data.data.email || '',
            mobile: data.data.mobile || ''
          })
        }
      }
    } catch (error) {
      console.error(`[CMS] Error fetching data for ${endpoint}:`, error)
    } finally {
      setLoading(false)
    }
  }

  const isSupport = endpoint.includes('support') || Boolean(pageData.title?.toLowerCase().includes('support'))
  const supportEmail = pageData.email || getSupportEmail()

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-app-primary" />
          <p className="text-gray-500 font-bold tracking-wide text-xs">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white dark:bg-[#0a0a0a] overflow-x-hidden">
      <div className="bg-white dark:bg-zinc-900 border-b border-gray-200 dark:border-zinc-800 px-4 py-4 flex items-center gap-4 sticky top-0 z-10 shadow-sm">
        <button
          onClick={() => navigate(-1)}
          className="p-2 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-gray-600 dark:text-gray-400" />
        </button>
        <h1 className="text-lg font-app-display font-extrabold text-app-ink dark:text-white">{pageData.title || defaultTitle}</h1>
      </div>

      <div className="w-full px-5 py-6">
        <div className="max-w-4xl mx-auto">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
            {/* Contact details, only the ones that are set */}
            {isSupport && (supportEmail || pageData.mobile) ? (
              <div className="mb-8 grid grid-cols-1 gap-3 md:grid-cols-2">
                {supportEmail ? (
                  <a href={`mailto:${supportEmail}`} className="flex items-center gap-4 rounded-2xl bg-app-mist p-5 text-app-ink">
                    <Mail className="h-6 w-6 shrink-0 text-app-primary" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-[14px]">Email us</span>
                      <span className="block break-all text-[16px] font-bold">{supportEmail}</span>
                    </span>
                  </a>
                ) : null}
                {pageData.mobile ? (
                  <a href={`tel:${pageData.mobile}`} className="flex items-center gap-4 rounded-2xl bg-app-mist p-5 text-app-ink">
                    <Phone className="h-6 w-6 shrink-0 text-app-primary" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-[14px]">Call us</span>
                      <span className="block break-all text-[16px] font-bold">{pageData.mobile}</span>
                    </span>
                  </a>
                ) : null}
              </div>
            ) : null}

            {pageData.content ? (
              <div
                className="prose prose-sm prose-teal dark:prose-invert max-w-none text-gray-700 dark:text-gray-300"
                dangerouslySetInnerHTML={{ __html: pageData.content }}
              />
            ) : (
              <div className="text-center py-20">
                <Lock className="w-16 h-16 text-gray-100 dark:text-gray-800 mx-auto mb-4" />
                <p className="text-gray-400 font-medium">No additional content available at the moment.</p>
              </div>
            )}

            
            <p className="mt-12 pt-6 border-t border-gray-100 text-center text-app-muted text-[12px]">
              © {new Date().getFullYear()} {companyName}. All Rights Reserved.
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  )
}
