import { photo } from "@/lib/photo.ts";
import { Icon } from "./Icon";
import { displayName, isAdmin, isModerator, staffAreas, type Viewer } from "@/lib/auth";
import { opens } from "@/lib/staff.ts";
import { navCounts } from "@/lib/nav-counts";
import { env } from "@/lib/env";

type Item = { href: string; icon: string; label: string };

const AREAS: Record<"account" | "host" | "moderate", Item[]> = {
  account: [
    { href: "/account", icon: "calendar", label: "My trips" },
    { href: "/account/profile", icon: "user", label: "My profile" },
    { href: "/messages", icon: "inbox", label: "Messages" },
    { href: "/wishlist", icon: "heart", label: "Wishlist" },
    { href: "/account/questions", icon: "chat", label: "My questions" },
    { href: "/account/settings", icon: "settings", label: "Settings" },
  ],
  host: [
    { href: "/host", icon: "chart", label: "Overview" },
    { href: "/host/bookings", icon: "users", label: "Bookings & guests" },
    { href: "/messages", icon: "inbox", label: "Messages" },
    { href: "/host/retreats", icon: "home", label: "Retreats" },
    { href: "/host/teachers", icon: "user", label: "Teachers" },
    { href: "/host/venues", icon: "pin", label: "Venues & rooms" },
    { href: "/host/payouts", icon: "tag", label: "Payouts" },
    { href: "/host/verification", icon: "shield", label: "Verification" },
    { href: "/host/profile", icon: "settings", label: "Profile" },
    { href: "/host/merch", icon: "gift", label: "Merch" },
  ],
  moderate: [
    { href: "/moderate", icon: "shield", label: "Review queue" },
    { href: "/moderate/hosts", icon: "users", label: "Hosts & verification" },
    { href: "/moderate/retreats", icon: "home", label: "Retreats" },
    { href: "/moderate/changes", icon: "edit", label: "Host changes" },
    { href: "/moderate/pictures", icon: "eye", label: "Pictures" },
    { href: "/moderate/bookings", icon: "tag", label: "Bookings & escrow" },
    { href: "/moderate/vouchers", icon: "gift", label: "Gift vouchers" },
    { href: "/moderate/community", icon: "chat", label: "Community" },
    { href: "/moderate/issues", icon: "book", label: "Magazine issues" },
    { href: "/moderate/ads", icon: "tag", label: "Ads desk" },
    { href: "/moderate/magazine", icon: "edit", label: "Journal" },
    { href: "/moderate/merch", icon: "gift", label: "Merch" },
    { href: "/moderate/reports", icon: "info", label: "Reports" },
    { href: "/moderate/flagged", icon: "inbox", label: "Flagged messages" },
    { href: "/moderate/contact", icon: "mail", label: "Contact messages" },
    { href: "/moderate/rules", icon: "check", label: "Moderator list" },
    { href: "/moderate/activity", icon: "clock", label: "Activity log" },
    { href: "/moderate/team", icon: "user", label: "Team & access" },
  ],
};

export async function SideNav({ viewer, current, area }: { viewer: Viewer; current: string; area: keyof typeof AREAS }) {
  const counts = await navCounts(viewer, area);
  // Staff only see the areas an admin has ticked for them.
  const boss = isAdmin(viewer), areas = staffAreas(viewer);
  const items = area === "moderate" ? AREAS.moderate.filter((i) => opens(i.href, areas, boss) && (i.href !== "/moderate/vouchers" || env.giftVouchers)).map((i) => (i.href === "/moderate/activity" && !boss ? { ...i, label: "My activity" } : i)) : AREAS[area];
  const name = area === "host" && viewer.host ? viewer.host.name : displayName(viewer.profile, true);
  const sub = area === "host" ? `Host · ${viewer.host?.verification_status}` : area === "moderate" ? viewer.profile.roles.filter((r) => r === "admin" || r === "moderator").join(", ") : viewer.email;
  return (
    <nav className="side-nav" aria-label="Account">
      <div className="who">
        {viewer.profile.photo_url && area !== "host" ? <img className="av" {...photo(viewer.profile.photo_url, "48px", "1:1")} alt="" /> : (
          <span className="av" style={area === "host" ? { background: "var(--forest-2)" } : undefined}>{name.charAt(0).toUpperCase()}</span>
        )}
        <div><strong>{name}</strong><small>{sub}</small></div>
      </div>
      {items.map((i) => (
        <a key={i.href} href={i.href} aria-current={i.href === current ? "page" : undefined}><Icon name={i.icon} /> {i.label}{counts[i.href] ? <span className="count">{counts[i.href] > 99 ? "99+" : counts[i.href]}<span className="visually-hidden"> waiting</span></span> : null}</a>
      ))}
      <hr className="divider" style={{ margin: "8px 0" }} />
      {area !== "account" && <a href="/account"><Icon name="user" /> My trips</a>}
      {area !== "host" && (area !== "moderate" || viewer.host) && <a href={viewer.host ? "/host" : "/host/apply"}><Icon name="home" /> {viewer.host ? "Host dashboard" : "Become a host"}</a>}
      {area === "account" && (isModerator(viewer) || viewer.needsCode) && <a href="/moderate"><Icon name="shield" /> Moderate</a>}
      <a href="/auth/signout"><Icon name="logout" /> Sign out</a>
    </nav>
  );
}
