import React, { useState } from "react";
import { UserPlus, Trash2, Building2 } from "lucide-react";
import { api, all, useLoad } from "./api";
import { Form, Select, Avatar, Modal, Badge, Pending, date } from "./ui";
export function Settings({ workspace, base, refresh, notify, create }) {
  return (
    <section className="settings">
      <h2>
        <Building2 />
        Workspace settings
      </h2>
      {workspace.role === "Admin" ? (
        <Form
          key={workspace.name}
          label="Save workspace name"
          save={async (fields) => {
            await api(base, "PATCH", fields);
            refresh();
            notify("Workspace renamed");
          }}
        >
          <label>
            Workspace name
            <input
              name="name"
              required
              maxLength={200}
              defaultValue={workspace.name}
            />
          </label>
        </Form>
      ) : (
        <p>{workspace.name} · Only admins can rename this workspace.</p>
      )}
      <article>
        <h2>New workspace</h2>
        <p>Start a separate space with its own team and incidents.</p>
        <button className="outline" onClick={create}>
          Create workspace
        </button>
      </article>
    </section>
  );
}
export function Members({ workspace, base, rows, refresh, notify }) {
  const [action, set] = useState(null);
  const admin = workspace.role === "Admin";
  const close = () => set(null);
  async function change(path, method, fields) {
    await api(base + "/members" + path, method, fields);
    close();
    refresh();
    notify("Membership updated");
  }
  return (
    <section className="records team">
      <div className="row">
        <h2>Members ({rows.length})</h2>
        {admin && (
          <button onClick={() => set({ add: true })}>
            <UserPlus />
            Invite member
          </button>
        )}
      </div>
      <table aria-label="Workspace members">
        <thead>
          <tr>
            <th>Member</th>
            <th>Role</th>
            {admin && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ user, role }) => (
            <tr key={user.id}>
              <td>
                <div className="owner">
                  <Avatar name={user.displayName} />
                  <div>
                    <b>{user.displayName}</b>
                    <small>{user.email}</small>
                  </div>
                </div>
              </td>
              <td>
                <Badge value={role} />
              </td>
              {admin && (
                <td>
                  <div className="memberTools">
                    <button
                      className="outline"
                      onClick={() => set({ user, role })}
                    >
                      Change role
                    </button>
                    <button
                      className="plain icon"
                      title="Remove member"
                      aria-label={"Remove " + user.displayName}
                      onClick={() => set({ user })}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {admin && (
        <Invitations
          base={base}
          notify={notify}
          creating={action?.add}
          close={close}
        />
      )}
      {admin && action && !action.add && (
        <Modal
          title={action.role ? "Change role" : "Remove member?"}
          close={close}
        >
          {action.role ? (
            <Form
              label="Save role"
              save={(fields) => change("/" + action.user.id, "PATCH", fields)}
            >
              <label>
                Role for {action.user.displayName}
                <Select
                  name="role"
                  items={["Member", "Admin"]}
                  defaultValue={action.role}
                />
              </label>
              <small>
                Members can manage incidents. Admins can also manage team
                access.
              </small>
            </Form>
          ) : (
            <div className="destructive">
              <Form
                label="Remove member"
                save={() => change("/" + action.user.id, "DELETE")}
              >
                <p>
                  {action.user.displayName} ({action.user.email}) will lose
                  access to {workspace.name} and its incidents.
                </p>
                <button type="button" className="outline" onClick={close}>
                  Cancel
                </button>
              </Form>
            </div>
          )}
        </Modal>
      )}
    </section>
  );
}

function Invitations({ base, notify, creating, close }) {
  const path = base + "/invitations";
  const state = useLoad(path, () => all(path));
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  async function generate(fields) {
    const { token } = await api(path, "POST", fields);
    setLink(location.origin + location.pathname + "#invite=" + token);
    setMessage("");
    state.refresh();
  }
  function dismiss() {
    setLink("");
    close();
  }
  async function revoke(invite) {
    if (!confirm("Revoke invitation for " + invite.email + "?")) return;
    try {
      await api(path + "/" + invite.id, "DELETE");
      state.refresh();
      notify("Invitation revoked");
    } catch (e) {
      notify(e.message);
    }
  }
  return (
    <>
      {!state.data ? (
        <Pending state={state} />
      ) : (
        state.data.length > 0 && (
          <div className="invites">
            <h2>Pending invitations</h2>
            {state.data.map((i) => (
              <article className="row" key={i.id}>
                <div>
                  {i.email}
                  <small>
                    {i.role} · Expires {date(i.expiresAt)}
                  </small>
                </div>
                <button className="outline" onClick={() => revoke(i)}>
                  Revoke
                </button>
              </article>
            ))}
          </div>
        )
      )}
      {creating && (
        <Modal title="Invite member" close={dismiss}>
          {link ? (
            <>
              <p>
                Share only with the intended recipient through a trusted
                channel. This link is shown once and expires in 24 hours.
              </p>
              <input
                readOnly
                aria-label="Invitation link"
                value={link}
                onFocus={(e) => e.target.select()}
              />
              <div className="row">
                <button className="outline" onClick={dismiss}>
                  Done
                </button>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                      setMessage("Link copied");
                    } catch {
                      setMessage("Select and copy the link above.");
                    }
                  }}
                >
                  Copy link
                </button>
              </div>
              <small aria-live="polite">{message}</small>
            </>
          ) : (
            <Form label="Generate invitation" save={generate}>
              <label>
                Recipient email
                <input type="email" name="email" required maxLength={254} />
              </label>
              <label>
                Role
                <Select items={["Member", "Admin"]} name="role" />
              </label>
              <small>
                A new invitation replaces any previous link for this email.
                Admins can manage roles and workspace settings.
              </small>
            </Form>
          )}
        </Modal>
      )}
    </>
  );
}
