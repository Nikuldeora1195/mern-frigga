import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Pencil,
  Search,
  Inbox,
  UserRound,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { api, all, useLoad } from "./api";
import {
  Form,
  Avatar,
  Empty,
  Modal,
  Select,
  Pending,
  Timeline,
  Badge,
  date,
  statuses,
  levels,
} from "./ui";
export function Table({ rows, open, filtered, clear }) {
  return rows.length ? (
    <div className="scroll">
      <table className="incidents" aria-label="Incidents">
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
            <tr
              className={i.severity === "Critical" ? "urgent" : ""}
              key={i.id}
              onClick={() => open(i.id)}
            >
              <td>
                <button className="link">{i.title}</button>
                <small>
                  <code>{i.reference}</code>
                  {i.affectedService && " · " + i.affectedService}
                </small>
              </td>
              <td>
                <Badge value={i.severity} />
              </td>
              <td>
                <Badge value={i.status} />
              </td>
              <td>
                <div className="owner">
                  {i.assignee ? (
                    <Avatar name={i.assignee.displayName} />
                  ) : (
                    <UserRound />
                  )}
                  {i.assignee?.displayName || "Unassigned"}
                </div>
              </td>
              <td>
                <time
                  dateTime={i.createdAt}
                  title={new Date(i.createdAt).toLocaleString()}
                >
                  {date(i.createdAt)}
                </time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty
      icon={Inbox}
      title={filtered ? "No matching incidents" : "No incidents yet"}
    >
      {filtered ? (
        <button className="link" onClick={clear}>
          Clear filters
        </button>
      ) : (
        "New incidents will appear here."
      )}
    </Empty>
  );
}
const initial = {
  page: 1,
  limit: 10,
  search: "",
  status: "",
  severity: "",
  assigneeId: "",
};
export function Incidents({ id, ...props }) {
  const [query, set] = useState(initial);
  return id ? (
    <Detail {...props} id={id} key={id} back={() => props.open("")} />
  ) : (
    <List {...props} query={query} set={set} />
  );
}
function List({ base, members, open, query, set }) {
  const filtered = Boolean(
    query.search || query.status || query.severity || query.assigneeId,
  );
  const clear = () => set(initial);
  const filter = (e) =>
    set({ ...query, page: 1, [e.target.name]: e.target.value });
  const path =
    base +
    "/incidents?" +
    new URLSearchParams({ ...query, search: query.search.trim() });
  const state = useLoad(path, () => api(path));
  const total = state.data?.pagination.total;
  return (
    <section className="records">
      <div className="tools">
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label="Search incidents"
            value={query.search}
            placeholder="Search title, service or ID"
            name="search"
            maxLength={200}
            onChange={filter}
          />
        </label>
        <Select
          value={query.status}
          placeholder="All statuses"
          name="status"
          items={statuses}
          onChange={filter}
        />
        <Select
          value={query.severity}
          placeholder="All severities"
          name="severity"
          items={levels}
          onChange={filter}
        />
        <Select
          value={query.assigneeId}
          placeholder="All assignees"
          name="assigneeId"
          items={members}
          onChange={filter}
        />
        {filtered && (
          <button className="link" onClick={clear}>
            Reset
          </button>
        )}
      </div>
      {state.data ? (
        <>
          <Table rows={state.data.data} {...{ open, filtered, clear }} />
          {total > 0 && (
            <div className="pages">
              <span>
                {(query.page - 1) * query.limit + 1}–
                {Math.min(query.page * query.limit, total)} of {total}
              </span>
              <button
                className="outline"
                disabled={query.page === 1}
                onClick={() => set({ ...query, page: query.page - 1 })}
              >
                <ChevronLeft />
                Previous
              </button>
              {query.page} / {Math.ceil(total / query.limit)}
              <button
                className="outline"
                disabled={
                  query.page * query.limit >= state.data.pagination.total
                }
                onClick={() => set({ ...query, page: query.page + 1 })}
              >
                Next
                <ChevronRight />
              </button>
            </div>
          )}
        </>
      ) : (
        <Pending state={state} />
      )}
    </section>
  );
}
export function Editor({ base, members, close, done, item = {}, refresh }) {
  const [conflict, setConflict] = useState(false);
  return (
    <Modal title={item.id ? "Edit incident" : "New incident"} close={close}>
      <Form
        label={item.id ? "Save changes" : "Create incident"}
        save={async (fields) => {
          fields.assigneeId ||= null;
          if (item.id) {
            const original = {
              ...item,
              assigneeId: item.assignee?._id || null,
            };
            for (const key of Object.keys(fields)) {
              if (typeof fields[key] === "string")
                fields[key] = fields[key].trim();
              if (fields[key] === original[key]) delete fields[key];
            }
            if (!Object.keys(fields).length) {
              close();
              return;
            }
            fields.revision = item.revision;
          }
          try {
            const result = await api(
              base + "/incidents" + (item.id ? "/" + item.id : ""),
              item.id ? "PATCH" : "POST",
              fields,
            );
            done(result.id);
          } catch (error) {
            if (error.code === "STALE_INCIDENT") setConflict(true);
            throw error;
          }
        }}
      >
        <label>
          Title
          <input
            required
            placeholder="What happened?"
            name="title"
            maxLength={200}
            defaultValue={item.title}
          />
        </label>
        <label>
          Affected service (optional)
          <input
            placeholder="Service or component"
            name="affectedService"
            maxLength={200}
            defaultValue={item.affectedService}
          />
        </label>
        <label>
          Description
          <textarea
            required
            placeholder="Describe the impact and symptoms"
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
      {conflict && (
        <button className="outline" onClick={refresh}>
          Discard draft and refresh
        </button>
      )}
    </Modal>
  );
}
function Detail({ base, id, members, back, notify }) {
  const path = base + "/incidents/" + id;
  const state = useLoad(path, () =>
    Promise.all([api(path), all(path + "/comments"), all(path + "/activity")]),
  );
  const [stale, setStale] = useState("");
  const [busy, setBusy] = useState(false);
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
    setStale("");
    notify(message);
    state.refresh();
  }
  return (
    <>
      <div className="row detailActions">
        <button className="plain" onClick={back}>
          <ArrowLeft />
          Incidents
        </button>
        <code>{i.reference}</code>
        <button className="outline" onClick={() => set(true)}>
          <Pencil />
          Edit
        </button>
        {next && (
          <button
            disabled={busy}
            onClick={async () => {
              if (!confirm("Move " + i.reference + " to " + next + "?")) return;
              setBusy(true);
              try {
                await api(path, "PATCH", {
                  status: next,
                  revision: i.revision,
                });
                saved("Status updated");
              } catch (e) {
                if (e.code === "STALE_INCIDENT") setStale(e.message);
                else notify(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Move to {next}
            <ArrowRight />
          </button>
        )}
      </div>
      {stale && (
        <div role="alert">
          {stale}
          <button
            className="outline"
            onClick={() => saved("Refreshing incident")}
          >
            Refresh incident
          </button>
        </div>
      )}
      <div className="split detail">
        <div>
          <section>
            <div className="tags">
              <Badge value={i.severity} />
              <Badge value={i.status} />
            </div>
            <h1>{i.title}</h1>
            <h2>Description</h2>
            <p>{i.description}</p>
          </section>
          <section className="discussion">
            <h2>
              Discussion <small>{comments.length}</small>
            </h2>
            {comments.length ? (
              comments.map((c) => (
                <article key={c.id}>
                  <Avatar name={c.author.displayName} />
                  <div>
                    <b>{c.author.displayName}</b>
                    <time dateTime={c.createdAt}>{date(c.createdAt)}</time>
                    <p>{c.body}</p>
                  </div>
                </article>
              ))
            ) : (
              <p>No comments yet. Share an update with your team.</p>
            )}
            <Form
              label="Post comment"
              save={async (fields) => {
                await api(path + "/comments", "POST", fields);
                saved("Comment posted");
              }}
            >
              <textarea
                aria-label="Comment"
                name="body"
                required
                maxLength={10000}
                placeholder="Share an update…"
              />
            </Form>
          </section>
        </div>
        <div>
          <section>
            <h2>Incident information</h2>
            <dl>
              {[
                ["Service", i.affectedService || "—"],
                [
                  "Assignee",
                  i.assignee?.displayName || "Unassigned",
                  i.assignee,
                ],
                ["Reporter", i.reporter.displayName, i.reporter],
                ["Created", date(i.createdAt)],
                ["Resolved", i.resolvedAt && date(i.resolvedAt)],
                ["Closed", i.closedAt && date(i.closedAt)],
              ].map(
                ([label, value, person]) =>
                  value && (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        {person && <Avatar name={value} />}
                        {value}
                      </dd>
                    </div>
                  ),
              )}
            </dl>
          </section>
          <section className="history">
            <h2>Activity timeline</h2>
            <Timeline events={events} members={members} />
          </section>
        </div>
      </div>
      {edit && (
        <Editor
          {...{ base, members }}
          item={i}
          refresh={() => saved("Refreshing incident")}
          close={() => set(false)}
          done={() => saved("Changes saved")}
        />
      )}
    </>
  );
}
