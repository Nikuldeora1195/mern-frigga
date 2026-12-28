const jwt = require("jsonwebtoken");
const { User, Membership } = require("./models");
const { valid, id } = require("./http");
module.exports = (jwtSecret) => {
  const auth = async (req, _res, next) => {
    try {
      const t = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
      if (!t) throw Error();
      const p = jwt.verify(t, jwtSecret);
      req.user = await User.findById(p.sub);
      if (!req.user) throw Error();
      next();
    } catch {
      next(
        Object.assign(new Error("Authentication required"), {
          status: 401,
          code: "UNAUTHENTICATED",
        }),
      );
    }
  };
  const member = async (req, _res, next) => {
    try {
      req.workspaceId = valid(id, req.params.workspaceId);
      req.membership = await Membership.findOne({
        workspace: req.workspaceId,
        user: req.user._id,
      });
      req.workspaceId = req.membership?.workspace;
      if (!req.membership)
        throw Object.assign(new Error("Workspace not found"), {
          status: 404,
          code: "NOT_FOUND",
        });
      next();
    } catch (e) {
      next(e);
    }
  };
  const admin = (req, _res, next) =>
    req.membership.role === "Admin"
      ? next()
      : next(
          Object.assign(new Error("Admin role required"), {
            status: 403,
            code: "FORBIDDEN",
          }),
        );
  return { auth, member, admin };
};
