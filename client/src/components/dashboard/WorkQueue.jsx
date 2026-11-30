import PropTypes from 'prop-types'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card'

export default function WorkQueue({ title = 'Needs your attention', description, items }) {
  return (
    <Card className="border-border shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-3">
        {items.map((item) => (
          <Link key={item.label} to={item.to} className="group flex min-w-0 items-start justify-between gap-3 rounded-lg border border-border p-4 transition-colors hover:border-deep-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">{item.label}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.detail}</p>
              {item.count !== undefined && <p className="mt-3 text-2xl font-bold tabular-nums text-foreground">{item.count}<span className="ml-2 text-xs font-normal text-muted-foreground">{item.unit || 'pending'}</span></p>}
            </div>
            <ArrowRight size={16} className="mt-0.5 shrink-0 text-muted-foreground group-hover:text-deep-400" aria-hidden="true" />
          </Link>
        ))}
      </CardContent>
    </Card>
  )
}
WorkQueue.propTypes = {
  title: PropTypes.string,
  description: PropTypes.string,
  items: PropTypes.arrayOf(PropTypes.shape({ to: PropTypes.string.isRequired, label: PropTypes.string.isRequired, detail: PropTypes.string.isRequired, count: PropTypes.number, unit: PropTypes.string })).isRequired,
}
