import React, { useState, useEffect, useRef } from "react";
import {
  Activity,
  X,
  TriangleAlert,
  SignalHigh,
  SignalMedium,
  SignalLow,
  Circle,
  CircleDot,
  CircleCheck,
  CircleMinus,
} from "lucide-react";
export const statuses = ["Open", "Investigating", "Resolved", "Closed"],
  levels = ["Critical", "High", "Medium", "Low"];
export const date = (t) =>
  new Date(t).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export function Logo() {
  return (
    <strong className="logo">
      <Activity /> <span>OpsDesk</span>
    </strong>
  );
}
export function Badge({ value }) {
  const Icon = {
    Critical: TriangleAlert,
    High: SignalHigh,
    Medium: SignalMedium,
    Low: SignalLow,
    Open: Circle,
    Investigating: CircleDot,
    Resolved: CircleCheck,
    Closed: CircleMinus,
  }[value];
  return (
    <span className={"pill " + value}>
      {Icon && <Icon />}
      {value}
    </span>
  );
}
export function Avatar({ name }) {
  return (
    <span
      aria-hidden="true"
      className="avatar"
      data-tone={name.charCodeAt(0) % 3}
    >
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function Select({ items, placeholder, ...props }) {
  return (
    <select aria-label={placeholder || props.name} {...props}>
      {placeholder && <option value="">{placeholder}</option>}
      {items.map((i) => (
        <option key={i.id || i} value={i.id || i}>
          {i.displayName || i}
        </option>
      ))}
    </select>
  );
}
export function Form({ save, children, label }) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  return (
    <form
      onInput={() => fail("")}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget;
        set(true);
        fail("");
        try {
          const fields = Object.fromEntries(new FormData(form));
          for (const input of form.elements) {
            if (
              input.required &&
              !input.value.trim() &&
              input.name !== "password"
            ) {
              input.focus();
              throw Error(
                "Enter a value for " +
                  (input.labels?.[0]?.innerText.trim() || input.name) +
                  ".",
              );
            }
          }
          await save(fields);
          form.reset();
        } catch (e) {
          fail(e.message);
        } finally {
          set(false);
        }
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{busy ? "Please wait…" : label}</button>
    </form>
  );
}
export function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog aria-label={title} ref={ref} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <button className="plain" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Pending({ state }) {
  return (
    <section>
      {state.error ? (
        <>
          <p role="alert">{state.error}</p>
          <button onClick={state.refresh}>Try again</button>
        </>
      ) : (
        <div className="skeleton" aria-label="Loading" aria-busy="true">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
    </section>
  );
}
export function Empty({ icon: Icon = Activity, title, children }) {
  return (
    <div className="empty">
      <Icon />
      <h2>{title}</h2>
      {children}
    </div>
  );
}
export function Timeline({ events, members, open }) {
  return events.length ? (
    events.map((e) => {
      const person = (id) =>
        members.find((m) => m.id === id)?.displayName ||
        (id ? "Former member" : "Unassigned");
      const { before, after } = e.details || {};
      return (
        <div className="event" key={e.id}>
          <Avatar name={e.actor.displayName} />
          <div>
            <b>{e.actor.displayName}</b>{" "}
            {
              {
                incident_created: "reported an incident",
                comment_added: "added a comment",
                title_changed: "changed the title",
                description_changed: "updated the description",
                service_changed: "changed the affected service",
                status_changed: "changed status",
                severity_changed: "changed severity",
                assignee_changed: "changed assignment",
              }[e.event]
            }{" "}
            {open && (
              <button
                className="link"
                onClick={() => open(e.incident.id || e.incident._id)}
              >
                {e.incident.reference}
              </button>
            )}
            {after !== undefined &&
              (e.event === "description_changed" ? (
                <details>
                  <summary>View changes</summary>
                  <p>Before: {before}</p>
                  <p>After: {after}</p>
                </details>
              ) : (
                <div>
                  {e.event === "assignee_changed"
                    ? person(before) + " → " + person(after)
                    : before + " → " + after}
                </div>
              ))}
            <small>{date(e.createdAt)}</small>
          </div>
        </div>
      );
    })
  ) : (
    <Empty title="No activity yet" />
  );
}
