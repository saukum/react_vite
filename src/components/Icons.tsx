import type { ReactNode, SVGProps } from 'react'

function Icon({ children, ...props }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  )
}

export const CartIcon = () => (
  <Icon>
    <path d="M3 4h2.2l2 11h10.2l1.8-8H6.2" />
    <circle cx="9" cy="19.5" r="1.3" />
    <circle cx="17" cy="19.5" r="1.3" />
  </Icon>
)

export const ChatIcon = () => (
  <Icon>
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5Z" />
    <path d="M8.5 8.5h7M8.5 11.5h4" />
  </Icon>
)

export const SunIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
  </Icon>
)

export const MoonIcon = () => (
  <Icon>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </Icon>
)

export const CloseIcon = () => (
  <Icon>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
)

export const PlusIcon = () => (
  <Icon width="16" height="16">
    <path d="M12 5v14M5 12h14" />
  </Icon>
)

export const MinusIcon = () => (
  <Icon width="16" height="16">
    <path d="M5 12h14" />
  </Icon>
)

export const SearchIcon = () => (
  <Icon>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </Icon>
)

export const StarIcon = () => (
  <Icon width="14" height="14" fill="currentColor" strokeWidth="0">
    <path d="m12 2.8 2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.7l-5.7 3.3 1.4-6.3L2.9 9.4l6.4-.7L12 2.8Z" />
  </Icon>
)

export const TruckIcon = () => (
  <Icon width="24" height="24">
    <path d="M2.5 6.5h11v10h-11zM13.5 10h4.2l3.8 3.2v3.3h-8" />
    <circle cx="7" cy="17.5" r="1.8" />
    <circle cx="17" cy="17.5" r="1.8" />
  </Icon>
)

export const GiftIcon = () => (
  <Icon width="24" height="24">
    <path d="M3.5 9h17v4h-17zM5 13h14v7.5H5zM12 9v11.5" />
    <path d="M12 9C9 9 7.5 7.8 7.5 6.3 7.5 4.8 9 4 10.2 4.8 11.3 5.5 12 9 12 9Zm0 0c3 0 4.5-1.200 4.500-2.700 0-1.500-1.500-2.300-2.700-1.500C12.700 5.500 12 9 12 9Z" />
  </Icon>
)

export const ReturnIcon = () => (
  <Icon width="24" height="24">
    <path d="M9 7 4.5 11.5 9 16" />
    <path d="M4.5 11.5H15a4.500 4.500 0 0 1 0 9h-3" />
  </Icon>
)

export const LogoMark = () => (
  <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" focusable="false">
    <rect x="12" y="1.500" width="8" height="5" rx="1.500" fill="currentColor" opacity=".55" />
    <circle cx="16" cy="19" r="11.500" fill="currentColor" />
    <path d="M8.500 17.500q7.500 4 15 0M9.500 22q6.500 3.500 13 0" stroke="var(--bg)" strokeWidth="1.600" strokeLinecap="round" fill="none" opacity=".55" />
  </svg>
)
