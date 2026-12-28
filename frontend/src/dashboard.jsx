import React from "react";
import {
  Layers,
  Radio,
  TriangleAlert,
  CheckCircle,
  Clock,
  ArrowRight,
  ChartPie,
  ChartNoAxesColumn,
  Activity,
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
  const colors = ["#ef5067", "#fa914d", "#e9bd55", "#91a2ba"];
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
          ["Active incidents", d.active, Radio],
          ["Critical incidents", d.critical, TriangleAlert],
          ["Resolved or closed", d.resolved, CheckCircle],
          ["Avg. resolution time", time, Clock],
        ].map(([label, n, Icon]) => (
          <div key={label} className="metric">
            <Icon />
            {label}
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <div className="charts">
        <section>
          <h2>
            <ChartPie />
            Incidents by severity
          </h2>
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
                  <small>
                    {d.total
                      ? Math.round((d.bySeverity[s] * 100) / d.total) + "%"
                      : "—"}
                  </small>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section>
          <h2>
            <ChartNoAxesColumn />
            Incidents by status
          </h2>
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
      <section className="records">
        <div className="row">
          <h2>Recent incidents</h2>
          <button className="link" onClick={list}>
            View all <ArrowRight />
          </button>
        </div>
        <Table rows={d.recent} open={open} />
      </section>
      <section>
        <h2 className="activityTitle">
          <Activity />
          Recent activity
        </h2>
        <Timeline events={d.recentActivity} members={members} open={open} />
      </section>
    </>
  );
}
