const { User, Workspace, Membership, Incident } = require("./models");
const {
  z,
  roles,
  id,
  text,
  safeUser,
  serial,
  output,
  valid,
  paging,
  collection,
} = require("./http");
module.exports = ({ route, auth, member, admin }) => {
  route("post", "/workspaces", auth, async (req, res) => {
    const v = valid(z.object({ name: text(200) }).strict(), req.body),
      w = await Workspace.create({ ...v, creator: req.user._id });
    await Membership.create({
      workspace: w._id,
      user: req.user._id,
      role: "Admin",
    });
    return serial(w);
  });
  route("get", "/workspaces", auth, async (req, res) => {
    const { page, limit } = paging(req),
      q = { user: req.user._id },
      [rows, total] = await Promise.all([
        Membership.find(q)
          .populate("workspace")
          .skip((page - 1) * limit)
          .limit(limit),
        Membership.countDocuments(q),
      ]);
    collection(
      res,
      rows.map((m) => ({ ...serial(m.workspace), role: m.role })),
      page,
      limit,
      total,
    );
  });
  route("get", "/workspaces/:workspaceId", auth, member, async (req, res) =>
    output(res, serial(await Workspace.findById(req.workspaceId))),
  );
  route(
    "patch",
    "/workspaces/:workspaceId",
    auth,
    member,
    admin,
    async (req, res) => {
      const v = valid(z.object({ name: text(200) }).strict(), req.body);
      return serial(
        await Workspace.findByIdAndUpdate(req.workspaceId, v, {
          returnDocument: "after",
        }),
      );
    },
  );
  route(
    "get",
    "/workspaces/:workspaceId/members",
    auth,
    member,
    async (req, res) => {
      const { page, limit } = paging(req),
        q = { workspace: req.workspaceId },
        [rows, total] = await Promise.all([
          Membership.find(q)
            .populate("user", "email displayName")
            .skip((page - 1) * limit)
            .limit(limit),
          Membership.countDocuments(q),
        ]);
      collection(
        res,
        rows.map((m) => ({
          id: String(m._id),
          role: m.role,
          user: safeUser(m.user),
        })),
        page,
        limit,
        total,
      );
    },
  );
  route(
    "post",
    "/workspaces/:workspaceId/members",
    auth,
    member,
    admin,
    async (req, res) => {
      const v = valid(
        z
          .object({
            userId: id.optional(),
            email: z.string().trim().toLowerCase().email().optional(),
            role: z.enum(roles).default("Member"),
          })
          .strict(),
        req.body,
      );
      if (v.email && !v.userId)
        v.userId = (await User.findOne({ email: v.email }))?.id;
      if (!v.userId || !(await User.exists({ _id: v.userId })))
        throw Object.assign(new Error("User not found"), {
          status: 404,
          code: "NOT_FOUND",
        });
      try {
        return serial(
          await Membership.create({
            workspace: req.workspaceId,
            user: v.userId,
            role: v.role,
          }),
        );
      } catch (e) {
        if (e.code === 11000)
          throw Object.assign(new Error("User is already a member"), {
            status: 409,
            code: "CONFLICT",
          });
        throw e;
      }
    },
  );
  route(
    "patch",
    "/workspaces/:workspaceId/members/:userId",
    auth,
    member,
    admin,
    async (req, res) => {
      const v = valid(z.object({ role: z.enum(roles) }).strict(), req.body),
        m = await Membership.findOne({
          workspace: req.workspaceId,
          user: valid(id, req.params.userId),
        });
      if (!m)
        throw Object.assign(new Error("Member not found"), {
          status: 404,
          code: "NOT_FOUND",
        });
      if (
        m.role === "Admin" &&
        v.role !== "Admin" &&
        (await Membership.countDocuments({
          workspace: req.workspaceId,
          role: "Admin",
        })) === 1
      )
        throw Object.assign(new Error("Workspace needs an admin"), {
          status: 409,
          code: "CONFLICT",
        });
      m.role = v.role;
      await m.save();
      return serial(m);
    },
  );
  route(
    "delete",
    "/workspaces/:workspaceId/members/:userId",
    auth,
    member,
    admin,
    async (req, res) => {
      const m = await Membership.findOne({
        workspace: req.workspaceId,
        user: valid(id, req.params.userId),
      });
      if (!m)
        throw Object.assign(new Error("Member not found"), {
          status: 404,
          code: "NOT_FOUND",
        });
      if (
        m.role === "Admin" &&
        (await Membership.countDocuments({
          workspace: req.workspaceId,
          role: "Admin",
        })) === 1
      )
        throw Object.assign(new Error("Workspace needs an admin"), {
          status: 409,
          code: "CONFLICT",
        });
      if (
        await Incident.exists({ workspace: req.workspaceId, assignee: m.user })
      )
        throw Object.assign(
          Error("Reassign incidents before removing this member"),
          { status: 409, code: "CONFLICT" },
        );
      await m.deleteOne();
    },
  );
};
