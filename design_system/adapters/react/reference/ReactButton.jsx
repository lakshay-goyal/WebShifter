// Illustrative source; import the exported system CSS once in the application.
export function Button({ children, variant = 'primary', size, busy = false, disabled = false, type = 'button', className = '', ...props }) {
  return (
    <button {...props} className={`ss-button ${className}`} type={type}
      data-variant={variant} data-size={size}
      aria-busy={busy || undefined} disabled={disabled || busy}>
      {children}
    </button>
  );
}
