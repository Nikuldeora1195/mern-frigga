const {
  Workspace,
  Membership,
  Incident,
  Comment,
  Activity,
} = require("./models");
const {
  z,
  severities,
  statuses,
  id,
  text,
  serial,
  output,
  valid,
  paging,
  collection,
} = require("./http");
module.exports = ({ route, auth, member }) => {
  const input = z
    .object({
      title: text(200),
      description: text(10000),
      affectedService: z.string().trim().max(200).optional(),
      severity: z.enum(severities).optional(),
      assigneeId: id.optional().nullable(),
    })
    .strict();
  const checkAssignee = async (w, a) => {
    if (a && !(await Membership.exists({ workspace: w, user: a })))
      throw Object.assign(new Error("Assignee must belong to workspace"), {
        status: 400,
        code: "VALIDATION_ERROR",
      });
  };
  const log = (i, actor, event, details = {}) =>
    Activity.create({
      workspace: i.workspace,
      incident: i._id,
      actor,
      event,
      details,
    });
  route(
    "post",
    "/workspaces/:workspaceId/incidents",
    auth,
    member,
    async (req, res) => {
      const v = valid(input, req.body);
      await checkAssignee(req.workspaceId, v.assigneeId);
      const { sequence: seq } = await Workspace.findByIdAndUpdate(
        req.workspaceId,
        { $inc: { sequence: 1 } },
        { returnDocument: "after" },
      );
      const i = await Incident.create({
        ...v,
        workspace: req.workspaceId,
        creator: req.user._id,
        reporter: req.user._id,
        assignee: v.assigneeId || null,
        reference: `INC-${String(seq).padStart(4, "0")}`,
      });
      await log(i, req.user._id, "incident_created");
      return serial(i);
    },
  );
  route(
    "get",
    "/workspaces/:workspaceId/incidents",
    auth,
    member,
    async (req, res) => {
      const { page, limit } = paging(req),
        q = { workspace: req.workspaceId };
      if (req.query.status)
        q.status = valid(z.enum(statuses), req.query.status);
      if (req.query.severity)
        q.severity = valid(z.enum(severities), req.query.severity);
      if (req.query.assigneeId) q.assignee = valid(id, req.query.assigneeId);
      if (req.query.search) {
        const pattern = new RegExp(
          valid(text(200), req.query.search).replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&",
          ),
          "i",
        );
        q.$or = ["reference", "title", "affectedService"].map((k) => ({
          [k]: pattern,
        }));
      }
      const [rows, total] = await Promise.all([
        Incident.find(q)
          .populate("assignee reporter", "displayName email")
          .sort({ createdAt: -1, _id: -1 })
          .skip((page - 1) * limit)
          .limit(limit),
        Incident.countDocuments(q),
      ]);
      collection(res, rows.map(serial), page, limit, total);
    },
  );
  const find = async (req) => {
    const i = await Incident.findOne({
      _id: valid(id, req.params.incidentId),
      workspace: req.workspaceId,
    }).populate("assignee reporter creator", "displayName email");
    if (!i)
      throw Object.assign(new Error("Incident not found"), {
        status: 404,
        code: "NOT_FOUND",
      });
    return i;
  };
  route(
    "get",
    "/workspaces/:workspaceId/incidents/:incidentId",
    auth,
    member,
    async (req, res) => output(res, serial(await find(req))),
  );
  route(
    "patch",
    "/workspaces/:workspaceId/incidents/:incidentId",
    auth,
    member,
    async (req, res) => {
      const v = valid(
          input
            .partial()
            .extend({
              status: z.enum(statuses).optional(),
              revision: z.number().int().nonnegative(),
            })
            .strict()
            .refine((x) => Object.keys(x).length > 1),
          req.body,
        ),
        i = await find(req);
      // writeService holds the workspace write lock and re-reads on transaction retry.
      if (i.revision !== v.revision)
        throw Object.assign(
          Error(
            "This incident has changed. Refresh to review the latest version before editing again.",
          ),
          { status: 409, code: "STALE_INCIDENT" },
        );
      if (v.assigneeId !== undefined) {
        await checkAssignee(req.workspaceId, v.assigneeId);
        const before = i.assignee?.id || null;

        if (before !== v.assigneeId) {
          i.assignee = v.assigneeId;
          await log(i, req.user._id, "assignee_changed", {
            before,
            after: v.assigneeId || null,
          });
        }
      }
      if (v.severity && v.severity !== i.severity) {
        await log(i, req.user._id, "severity_changed", {
          before: i.severity,
          after: v.severity,
        });
        i.severity = v.severity;
      }
      if (v.status && v.status !== i.status) {
        if (statuses.indexOf(v.status) !== statuses.indexOf(i.status) + 1)
          throw Object.assign(
            new Error("Invalid incident lifecycle transition"),
            { status: 409, code: "INVALID_TRANSITION" },
          );
        await log(i, req.user._id, "status_changed", {
          before: i.status,
          after: v.status,
        });
        i.status = v.status;
        if (v.status === "Resolved") i.resolvedAt = new Date();
        if (v.status === "Closed") i.closedAt = new Date();
      }
      for (const k of ["title", "description", "affectedService"])
        if (v[k] !== undefined && v[k] !== i[k]) {
          await log(
            i,
            req.user._id,
            k === "affectedService" ? "service_changed" : k + "_changed",
            { before: i[k], after: v[k] },
          );
          i[k] = v[k];
        }
      if (i.isModified()) {
        i.revision += 1;
        await i.save();
      }
      return serial(i);
    },
  );
  const incidentChild = (kind) => async (req, res) => {
    const i = await find(req),
      { page, limit } = paging(req),
      q = { workspace: req.workspaceId, incident: i._id },
      Model = kind === "comments" ? Comment : Activity,
      [rows, total] = await Promise.all([
        Model.find(q)
          .populate(
            kind === "comments" ? "author" : "actor",
            "displayName email",
          )
          .sort({ createdAt: 1, _id: 1 })
          .skip((page - 1) * limit)
          .limit(limit),
        Model.countDocuments(q),
      ]);
    collection(res, rows.map(serial), page, limit, total);
  };
  route(
    "get",
    "/workspaces/:workspaceId/incidents/:incidentId/comments",
    auth,
    member,
    incidentChild("comments"),
  );
  route(
    "post",
    "/workspaces/:workspaceId/incidents/:incidentId/comments",
    auth,
    member,
    async (req, res) => {
      const i = await find(req),
        v = valid(z.object({ body: text(10000) }).strict(), req.body),
        c = await Comment.create({
          workspace: req.workspaceId,
          incident: i._id,
          author: req.user._id,
          body: v.body,
        });
      await log(i, req.user._id, "comment_added");
      return serial(c);
    },
  );
  route(
    "get",
    "/workspaces/:workspaceId/incidents/:incidentId/activity",
    auth,
    member,
    incidentChild("activity"),
  );
  route(
    "get",
    "/workspaces/:workspaceId/dashboard",
    auth,
    member,
    async (req, res) => {
      const q = { workspace: req.workspaceId },
        [
          total,
          active,
          critical,
          resolved,
          bs,
          bv,
          avg,
          recent,
          recentActivity,
        ] = await Promise.all([
          Incident.countDocuments(q),
          Incident.countDocuments({
            ...q,
            status: { $in: ["Open", "Investigating"] },
          }),
          Incident.countDocuments({ ...q, severity: "Critical" }),
          Incident.countDocuments({
            ...q,
            status: { $in: ["Resolved", "Closed"] },
          }),
          Incident.aggregate([
            { $match: q },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ]),
          Incident.aggregate([
            { $match: q },
            { $group: { _id: "$severity", count: { $sum: 1 } } },
          ]),
          Incident.aggregate([
            { $match: { ...q, resolvedAt: { $ne: null } } },
            { $project: { ms: { $subtract: ["$resolvedAt", "$createdAt"] } } },
            { $group: { _id: null, value: { $avg: "$ms" } } },
          ]),
          Incident.find(q)
            .populate("assignee", "displayName")
            .sort({ createdAt: -1, _id: -1 })
            .limit(5),
          Activity.find(q)
            .populate("incident", "reference title")
            .populate("actor", "displayName")
            .sort({ createdAt: -1, _id: -1 })
            .limit(8),
        ]);
      output(res, {
        total,
        active,
        critical,
        resolved,
        byStatus: Object.fromEntries(
          statuses.map((key) => [
            key,
            bs.find((x) => x._id === key)?.count || 0,
          ]),
        ),
        bySeverity: Object.fromEntries(
          severities.map((key) => [
            key,
            bv.find((x) => x._id === key)?.count || 0,
          ]),
        ),
        averageResolutionMs: avg[0]?.value ?? null,
        recent: recent.map(serial),
        recentActivity: recentActivity.map(serial),
      });
    },
  );
};
