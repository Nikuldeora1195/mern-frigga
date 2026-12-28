import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Users,
  Plus,
  LogOut,
  Menu,
  AlertCircle,
  User,
  Building2,
} from "lucide-react";
import { api, all, useLoad } from "./api";
import { Form, Pending, Select, Avatar, Modal, Logo } from "./ui";
import Dashboard from "./dashboard";
import { List, Detail, Editor } from "./incidents";
import "./style.css";

function Auth() {
  const [register, toggle] = useState(false);
  return (
    <main className="auth">
      <section>
        <Logo />
        <h1>{register ? "Create your account" : "Welcome back"}</h1>
        <p>
          {register
            ? "Bring your team together in OpsDesk."
            : "Sign in to manage incidents with your team."}
        </p>
        <Form
          key={register}
          label={register ? "Create account" : "Sign in"}
          save={async (fields) => {
            const result = await api(
              "/auth/" + (register ? "register" : "login"),
              "POST",
              fields,
            );
            sessionStorage.token = result.token;
            location.reload();
          }}
        >
          {register && (
            <label>
              Full name
              <input name="displayName" required maxLength={200} />
            </label>
          )}
          <label>
            Email
            <input type="email" name="email" required />
          </label>
          <label>
            Password
            <input type="password" name="password" required minLength={8} />
          </label>
        </Form>
        <button className="link" onClick={() => toggle(!register)}>
          {register
            ? "Already registered? Sign in"
            : "New to OpsDesk? Create an account"}
        </button>
      </section>
    </main>
  );
}
function Members({ workspace, base, rows, refresh, notify }) {
  const admin = workspace.role === "Admin";
  async function change(path, method, fields) {
    await api(base + path, method, fields);
    refresh();
    notify("Workspace updated");
  }
  return (
    <section>
      <h2>{workspace.name}</h2>
      {admin && (
        <>
          <Form label="Rename workspace" save={(f) => change("", "PATCH", f)}>
            <input
              name="name"
              aria-label="Workspace name"
              defaultValue={workspace.name}
              required
              maxLength={200}
            />
          </Form>
          <h2>Add a registered user</h2>
          <Form label="Add member" save={(f) => change("/members", "POST", f)}>
            <input
              type="email"
              name="email"
              placeholder="Email address"
              required
            />
            <Select name="role" items={["Member", "Admin"]} />
          </Form>
        </>
      )}
      <h2>Members ({rows.length})</h2>
      {rows.map(({ user, role }) => {
        async function update(value) {
          if (
            confirm(
              (value ? "Change role for " : "Remove ") + user.displayName + "?",
            )
          )
            try {
              await change(
                "/members/" + user.id,
                value ? "PATCH" : "DELETE",
                value ? { role: value } : undefined,
              );
            } catch (e) {
              notify(e.message);
            }
        }
        return (
          <article className="row" key={user.id}>
            <div>
              {user.displayName}
              <small>{user.email}</small>
            </div>
            {admin ? (
              <>
                <Select
                  value={role}
                  name="role"
                  items={["Member", "Admin"]}
                  onChange={(e) => update(e.target.value)}
                />
                <button className="outline" onClick={() => update()}>
                  Remove
                </button>
              </>
            ) : (
              role
            )}
          </article>
        );
      })}
    </section>
  );
}
function App() {
  const state = useLoad("account", () =>
    Promise.all([api("/auth/me"), all("/workspaces")]),
  );
  const [selected, choose] = useState(""),
    [modal, show] = useState(""),
    [menu, expand] = useState(false),
    [view, set] = useState("Overview"),
    [id, select] = useState(""),
    [toast, notify] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => notify(""), 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  const [user, spaces] = state.data || [null, []],
    workspace = spaces.find((w) => w.id === selected) || spaces[0];
  const base = "/workspaces/" + workspace?.id;
  const team = useLoad(base, () =>
    workspace ? all(base + "/members") : Promise.resolve([]),
  );
  if (!user) return <Pending state={state} />;
  const members = team.data?.map((m) => m.user);
  function go(page, incident = "") {
    set(page);
    select(incident);
    expand(false);
    show("");
  }
  const open = (value) => go("Incidents", value);
  async function logout() {
    try {
      await api("/auth/logout", "POST");
    } finally {
      sessionStorage.removeItem("token");
      location.reload();
    }
  }
  const create = (
    <Form
      label="Create workspace"
      save={async (f) => {
        const w = await api("/workspaces", "POST", f);
        state.refresh();
        choose(w.id);
        go("Overview");
      }}
    >
      <label>
        Workspace name
        <input name="name" required maxLength={200} />
      </label>
    </Form>
  );
  if (!workspace)
    return (
      <main className="auth">
        <section>
          <Logo />
          <h1>Your first workspace</h1>
          {create}
          <button className="link" onClick={state.refresh}>
            Check for membership
          </button>
          <button className="plain" onClick={logout}>
            Sign out
          </button>
        </section>
      </main>
    );
  const props = { base, members, open, notify };
  return (
    <>
      <aside className={menu ? "visible" : ""}>
        <Logo />
        <Select
          placeholder={undefined}
          aria-label="Workspace"
          items={spaces.map((w) => ({ ...w, displayName: w.name }))}
          value={workspace.id}
          onChange={(e) => {
            choose(e.target.value);
            go("Overview");
          }}
        />
        <button onClick={() => show("Workspace")}>
          <Plus /> Create workspace
        </button>
        <small>WORKSPACE</small>
        {[
          ["Overview", LayoutDashboard],
          ["Incidents", AlertCircle],
          ["Team", Users],
          ["Profile", User],
        ].map(([label, Icon]) => (
          <button
            className={view === label ? "active" : ""}
            key={label}
            onClick={() => go(label)}
          >
            <Icon />
            {label}
          </button>
        ))}
        <footer>
          <button onClick={() => go("Profile")}>
            <Avatar name={user.displayName} />
            {user.displayName}
          </button>
          <button onClick={logout}>
            <LogOut /> Sign out
          </button>
        </footer>
      </aside>
      {menu && <div className="veil" onClick={() => expand(false)} />}
      <main className="workspace" key={base}>
        <header>
          <button
            aria-label="Menu"
            className="plain mobile"
            onClick={() => expand(true)}
          >
            <Menu />
          </button>
          <Building2 />
          {workspace.name} / {view}
          <button className="plain" onClick={() => go("Profile")}>
            <Avatar name={user.displayName} />
          </button>
        </header>
        <div className="content">
          <div className="row">
            <h1>{id ? "Incident details" : view}</h1>
            {members && ["Overview", "Incidents"].includes(view) && (
              <button onClick={() => show("Incident")}>
                <Plus />
                New incident
              </button>
            )}
          </div>
          {!members ? (
            <Pending state={team} />
          ) : view === "Overview" ? (
            <Dashboard {...props} list={() => open("")} />
          ) : view === "Team" ? (
            <Members
              {...props}
              workspace={workspace}
              rows={team.data}
              refresh={() => {
                state.refresh();
                team.refresh();
              }}
            />
          ) : view === "Profile" ? (
            <section>
              <Avatar name={user.displayName} />
              <h2>{user.displayName}</h2>
              <p>{user.email}</p>
              {workspace.name} · {workspace.role}
              <p>Joined {new Date(user.createdAt).toLocaleDateString()}</p>
              <button onClick={logout}>Sign out</button>
            </section>
          ) : id ? (
            <Detail {...props} key={id} id={id} back={() => open("")} />
          ) : (
            <List {...props} />
          )}
        </div>
      </main>
      {modal === "Workspace" && (
        <Modal title="New workspace" close={() => show("")}>
          {create}
        </Modal>
      )}
      {modal === "Incident" && members && (
        <Editor
          {...props}
          close={() => show("")}
          done={(value) => {
            open(value);
            notify("Incident created");
          }}
        />
      )}
      {toast && <div role="status">{toast}</div>}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  sessionStorage.token ? <App /> : <Auth />,
);
