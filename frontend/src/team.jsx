import React, { useState } from "react";
import { UserPlus, Trash2, Building2 } from "lucide-react";
import { api } from "./api";
import { Form, Select, Avatar, Modal, Badge } from "./ui";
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
            Add member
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
      {admin && action && (
        <Modal
          title={
            action.add
              ? "Add member"
              : action.role
                ? "Change role"
                : "Remove member?"
          }
          close={close}
        >
          {action.add ? (
            <Form
              label="Add to workspace"
              save={(fields) => change("", "POST", fields)}
            >
              <label>
                Registered email
                <input
                  type="email"
                  name="email"
                  placeholder="teammate@company.com"
                  required
                  maxLength={254}
                />
              </label>
              <label>
                Role
                <Select items={["Member", "Admin"]} name="role" />
              </label>
              <small>
                Admins can manage members and rename this workspace.
              </small>
            </Form>
          ) : action.role ? (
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
