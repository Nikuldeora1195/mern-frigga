const { randomBytes, createHash } = require("node:crypto");
const { User, Workspace, Membership, Invitation } = require("./models");
const { z, valid, id, roles, paging, collection, serial } = require("./http");
const digest = (token) => createHash("sha256").update(token).digest("hex");
const unavailable = () =>
  Object.assign(
    Error("Invitation unavailable or intended for another account"),
    { status: 404, code: "INVITE_UNAVAILABLE" },
  );
const duplicate = () =>
  Object.assign(Error("Already a workspace member"), {
    status: 409,
    code: "CONFLICT",
  });
module.exports = ({ route, auth, member, admin }) => {
  const path = "/workspaces/:workspaceId/invitations";
  route("get", path, auth, member, admin, async (req, res) => {
    const { page, limit } = paging(req);
    const query = {
      workspace: req.workspaceId,
      expiresAt: { $gt: new Date() },
    };
    const rows = await Invitation.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit);
    collection(
      res,
      rows.map(serial),
      page,
      limit,
      await Invitation.countDocuments(query),
    );
  });
  route("post", path, auth, member, admin, async (req) => {
    const { email, role } = valid(
      z
        .object({
          email: z.string().trim().toLowerCase().email().max(254),
          role: z.enum(roles).default("Member"),
        })
        .strict(),
      req.body,
    );
    const workspace = req.workspaceId;
    const user = await User.exists({ email });
    if (user && (await Membership.exists({ workspace, user: user._id })))
      throw duplicate();
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 86400000);
    // Reissuing rotates the secret and the resource ID. A stale revoke cannot cancel a newer invitation.
    await Invitation.deleteOne({ workspace, email });
    const invite = await Invitation.create({
      workspace,
      email,
      role,
      issuer: req.user._id,
      tokenHash: digest(token),
      expiresAt,
    });
    return { id: invite.id, email, role, expiresAt, token };
  });
  route("delete", path + "/:id", auth, member, admin, async (req) => {
    const result = await Invitation.deleteOne({
      _id: valid(id, req.params.id),
      workspace: req.workspaceId,
    });
    if (!result.deletedCount) throw unavailable();
  });
  route("post", "/invitations/accept", auth, async (req) => {
    const { token } = valid(
      z.object({ token: z.string().regex(/^[\w-]{43}$/) }).strict(),
      req.body,
    );
    const query = { tokenHash: digest(token), email: req.user.email };
    const pending = await Invitation.findOne(query);
    if (!pending) throw unavailable();
    // Join the same workspace write order as removal, role changes and revocation.
    const workspace = pending.workspace;
    if (
      !(
        await Workspace.updateOne({ _id: workspace }, { $inc: { revision: 1 } })
      ).matchedCount
    )
      throw unavailable();
    const invite = await Invitation.findOneAndDelete({
      ...query,
      workspace,
      expiresAt: { $gt: new Date() },
    });
    if (
      !invite ||
      !(await Membership.exists({
        workspace,
        user: invite.issuer,
        role: "Admin",
      }))
    )
      throw unavailable();
    if (await Membership.exists({ workspace, user: req.user._id }))
      throw duplicate();
    await Membership.create({
      workspace,
      user: req.user._id,
      role: invite.role,
    });
    return { workspace, role: invite.role };
  });
};
