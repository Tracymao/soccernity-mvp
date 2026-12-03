// Primary CTA button for the auth flow. Same navy-fill treatment as the
// site Header's Login button (src/layout/Header.css .sn-header__login-button)
// for brand consistency, sized to match the Figma "Button" node (e.g.
// 409:1276) instead.
import type { ButtonHTMLAttributes } from "react";
import "../../styles/authForm.css";
import "./Auth.css";

interface AuthButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  /** Label while loading. Without one the button keeps its own label beside the spinner. */
  loadingLabel?: string;
}

export default function AuthButton({ loading, loadingLabel, disabled, children, ...rest }: AuthButtonProps) {
  return (
    <button className="sn-auth-button" disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && loadingLabel ? loadingLabel : children}
    </button>
  );
}
