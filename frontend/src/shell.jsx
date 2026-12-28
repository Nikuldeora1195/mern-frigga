import React, { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  Users,
  Settings,
  Plus,
  LogOut,
  Menu,
  AlertCircle,
  User,
  PanelLeft,
  Moon,
  Sun,
  ChevronRight,
  ChevronDown,
  ChevronsUpDown,
  X,
} from "lucide-react";
import { Logo, Select, Avatar } from "./ui";

const initial =
  localStorage.getItem("opsdesk-theme") ||
  (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
document.documentElement.dataset.theme = initial;
export function Theme() {
  const [dark, set] = useState(
    document.documentElement.dataset.theme === "dark",
  );
  const label = dark ? "Use light theme" : "Use dark theme";
  return (
    <button
      className="plain icon"
      aria-label={label}
      title={label}
      onClick={() => {
        const theme = dark ? "light" : "dark";
        localStorage.setItem("opsdesk-theme", theme);
        document.documentElement.dataset.theme = theme;
        set(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}

export function Shell({
  workspace,
  spaces,
  choose,
  view,
  id,
  user,
  go,
  logout,
  create,
  newIncident,
  children,
}) {
  const [compact, toggle] = useState(
    localStorage.getItem("opsdesk-compact") === "true",
  );
  const drawer = useRef(),
    profile = useRef();
  function navigate(page) {
    drawer.current.close();
    profile.current.hidePopover();
    go(page);
  }
  useEffect(() => {
    const desktop = matchMedia("(min-width: 901px)");
    const close = () => drawer.current.close();
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);
  const navigation = (
    <>
      <div className="brand">
        <Logo />
        <button
          className="mobile plain"
          aria-label="Close navigation"
          onClick={() => drawer.current.close()}
        >
          <X />
        </button>
      </div>
      <div className="switcher" title={workspace.name}>
        <span>{workspace.name[0].toUpperCase()}</span>
        <b>{workspace.name}</b>
        <ChevronsUpDown />
        <Select
          aria-label="Workspace"
          items={spaces.map((w) => ({ ...w, displayName: w.name }))}
          value={workspace.id}
          onChange={(e) => {
            choose(e.target.value);
            navigate("Overview");
          }}
        />
      </div>
      <nav aria-label="Workspace navigation">
        <small>Workspace</small>
        {[
          ["Overview", LayoutDashboard],
          ["Incidents", AlertCircle],
          ["Team", Users],
          ["Settings", Settings],
        ].map(([label, Icon]) => (
          <button
            title={label}
            aria-label={label}
            aria-current={view === label ? "page" : undefined}
            key={label}
            onClick={() => navigate(label)}
          >
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <footer>
        <button
          title="Create workspace"
          aria-label="Create workspace"
          onClick={() => {
            drawer.current.close();
            create();
          }}
        >
          <Plus />
          <span>Create workspace</span>
        </button>
        <button
          title="Profile"
          aria-current={view === "Profile" ? "page" : undefined}
          aria-label="Profile"
          onClick={() => navigate("Profile")}
        >
          <User />
          <span>Profile</span>
        </button>
        <button aria-label="Sign out" title="Sign out" onClick={logout}>
          <LogOut />
          <span>Sign out</span>
        </button>
      </footer>
    </>
  );
  return (
    <div className={compact ? "shell compact" : "shell"}>
      <aside>{navigation}</aside>
      <dialog
        className="drawer"
        aria-label="Navigation"
        ref={drawer}
        onClick={(e) => {
          if (e.clientX > e.currentTarget.getBoundingClientRect().right)
            drawer.current.close();
        }}
      >
        {navigation}
      </dialog>
      <main className="workspace">
        <header>
          <button
            aria-label="Menu"
            className="plain mobile icon"
            onClick={() => drawer.current.showModal()}
          >
            <Menu />
          </button>
          <button
            className="plain desktop icon"
            aria-label="Toggle sidebar"
            title="Toggle sidebar"
            aria-expanded={!compact}
            onClick={() => {
              localStorage.setItem("opsdesk-compact", String(!compact));
              toggle(!compact);
            }}
          >
            <PanelLeft />
          </button>
          <nav className="crumb" aria-label="Breadcrumb">
            <button className="plain" onClick={() => navigate("Overview")}>
              {workspace.name}
            </button>
            <ChevronRight />
            {id ? (
              <>
                <button className="plain" onClick={() => navigate("Incidents")}>
                  {view}
                </button>
                <ChevronRight />
                Details
              </>
            ) : (
              view
            )}
          </nav>
          {id && (
            <button
              className="outline icon"
              aria-label="New incident"
              title="New incident"
              onClick={newIncident}
            >
              <Plus />
            </button>
          )}
          <Theme />
          <button
            aria-label="Account menu"
            className="plain account"
            popovertarget="profile"
          >
            <Avatar name={user.displayName} />
            <ChevronDown />
          </button>
          <div popover="auto" id="profile" ref={profile}>
            <b>{user.displayName}</b>
            <small>{user.email}</small>
            <button className="plain" onClick={() => navigate("Profile")}>
              <User />
              Profile
            </button>
            <button className="plain" onClick={logout}>
              <LogOut />
              Sign out
            </button>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
