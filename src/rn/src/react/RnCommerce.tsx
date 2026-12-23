import { forwardRef, useId, useState, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { cx } from "./cx";
import { RnSlidingPill } from "./RnSlidingPill";
import { useCommerceCount } from "./useCommerceCount";

export interface RnCommerceButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  tone?: "navy" | "outline";
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}
export const RnCommerceButton = forwardRef<HTMLButtonElement, RnCommerceButtonProps>(function RnCommerceButton({ loading = false, tone = "navy", leadingIcon, trailingIcon, disabled, children, className, type = "button", ...props }, ref) {
  return <span className="rn-commerce-bounce rn-commerce-bounce--inline"><button {...props} ref={ref} type={type} className={cx("rn-commerce-button", `rn-commerce-button--${tone}`, className)} disabled={disabled || loading} aria-busy={loading || undefined}>
    {loading ? <LoaderCircle className="rn-commerce-spinner" aria-hidden="true" /> : leadingIcon ? <span aria-hidden="true">{leadingIcon}</span> : null}<span>{children}</span>{!loading && trailingIcon ? <span aria-hidden="true">{trailingIcon}</span> : null}
  </button></span>;
});

export interface RnPillNavItem { id: string; label: string; badge?: string | number; href?: string; disabled?: boolean }
export interface RnPillNavProps {
  label?: string;
  items: readonly RnPillNavItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string) => void;
  className?: string;
}
export function RnPillNav({ label = "Navegação principal", items, value, defaultValue, onValueChange, className }: RnPillNavProps) {
  const [internal, setInternal] = useState(defaultValue ?? items.find((item) => !item.disabled)?.id);
  const selected = items.some((item) => item.id === (value ?? internal) && !item.disabled) ? value ?? internal : items.find((item) => !item.disabled)?.id;
  const select = (id: string) => { if (value === undefined) setInternal(id); onValueChange?.(id); };
  return <nav className={cx("rn-commerce-nav", className)} aria-label={label}><RnSlidingPill watch={`${selected}:${items.map((item) => `${item.id}:${item.label}:${item.badge}`).join("|")}`} />{items.map((item) => {
    const content = <>{item.label}{item.badge !== undefined ? <span className="rn-commerce-nav__badge">{item.badge}</span> : null}</>;
    const shared = { className: "rn-commerce-nav__item", "data-pill-active": item.id === selected, "aria-current": item.id === selected ? "page" as const : undefined };
    return item.href && !item.disabled ? <a {...shared} key={item.id} href={item.href} onClick={() => select(item.id)}>{content}</a> : <button {...shared} key={item.id} type="button" disabled={item.disabled} onClick={() => select(item.id)}>{content}</button>;
  })}</nav>;
}

export interface RnKpiItem { id: string; label: string; value: number; icon?: ReactNode; format?: (value: number) => string; unit?: string }
export interface RnKpiGroupProps { label?: string; items: readonly RnKpiItem[]; loading?: boolean; className?: string }
const numberFormat = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
function KpiValue({ item, index }: { item: RnKpiItem; index: number }) {
  const value = useCommerceCount(item.value, index * 60 + 150);
  const format = item.format ?? numberFormat.format;
  return <><span className="rn-sr-only">{format(item.value)}{item.unit}</span><span aria-hidden="true">{format(value)}{item.unit ? <span className="rn-commerce-kpi__unit">{item.unit}</span> : null}</span></>;
}
export function RnKpiGroup({ label = "Indicadores do período", items, loading = false, className }: RnKpiGroupProps) {
  return <section className={cx("rn-commerce-kpis", className)} aria-label={label} aria-busy={loading || undefined}>{items.map((item, index) => <span key={item.id} className="rn-commerce-bounce"><div className="rn-commerce-kpi" style={{ "--rn-commerce-index": index } as CSSProperties}>
    {item.icon ? <span className="rn-commerce-kpi__icon" aria-hidden="true">{item.icon}</span> : null}<dl><dt>{item.label}</dt><dd>{loading || !Number.isFinite(item.value) ? <span aria-label={loading ? "Carregando" : "Indisponível"}>—</span> : <KpiValue item={item} index={index} />}</dd></dl>
  </div></span>)}</section>;
}

export interface RnCommerceCardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> { title: string; subtitle?: string; counter?: number | string; action?: ReactNode; entryIndex?: number }
export function RnCommerceCard({ title, subtitle, counter, action, entryIndex = 0, className, children, ...props }: RnCommerceCardProps) {
  const id = useId();
  return <section {...props} className={cx("rn-commerce-card", className)} aria-labelledby={id} style={{ "--rn-commerce-index": entryIndex, ...props.style } as CSSProperties}>
    <header className="rn-commerce-card__header"><h2 id={id}>{title}{counter !== undefined ? <span className="rn-commerce-card__counter">{counter}</span> : null}</h2>{action}</header>{subtitle ? <p className="rn-commerce-card__subtitle">{subtitle}</p> : null}{children}
  </section>;
}

export interface RnCommerceLayoutProps extends HTMLAttributes<HTMLElement> { navigation?: ReactNode; brand?: ReactNode; title: string; emphasis?: string; description?: string; actions?: ReactNode; indicators?: ReactNode }
export function RnCommerceLayout({ navigation, brand, title, emphasis, description, actions, indicators, children, className, ...props }: RnCommerceLayoutProps) {
  return <section {...props} className={cx("rn-commerce", className)}><div className="rn-commerce__inner">
    {brand || navigation ? <header className="rn-commerce__topbar">{brand ? <div className="rn-commerce__brand">{brand}</div> : null}{navigation}</header> : null}
    <div className="rn-commerce__intro"><div>{description ? <p className="rn-commerce__description">{description}</p> : null}<h2 className="rn-commerce__title"><span>{title}</span>{emphasis ? <span>{emphasis}</span> : null}</h2></div>{actions ? <div className="rn-commerce__actions">{actions}</div> : null}</div>{indicators}{children}
  </div></section>;
}
