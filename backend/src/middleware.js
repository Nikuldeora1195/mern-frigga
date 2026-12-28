const jwt = require("jsonwebtoken");
const { User, Membership, Session } = require("./models");
const { valid, id } = require("./http");
module.exports = (jwtSecret) => {
  const auth = async (req, _res, next) => {
    const unauthorized = () =>
      next(
        Object.assign(Error("Authentication required"), {
          status: 401,
          code: "UNAUTHENTICATED",
        }),
      );
    const token = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) return unauthorized();
    let claims;
    try {
      claims = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
    } catch {
      return unauthorized();
    }
    if (
      typeof claims.jti !== "string" ||
      typeof claims.sub !== "string" ||
      !id.safeParse(claims.sub).success ||
      !claims.exp
    )
      return unauthorized();
    try {
      req.sessionId = claims.jti;
      if (
        !(await Session.exists({
          _id: claims.jti,
          user: claims.sub,
          expiresAt: { $gt: new Date() },
        }))
      )
        return unauthorized();
      req.user = await User.findById(claims.sub);
      if (!req.user) return unauthorized();
      next();
    } catch (error) {
      next(error);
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
