import type { ButtonHTMLAttributes, ComponentType } from 'react'
import type { IconProps } from './icons'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-canvas',
  secondary: 'bg-surface text-ink border border-control',
  ghost: 'text-ink',
  danger: 'text-danger border border-danger',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  icon?: ComponentType<IconProps>
}

/** `type` defaults to "button"; pass type="submit" inside forms. */
export function Button({ variant = 'primary', icon: Icon, className = '', children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 font-semibold transition-transform active:scale-[0.98] disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {Icon && <Icon size={20} />}
      {children}
    </button>
  )
}

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'> {
  /** Read by screen readers; say what it acts on, e.g. "Excluir Pagar conta". */
  label: string
  icon: ComponentType<IconProps>
}

/** Icon-only button, always 44px or more. */
export function IconButton({ label, icon: Icon, className = '', ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`grid size-11 shrink-0 place-items-center rounded-full transition-transform active:scale-90 disabled:opacity-40 ${className}`}
      {...rest}
    >
      <Icon size={22} />
    </button>
  )
}
