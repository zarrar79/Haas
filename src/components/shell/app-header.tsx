"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BiBarChartAlt2,
  BiChevronsLeft,
  BiMenu,
  BiMenuAltLeft,
} from "react-icons/bi";

import { AppBrandMark } from "@/components/shell/app-brand-mark";
import { GlobalSearchBar } from "@/components/shell/global-search-bar";
import { HeaderNavMenu } from "@/components/shell/header-nav-menu";
import { HeaderProfileMenu } from "@/components/shell/header-profile-menu";
import { NotificationsPanel } from "@/components/shell/notifications-panel";
import { useIsXlUp } from "@/lib/use-media-query";
import { useTheme } from "@/theme/theme-provider";
import { useUiPreferences } from "@/theme/ui-preferences";

type AppHeaderProps = {
  isPlatformOperator?: boolean;
  isEventOnlyAdmin?: boolean;
  userDisplayName?: string;
  userEmail?: string;
  onLogout?: () => void;
  isLoggingOut?: boolean;
};

const HEADER_ICON_BTN =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--input-bg)] text-[var(--text)] shadow-[var(--shadow-sm)] transition hover:bg-[var(--surface-hover)] sm:size-[42px]";

const LIVE_DASHBOARD_URL =
  process.env.NEXT_PUBLIC_LIVE_DASHBOARD_URL?.replace(/\/$/, "") ?? "";

const SEARCH_CLASS =
  "w-[16rem] shrink-0 sm:w-[20rem] xl:w-[24rem]";
/** Narrower search when sidebar is collapsed and tabs live in the header. */
const SEARCH_CLASS_HEADER_NAV =
  "w-[11rem] shrink-0 sm:w-[13rem] xl:w-[14rem]";

export function AppHeader({
  userDisplayName,
  userEmail,
  onLogout,
  isLoggingOut,
}: AppHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const {
    navPlacement,
    toggleNavPlacement,
    setMobileNavOpen,
    mobileNavOpen,
  } = useUiPreferences();

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const headerNavMode = navPlacement === "header";
  const isXlUp = useIsXlUp();

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  }

  return (
    <header className="relative sticky top-0 z-40 -mx-3 mb-3 flex shrink-0 flex-col overflow-visible border-b border-[var(--header-border)] bg-[var(--surface)]/90 px-3 backdrop-blur-md sm:-mx-6 sm:px-6 xl:-mx-8 xl:px-8">
      <div
        className={
          headerNavMode
            ? "grid min-h-14 min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:min-h-[var(--header-height)]"
            : "flex min-h-14 min-w-0 items-center gap-1.5 sm:min-h-[var(--header-height)] sm:gap-2"
        }
      >
        <div className="flex min-w-0 shrink-0 items-center gap-1.5 justify-self-start">
          {headerNavMode ? (
            <button
              type="button"
              className={`${HEADER_ICON_BTN} max-xl:hidden`}
              onClick={toggleNavPlacement}
              aria-label="Switch to sidebar"
              title="Switch to sidebar"
            >
              <BiMenuAltLeft className="text-lg" />
            </button>
          ) : (
            <button
              type="button"
              className={`${HEADER_ICON_BTN} max-xl:hidden`}
              onClick={toggleNavPlacement}
              aria-label="Switch to nav bar"
              title="Switch to nav bar"
            >
              <BiChevronsLeft className="text-lg" />
            </button>
          )}
          <button
            type="button"
            className={`${HEADER_ICON_BTN} xl:hidden`}
            onClick={() => setMobileNavOpen(!mobileNavOpen)}
            aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileNavOpen}
          >
            <BiMenu className="text-xl" />
          </button>

          {headerNavMode ? (
            <Link
              href="/home"
              className="mr-1 hidden items-center gap-2 xl:flex"
              aria-label="Colosseum Cyber Range home"
            >
              <AppBrandMark size={36} />
              <span className="whitespace-nowrap text-sm font-extrabold leading-none tracking-tight">
                <span className="text-[var(--accent)]">Colosseum</span>
                <span className="text-[var(--text)]"> Cyber Range</span>
              </span>
            </Link>
          ) : null}
        </div>

        {headerNavMode ? (
          <div className="hidden justify-self-center xl:flex">
            <HeaderNavMenu />
          </div>
        ) : (
          <div className="hidden min-w-0 flex-1 md:block" />
        )}

        <div className="relative flex min-w-0 shrink-0 items-center justify-end gap-1 justify-self-end sm:gap-1.5">
          <GlobalSearchBar
            className={`hidden md:block ${
              headerNavMode ? SEARCH_CLASS_HEADER_NAV : SEARCH_CLASS
            }`}
            placeholder="Search across all events…"
          />

          {LIVE_DASHBOARD_URL ? (
            <a
              href={LIVE_DASHBOARD_URL}
              className={`${HEADER_ICON_BTN} xl:hidden`}
              aria-label="Open live dashboard"
              title="Live dashboard"
            >
              <BiBarChartAlt2 className="text-lg" />
            </a>
          ) : null}
          {LIVE_DASHBOARD_URL ? (
            <a
              href={LIVE_DASHBOARD_URL}
              className="max-xl:hidden hidden items-center gap-1.5 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--input-bg)] px-2.5 py-2 text-sm font-semibold text-[var(--text)] shadow-[var(--shadow-sm)] transition hover:bg-[var(--surface-hover)] xl:inline-flex"
              title="Open live dashboard"
            >
              <BiBarChartAlt2 className="text-lg" />
              Live dashboard
            </a>
          ) : null}

          <NotificationsPanel
            hideTrigger={!isXlUp}
            iconButtonClassName={`${HEADER_ICON_BTN} relative`}
            open={notificationsOpen}
            onOpenChange={setNotificationsOpen}
          />

          <HeaderProfileMenu
            userDisplayName={userDisplayName}
            userEmail={userEmail}
            theme={theme}
            onToggleTheme={toggleTheme}
            onNotifications={() => setNotificationsOpen(true)}
            showNotificationsItem={!isXlUp}
            onFullscreen={toggleFullscreen}
            onLogout={onLogout}
            isLoggingOut={isLoggingOut}
          />
        </div>
      </div>

      <div className="flex min-w-0 justify-end border-t border-[var(--border)] py-2 md:hidden">
        <GlobalSearchBar
          className="w-[min(100%,24rem)]"
          placeholder="Search across all events…"
        />
      </div>
    </header>
  );
}
