import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Pencil } from "lucide-react";
import { api, all, useLoad } from "./api";
import {
  Form,
  Modal,
  Select,
  Pending,
  Timeline,
  Badge,
  date,
  statuses,
  levels,
} from "./ui";
export function Table({ rows, open }) {
  return rows.length ? (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {["Incident", "Severity", "Status", "Assignee", "Created"].map(
              (x) => (
                <th key={x}>{x}</th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i.id} onClick={() => open(i.id)}>
              <td>
                <button className="link">{i.title}</button>
                <small>
                  {i.reference} · {i.affectedService}
                </small>
              </td>
              <td>
                <Badge value={i.severity} />
              </td>
              <td>
                <Badge value={i.status} />
              </td>
              <td>{i.assignee?.displayName || "Unassigned"}</td>
              <td>{date(i.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p>No incidents to display.</p>
  );
}
export function List({ base, members, open, version }) {
  const [query, set] = useState({ page: 1, limit: 10 });
  const filter = (e) =>
    set({ ...query, page: 1, [e.target.name]: e.target.value.trim() });
  const path = base + "/incidents?" + new URLSearchParams(query);
  const state = useLoad(path + ":" + version, () => api(path));
  return (
    <section>
      <div className="tools">
        <input
          type="search"
          placeholder="Search title, service or ID"
          name="search"
          maxLength={200}
          onChange={filter}
        />
        <Select
          placeholder="All statuses"
          name="status"
          items={statuses}
          onChange={filter}
        />
        <Select
          placeholder="All severities"
          name="severity"
          items={levels}
          onChange={filter}
        />
        <Select
          placeholder="All assignees"
          name="assigneeId"
          items={members}
          onChange={filter}
        />
      </div>
      {state.data ? (
        <>
          <Table rows={state.data.data} open={open} />
          <div className="row">
            <button
              className="outline"
              disabled={query.page === 1}
              onClick={() => set({ ...query, page: query.page - 1 })}
            >
              Previous
            </button>
            Page {query.page} · {state.data.pagination.total} results
            <button
              className="outline"
              disabled={query.page * 10 >= state.data.pagination.total}
              onClick={() => set({ ...query, page: query.page + 1 })}
            >
              Next
            </button>
          </div>
        </>
      ) : (
        <Pending state={state} />
      )}
    </section>
  );
}
export function Editor({ base, members, close, done, item = {} }) {
  return (
    <Modal title={item.id ? "Edit incident" : "New incident"} close={close}>
      <Form
        label={item.id ? "Save changes" : "Create incident"}
        save={async (fields) => {
          fields.assigneeId ||= null;
          const result = await api(
            base + "/incidents" + (item.id ? "/" + item.id : ""),
            item.id ? "PATCH" : "POST",
            fields,
          );
          done(result.id);
        }}
      >
        <label>
          Title
          <input
            required
            name="title"
            maxLength={200}
            defaultValue={item.title}
          />
        </label>
        <label>
          Affected service
          <input
            required
            name="affectedService"
            maxLength={200}
            defaultValue={item.affectedService}
          />
        </label>
        <label>
          Description
          <textarea
            required
            name="description"
            maxLength={10000}
            defaultValue={item.description}
          />
        </label>
        <label>
          Severity
          <Select
            name="severity"
            items={levels}
            defaultValue={item.severity || "Medium"}
          />
        </label>
        <label>
          Assignee
          <Select
            name="assigneeId"
            placeholder="Unassigned"
            items={members}
            defaultValue={item.assignee?._id || ""}
          />
        </label>
      </Form>
    </Modal>
  );
}
export function Detail({ base, id, members, back, notify }) {
  const path = base + "/incidents/" + id;
  const state = useLoad(path, () =>
    Promise.all([api(path), all(path + "/comments"), all(path + "/activity")]),
  );
  const [edit, set] = useState(false);
  if (!state.data)
    return (
      <>
        <button onClick={back}>Back</button>
        <Pending state={state} />
      </>
    );
  const [i, comments, events] = state.data,
    next = statuses[statuses.indexOf(i.status) + 1];
  function saved(message) {
    set(false);
    notify(message);
    state.refresh();
  }
  return (
    <>
      <div className="row">
        <button className="plain" onClick={back}>
          <ArrowLeft />
          Incidents
        </button>
        <button className="outline" onClick={() => set(true)}>
          <Pencil /> Edit
        </button>
      </div>
      <section>
        <div className="row">
          <b>
            {i.reference} · {i.affectedService}
          </b>
          <Badge value={i.severity} />
          <Badge value={i.status} />
          {next && (
            <button
              onClick={async () => {
                if (confirm("Move " + i.reference + " to " + next + "?"))
                  try {
                    await api(path, "PATCH", { status: next });
                    saved("Status updated");
                  } catch (e) {
                    notify(e.message);
                  }
              }}
            >
              Move to {next}
              <ArrowRight />
            </button>
          )}
        </div>
        <h1>{i.title}</h1>
        <p>{i.description}</p>
        <small>
          Reported by {i.reporter.displayName} · {date(i.createdAt)} · Assigned
          to {i.assignee?.displayName || "Nobody"}{" "}
          {i.resolvedAt && " · Resolved " + date(i.resolvedAt)}{" "}
          {i.closedAt && " · Closed " + date(i.closedAt)}
        </small>
      </section>
      <div className="split">
        <section>
          <h2>Discussion</h2>
          {comments.length ? (
            comments.map((c) => (
              <article key={c.id}>
                <b>{c.author.displayName}</b> · {date(c.createdAt)}
                <p>{c.body}</p>
              </article>
            ))
          ) : (
            <p>No comments yet.</p>
          )}
          <Form
            label="Post comment"
            save={async (fields) => {
              await api(path + "/comments", "POST", fields);
              saved("Comment posted");
            }}
          >
            <textarea
              name="body"
              required
              maxLength={10000}
              placeholder="Share an update…"
            />
          </Form>
        </section>
        <section>
          <h2>Activity timeline</h2>
          <Timeline events={events} members={members} />
        </section>
      </div>
      {edit && (
        <Editor
          {...{ base, members }}
          item={i}
          close={() => set(false)}
          done={() => saved("Changes saved")}
        />
      )}
    </>
  );
}
