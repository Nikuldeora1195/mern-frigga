import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Plus, Info, X } from "lucide-react";
import { Shell, Theme } from "./shell";
import { api, all, useLoad } from "./api";
import { Form, Pending, Badge, Avatar, Modal, Logo } from "./ui";
import { Members, Settings } from "./team";
import Dashboard from "./dashboard";
import { List, Detail, Editor } from "./incidents";
import "./style.css";

const invitationToken = () =>
  new URLSearchParams(location.hash.slice(1)).get("invite");
function Auth() {
  const [reveal, setReveal] = useState(false);
  const [register, toggle] = useState(false);
  return (
    <main className="auth">
      <Theme />
      <section>
        <Logo />
        <h1>{register ? "Create your account" : "Welcome back"}</h1>
        <p>
          {register
            ? "Bring your team together in OpsDesk."
            : "Sign in to manage incidents with your team."}
        </p>
        {invitationToken() && (
          <p>Use the invited email to continue to your workspace invitation.</p>
        )}
        <Form
          key={register}
          label={register ? "Create account" : "Sign in"}
          save={async (fields) => {
            if (
              register &&
              new TextEncoder().encode(fields.password).length > 72
            )
              throw Error("Choose a shorter password (72 bytes maximum).");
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
              <input
                name="displayName"
                autoComplete="name"
                placeholder="Full name"
                required
                maxLength={200}
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@company.com"
              maxLength={254}
              required
            />
          </label>
          <label>
            Password
            <div className="password">
              <input
                type={reveal ? "text" : "password"}
                name="password"
                autoComplete={register ? "new-password" : "current-password"}
                required
                minLength={8}
              />
              <button
                type="button"
                className="plain"
                onClick={() => setReveal(!reveal)}
              >
                {reveal ? "Hide" : "Show"}
              </button>
            </div>
            {register && <small>Use at least 8 characters.</small>}
          </label>
        </Form>
        <button
          className="link"
          onClick={() => {
            setReveal(false);
            toggle(!register);
          }}
        >
          {register
            ? "Already registered? Sign in"
            : "New to OpsDesk? Create an account"}
        </button>
      </section>
    </main>
  );
}
function App() {
  const [invite, setInvite] = useState(invitationToken);
  useEffect(() => {
    const update = () => setInvite(invitationToken());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const state = useLoad("account", () =>
    Promise.all([api("/auth/me"), all("/workspaces")]),
  );
  const [selected, choose] = useState(""),
    [modal, show] = useState(""),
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
  if (invite) {
    function clear() {
      history.replaceState(null, "", location.pathname);
      setInvite(null);
    }
    return (
      <main className="auth">
        <Theme />
        <section>
          <Logo />
          <h1>Workspace invitation</h1>
          <p>
            Signed in as {user.email}. Accept only if you trust the sender and
            this is the invited email.
          </p>
          <Form
            label="Accept invitation"
            save={async () => {
              const result = await api("/invitations/accept", "POST", {
                token: invite,
              });
              choose(result.workspace);
              state.refresh();
              go("Overview");
              clear();
            }}
          />
          <button className="plain" onClick={logout}>
            Switch account
          </button>
          <button className="link" onClick={clear}>
            Dismiss invitation
          </button>
        </section>
      </main>
    );
  }
  if (!workspace)
    return (
      <main className="auth">
        <Theme />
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
      <Shell
        {...{ workspace, spaces, choose, user, view, id, go, logout }}
        create={() => show("Workspace")}
        newIncident={() => show("Incident")}
      >
        <div className="content" key={base}>
          {!id && (
            <div className="row">
              <div>
                <h1>{view}</h1>
                {!id && view === "Overview" && (
                  <small>
                    Incident response across all services · All time
                  </small>
                )}
              </div>
              {members && ["Overview", "Incidents"].includes(view) && (
                <button onClick={() => show("Incident")}>
                  <Plus />
                  New incident
                </button>
              )}
            </div>
          )}
          {!members ? (
            <Pending state={team} />
          ) : view === "Overview" ? (
            <Dashboard {...props} list={() => open("")} />
          ) : view === "Settings" ? (
            <Settings
              {...props}
              workspace={workspace}
              refresh={state.refresh}
              create={() => show("Workspace")}
            />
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
            <section className="profile">
              <div className="owner">
                <Avatar name={user.displayName} />
                <div>
                  <h2>{user.displayName}</h2>
                  <span>{user.email}</span>
                </div>
              </div>
              <dl>
                <div>
                  <dt>Workspace</dt>
                  <dd>{workspace.name}</dd>
                </div>
                <div>
                  <dt>Role</dt>
                  <dd>
                    <Badge value={workspace.role} />
                  </dd>
                </div>
                <div>
                  <dt>Joined</dt>
                  <dd>{new Date(user.createdAt).toLocaleDateString()}</dd>
                </div>
              </dl>
              <button className="outline" onClick={logout}>
                Sign out
              </button>
            </section>
          ) : id ? (
            <Detail {...props} key={id} id={id} back={() => open("")} />
          ) : (
            <List {...props} />
          )}
        </div>
      </Shell>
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
      {toast && (
        <div role="status">
          <Info />
          {toast}
          <button
            className="plain"
            aria-label="Dismiss"
            onClick={() => notify("")}
          >
            <X />
          </button>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  sessionStorage.token ? <App /> : <Auth />,
);
