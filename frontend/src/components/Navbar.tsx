import { Link, useNavigate, useLocation } from 'react-router-dom'

export default function Navbar() {
  const navigate = useNavigate()
  const location = useLocation()
  const email = localStorage.getItem('email') || ''

  function logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('email')
    navigate('/login')
  }

  const links = [
    { to: '/', label: 'Dashboard' },
    { to: '/history', label: 'History' },
  ]

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-gray-800 bg-gray-950/90 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 group">
          <span className="text-brand-400 text-xl">⬡</span>
          <span className="font-mono font-medium text-sm text-gray-100 group-hover:text-brand-400 transition-colors">
            Cost<span className="text-brand-400">Detective</span>
          </span>
        </Link>

        {/* Nav links */}
        <nav className="flex items-center gap-1">
          {links.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                location.pathname === to
                  ? 'text-brand-400 bg-brand-400/10'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {/* User */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-500 font-mono hidden sm:block">{email}</span>
          <button
            onClick={logout}
            className="text-xs px-3 py-1.5 rounded-md border border-gray-700 text-gray-400 hover:text-gray-200 hover:border-gray-500 transition-colors"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  )
}
