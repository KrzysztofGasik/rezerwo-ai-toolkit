import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost";

export function Button({ children, type = "button", variant = "primary", className, ...props }: { children: ReactNode; type?: "button" | "submit"; variant?: ButtonVariant } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={["btn", `btn-${variant}`, className].filter(Boolean).join(" ")} {...props}>{children}</button>;
}

export function Card({ children, title, subtitle, actions, className }: { children: ReactNode; title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; className?: string }) {
  return <section className={["card", className].filter(Boolean).join(" ")}>
    {(title || actions) && <header className="card-header"><div>{title && <h2>{title}</h2>}{subtitle && <p className="muted">{subtitle}</p>}</div>{actions}</header>}
    {children}
  </section>;
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <label className="field"><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: BadgeTone }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Table({ columns, children, empty }: { columns: string[]; children: ReactNode; empty?: ReactNode }) {
  return <div className="table-wrap"><table className="table">
    <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table>{empty}</div>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return <div className="stat"><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong>{hint && <span className="stat-hint">{hint}</span>}</div>;
}

export function AppHeader({ app, children }: { app: string; children?: ReactNode }) {
  return <header className="app-header"><div className="app-header-inner">
    <span className="brand"><span className="brand-mark" aria-hidden="true">R</span>Rezerwo<span className="brand-app">{app}</span></span>
    {children}
  </div></header>;
}
