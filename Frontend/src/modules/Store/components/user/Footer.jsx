import { Link } from "react-router-dom"
import { Mail, Phone } from "lucide-react"
import { useState, useEffect } from "react"
import { getCachedSettings, loadBusinessSettings } from "@store/utils/businessSettings"
import { useCompanyName } from "@store/hooks/useCompanyName"
import brandMark from "@/config/brandMark"
import { useBusinessSettings } from "./desktop/useDesktopShell"

export default function Footer() {
  const companyName = useCompanyName()
  const { supportEmail, supportPhone } = useBusinessSettings()
  const currentYear = new Date().getFullYear()
  const [logoUrl, setLogoUrl] = useState(brandMark)

  // Load business settings logo
  useEffect(() => {
    const loadLogo = async () => {
      try {
        const cached = getCachedSettings()
        if (cached?.logo?.url) {
          setLogoUrl(cached.logo.url)
        } else {
          const settings = await loadBusinessSettings()
          if (settings?.logo?.url) {
            setLogoUrl(settings.logo.url)
          }
        }
      } catch (error) {
        // Silently fail, use default logo
      }
    }
    loadLogo()

    // Listen for business settings updates
    const handleSettingsUpdate = () => {
      const cached = getCachedSettings()
      if (cached?.logo?.url) {
        setLogoUrl(cached.logo.url)
      }
    }
    window.addEventListener('businessSettingsUpdated', handleSettingsUpdate)

    return () => {
      window.removeEventListener('businessSettingsUpdated', handleSettingsUpdate)
    }
  }, [])

  const footerLinks = {
    company: [
      { name: "About Us", href: "/user/help" },
      { name: "Careers", href: "/user/help" },
      { name: "Blog", href: "/user/help" },
      { name: "Press", href: "/user/help" },
    ],
    support: [
      { name: "Help Center", href: "/user/help" },
      { name: "Contact Us", href: "/user/help" },
      { name: "Privacy Policy", href: "/profile/privacy" },
      { name: "Terms of Service", href: "/profile/terms" },
    ],
    user: [
      { name: "My Account", href: "/user/profile" },
      { name: "My Orders", href: "/user/orders" },
      { name: "Favorites", href: "/user/profile/favorites" },
      { name: "Offers", href: "/user/offers" },
    ],
    sellers: [
      { name: "Partner With Us", href: "/user/help" },
      { name: "Seller Login", href: "/seller" },
      { name: "Delivery", href: "/delivery" },
    ],
  }

  return (
    <footer className="hidden md:block bg-app-primary-darker text-white mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 mb-8">
          {/* Brand Section */}
          <div className="lg:col-span-2 space-y-4">
            <div
              style={{
                animation: 'fadeInUp 0.5s ease-out'
              }}
            >
              <div className="flex items-center gap-2 mb-4">
                <img
                  src={logoUrl || brandMark}
                  alt="Company Logo"
                  className="h-10 w-10 rounded-full object-cover"
                  crossOrigin="anonymous"
                  onError={(e) => {
                    if (e.target.src !== brandMark) {
                      e.target.src = brandMark
                    }
                  }}
                />
                <span className="font-app-display text-2xl font-bold text-white">
                  {companyName}
                </span>
              </div>
              <p className="text-[#CFE5E3] text-sm leading-relaxed max-w-md">
                Many local stores in one place. Order from Shop by courier, or from Quick by a nearby rider.
              </p>
            </div>

            {/* Contact Info: only what the admin has really set */}
            {supportPhone || supportEmail ? (
              <div>
                {supportPhone ? (
                  <a href={`tel:${supportPhone.replace(/\s+/g, "")}`} className="flex min-h-10 items-center gap-2 text-[#CFE5E3] text-sm">
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    <span>{supportPhone}</span>
                  </a>
                ) : null}
                {supportEmail ? (
                  <a href={`mailto:${supportEmail}`} className="flex min-h-10 items-center gap-2 text-[#CFE5E3] text-sm">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>{supportEmail}</span>
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Company Links */}
          <div
          >
            <h3 className="font-bold text-lg mb-4 text-white">Company</h3>
            <ul>
              {footerLinks.company.map((link, index) => (
                <li key={index}>
                  <Link
                    to={link.href}
                    className="flex min-h-10 items-center text-sm text-[#CFE5E3] hover:text-app-pop"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Support Links */}
          <div
          >
            <h3 className="font-bold text-lg mb-4 text-white">Support</h3>
            <ul>
              {footerLinks.support.map((link, index) => (
                <li key={index}>
                  <Link
                    to={link.href}
                    className="flex min-h-10 items-center text-sm text-[#CFE5E3] hover:text-app-pop"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* User Links */}
          <div
          >
            <h3 className="font-bold text-lg mb-4 text-white">For You</h3>
            <ul>
              {footerLinks.user.map((link, index) => (
                <li key={index}>
                  <Link
                    to={link.href}
                    className="flex min-h-10 items-center text-sm text-[#CFE5E3] hover:text-app-pop"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div
          className="border-t border-white/20 pt-8 mt-8"
        >
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-[#8FBDB9] text-sm text-center md:text-left">
              © {currentYear} {companyName}. All rights reserved.
            </p>
          </div>
        </div>
      </div>
      <style>{`
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </footer>
  )
}

