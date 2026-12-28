import React from "react";
import {
  Layers,
  Radio,
  TriangleAlert,
  CheckCircle,
  Clock,
  ArrowRight,
} from "lucide-react";
import { api, useLoad } from "./api";
import { Timeline, Pending, statuses, levels } from "./ui";
import { Table } from "./incidents";
export default function Dashboard({ base, open, list, members }) {
  const state = useLoad(base, () => api(base + "/dashboard")),
    d = state.data;
  if (!d) return <Pending state={state} />;
  const mins = Math.round(d.averageResolutionMs / 60000);
  const time =
    d.averageResolutionMs == null
      ? "—"
      : mins < 1
        ? "<1m"
        : (mins >= 60 ? Math.floor(mins / 60) + "h " : "") + (mins % 60) + "m";
  const colors = ["#ed5261", "#ff9345", "#edbe42", "#49af95"];
  let start = 0;
  const gradient = levels.map((s, i) => {
    const end = start + (100 * d.bySeverity[s]) / (d.total || 1),
      stop = colors[i] + " " + start + "% " + end + "%";
    start = end;
    return stop;
  });
  return (
    <>
      <div className="metrics">
        {[
          ["Total incidents", d.total, Layers],
          ["Active", d.active, Radio],
          ["Critical", d.critical, TriangleAlert],
          ["Resolved", d.resolved, CheckCircle],
          ["Avg. resolution", time, Clock],
        ].map(([label, n, Icon]) => (
          <section key={label}>
            <Icon />
            {label}
            <strong>{n}</strong>
          </section>
        ))}
      </div>
      <div className="charts">
        <section>
          <h2>Incidents by severity</h2>
          <div className="distribution">
            <div
              className="ring"
              style={{
                background: d.total
                  ? "conic-gradient(" + gradient.join(",") + ")"
                  : "#eef0f6",
              }}
            >
              <div>
                {d.total}
                <small>Total</small>
              </div>
            </div>
            <div>
              {levels.map((s, k) => (
                <div className="line" key={s}>
                  <i style={{ background: colors[k] }} />
                  {s}
                  <b>{d.bySeverity[s]}</b>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section>
          <h2>Incidents by status</h2>
          {statuses.map((s, k) => (
            <div key={s} className="line">
              <span>{s}</span>
              <div className="track">
                <div
                  style={{
                    width: (100 * d.byStatus[s]) / (d.total || 1) + "%",
                    background: ["#5989f7", "#9666ec", "#23b593", "#94a3b8"][k],
                  }}
                />
              </div>
              <b>{d.byStatus[s]}</b>
            </div>
          ))}
        </section>
      </div>
      <section>
        <div className="row">
          <h2>Recent incidents</h2>
          <button className="link" onClick={list}>
            View all <ArrowRight />
          </button>
        </div>
        <Table rows={d.recent} open={open} />
      </section>
      <section>
        <h2>Recent activity</h2>
        <Timeline events={d.recentActivity} members={members} open={open} />
      </section>
    </>
  );
}
