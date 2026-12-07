import { Link } from "@tanstack/react-router";
import { Compass, Ellipsis, Library, Plus, UserCircle } from "lucide-react";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { HOSTED_ROUTES } from "@/edition/routes";

interface MobileTabBarProps {
  pathname: string;
  showsProfile: boolean;
  profileRequiresSignIn: boolean;
  moreOpen: boolean;
  onSignIn: () => void;
  onLibrary: () => void;
  onMore: () => void;
}

const destinations = [
  { to: HOSTED_ROUTES.hub, label: "nav.discover", icon: Compass },
  { to: "/app/library", label: "nav.library", icon: Library },
  { to: "/app/worlds/create", label: "nav.create", icon: Plus },
  { to: "/app/profile", label: "nav.profile", icon: UserCircle },
] as const;

export function MobileTabBar({
  pathname, showsProfile, profileRequiresSignIn, moreOpen, onSignIn, onLibrary, onMore,
}: MobileTabBarProps) {
  const { t } = useTranslation();
  const tabs = showsProfile ? destinations : destinations.slice(0, 3);
  const selected = tabs.findIndex(({ to }) => pathname === to || pathname.startsWith(to + "/"));
  const moreSelected = moreOpen || /^\/app\/(settings|community|admin)(\/|$)/.test(pathname);
  return (
    <nav className="mobile-tabbar" aria-label={t("mobile.browse")} inert={moreOpen}>
      <div
        className="mobile-tabbar__rail"
        style={{ "--tab-count": tabs.length, "--tab-index": Math.max(0, selected) } as CSSProperties}
        data-selection={selected >= 0 && !moreOpen || undefined}
      >
        {tabs.map(({ to, label, icon: Icon }, index) => {
          const contents = <><Icon aria-hidden="true" /><span>{t(label)}</span></>;
          if (to === "/app/profile" && profileRequiresSignIn) {
            return <button key={to} type="button" className="mobile-tabbar__tab" onClick={onSignIn}>{contents}</button>;
          }
          return (
            <Link
              key={to}
              to={to}
              search={to === "/app/library" ? { worldId: undefined, view: undefined, assetId: undefined } : undefined}
              onClick={to === "/app/library" ? onLibrary : undefined}
              aria-current={selected === index ? "page" : undefined}
              className="mobile-tabbar__tab"
            >
              {contents}
            </Link>
          );
        })}
      </div>
      <button
        type="button"
        data-mobile-nav-trigger
        className="mobile-tabbar__more"
        data-selected={moreSelected || undefined}
        aria-haspopup="dialog"
        aria-expanded={moreOpen}
        aria-controls="mobile-more-sheet"
        onClick={onMore}
      >
        <Ellipsis aria-hidden="true" />
        <span>{t("nav.more")}</span>
      </button>
    </nav>
  );
}
