import * as React from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'border border-border bg-card text-foreground',
        primary: 'border border-border bg-card text-foreground',
        secondary: 'border border-border bg-card text-foreground',
        destructive: 'border border-border bg-card text-foreground',
        success: 'border border-border bg-card text-foreground',
        warning: 'border border-border bg-card text-foreground',
        info: 'border border-border bg-card text-foreground',
        purple: 'border border-border bg-card text-foreground',
        outline: 'border border-border bg-card text-foreground',
        solidBlue: 'border border-border bg-card text-foreground',
        solidEmerald: 'border border-border bg-card text-foreground',
        solidAmber: 'border border-border bg-card text-foreground',
        solidRose: 'border border-border bg-card text-foreground',
        solidSlate: 'border border-border bg-card text-foreground',
        solidPurple: 'border border-border bg-card text-foreground',
      },
    },
    defaultVariants: {
      variant: 'outline',
    },
  }
)

const Badge = React.forwardRef(({ className, variant, ...props }, ref) => (
  <span
    ref={ref}
    className={cn(badgeVariants({ variant }), className)}
    {...props}
  />
))
Badge.displayName = 'Badge'

export { Badge, badgeVariants }
