import PropTypes from 'prop-types'
import { Link } from 'react-router-dom'

export default function AuthSplitLayout({ headline, description, children }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground lg:flex-row">
      <aside className="flex flex-col justify-between bg-slate-900 px-6 py-6 text-white lg:min-h-screen lg:w-5/12 lg:px-12 lg:py-10">
        <Link to="/" aria-label="BlueSPACE academy home"><img src="/logo-white.png" alt="BlueSPACE Fintech Academy" className="h-8 w-auto" /></Link>
        <div className="hidden max-w-md py-16 lg:block"><p className="mb-5 text-xs font-semibold uppercase tracking-widest text-slate-300">BlueSPACE Fintech Academy</p><h1 className="text-3xl font-semibold leading-tight tracking-tight">{headline}</h1><p className="mt-5 text-sm leading-7 text-slate-300">{description}</p><div className="mt-10 border-t border-slate-700 pt-6 text-sm text-slate-300">Structured learning. Practical work. Clear feedback.</div></div>
        <p className="hidden text-xs text-slate-400 lg:block">Learners · Instructors · Partner companies</p>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">{children}</main>
    </div>
  )
}
AuthSplitLayout.propTypes = { headline: PropTypes.string.isRequired, description: PropTypes.string.isRequired, children: PropTypes.node.isRequired }
