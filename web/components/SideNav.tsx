import { Icon } from "./Icon";
import type { Viewer } from "@/lib/auth";
import { isModerator } from "@/lib/auth";

type Item = { href: string; icon: string; label: string; count?: number };

export function SideNav({ viewer, current, area }: { viewer: Viewer; current: string; area: "account" | "host" | "moderate" }) {
  const items: Item[] =
    area === "host" ? [
      { href: "/host", icon: "chart", label: "Overview" },
      { href: "/host/retreats", icon: "home", label: "Retreats" },
      { href: "/host/bookings", icon: "calendar", label: "Bookings" },
      { href: "/host/payouts", icon: "tag", label: "Payouts" },
      { href: "/messages", icon: "inbox", label: "Messages" },
      { href: "/host/profile", icon: "settings", label: "Host profile" },
    ] : area === "moderate" ? [
      { href: "/moderate", icon: "shield", label: "Review queue" },
      { href: "/moderate/hosts", icon: "users", label: "Hosts" },
      { href: "/moderate/retreats", icon: "home", label: "All retreats" },
      { href: "/moderate/bookings", icon: "tag", label: "Bookings & escrow" },
      { href: "/moderate/contact", icon: "mail", label: "Contact messages" },
      { href: "/moderate/team", icon: "user", label: "Moderators" },
    ] : [
      { href: "/account", icon: "calendar", label: "My trips" },
      { href: "/messages", icon: "inbox", label: "Messages" },
      { href: "/account/settings", icon: "settings", label: "Settings" },
    ];
  const name = area === "host" && viewer.host ? viewer.host.name : viewer.profile.full_name || viewer.email;
  const sub = area === "host" ? `Host · ${viewer.host?.status}` : area === "moderate" ? viewer.profile.role : viewer.email;
  return (
    <nav className="side-nav" aria-label="Account">
      <div className="who"><span className="av" style={area === "host" ? { background: "var(--forest-2)" } : undefined}>{name.charAt(0).toUpperCase()}</span><div><strong>{name}</strong><small>{sub}</small></div></div>
      {items.map((i) => (
        <a key={i.href} href={i.href} aria-current={i.href === current ? "page" : undefined}><Icon name={i.icon} /> {i.label}{i.count ? <span className="count">{i.count}</span> : null}</a>
      ))}
      <hr className="divider" style={{ margin: "8px 0" }} />
      {area !== "account" && <a href="/account"><Icon name="user" /> My trips</a>}
      {area !== "host" && <a href={viewer.host ? "/host" : "/host/apply"}><Icon name="home" /> {viewer.host ? "Host dashboard" : "Become a host"}</a>}
      {area !== "moderate" && isModerator(viewer) && <a href="/moderate"><Icon name="shield" /> Moderate</a>}
      <a href="/auth/signout"><Icon name="logout" /> Sign out</a>
    </nav>
  );
}
