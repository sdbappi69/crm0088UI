/**
 * The CRM0088 mark: an open "C" whose ends and centre are linked nodes, the client relationships the app keeps.
 * Drawn in currentColor, so it is white on the gradient tile and follows the theme anywhere else.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      <path d="M17.66 6.34A8 8 0 1 0 17.66 17.66" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M12 12L17.66 6.34M12 12L17.66 17.66" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
      <circle cx="17.66" cy="6.34" r="2" fill="currentColor" />
      <circle cx="17.66" cy="17.66" r="2" fill="currentColor" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    </svg>
  )
}
