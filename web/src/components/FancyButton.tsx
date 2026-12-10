import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

type Common = { children: string; to?: string; href?: string; onClick?: () => void; className?: string; wide?: boolean };

/** One element for a button, a router link or a plain link, so the three looks below work for all of them. */
function Base({ to, href, onClick, className, children }: { to?: string; href?: string; onClick?: () => void; className?: string; children: ReactNode }) {
  if (to) return <Link className={className} to={to} onClick={onClick}>{children}</Link>;
  if (href) return <a className={className} href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
  return <button type="button" className={className} onClick={onClick}>{children}</button>;
}

/** The main action: it fills from the left and an arrow slides in beside the label. */
export function ArrowButton({ children, wide, className = "", ...rest }: Common) {
  return (
    <Base {...rest} className={`fbtn af${wide ? " wide" : ""} ${className}`}>
      <span className="fb-label">{children}</span><ArrowRight className="af-arrow" size={16} aria-hidden="true" />
    </Base>
  );
}

/** An outlined pill that turns into a rounded square and fills from a circle, with the arrow changing sides. */
export function FlowButton({ children, wide, className = "", ...rest }: Common) {
  return (
    <Base {...rest} className={`fbtn fl${wide ? " wide" : ""} ${className}`}>
      <ArrowRight className="fl-in" size={16} aria-hidden="true" />
      <span className="fb-label">{children}</span>
      <ArrowRight className="fl-out" size={16} aria-hidden="true" />
      <span className="fl-dot" aria-hidden="true" />
    </Base>
  );
}

/** A quiet pill with a small dot; on hover the dot spreads over the whole button and the label slides to an arrow. */
export function HoverButton({ children, wide, className = "", ...rest }: Common) {
  return (
    <Base {...rest} className={`fbtn hv${wide ? " wide" : ""} ${className}`}>
      <span className="hv-dot" aria-hidden="true" />
      <span className="hv-a">{children}</span>
      <span className="hv-b" aria-hidden="true">{children}<ArrowRight size={15} /></span>
    </Base>
  );
}
