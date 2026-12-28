const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { randomUUID } = require("node:crypto");
const { User, Session } = require("./models");
const { z, text, safeUser, output, valid } = require("./http");
module.exports = ({ route, auth, jwtSecret, jwtExpiresIn }) => {
  async function token(u) {
    const jti = randomUUID();
    const signed = jwt.sign({ sub: u.id, jti }, jwtSecret, {
      expiresIn: jwtExpiresIn,
    });
    await Session.create({
      _id: jti,
      user: u._id,
      expiresAt: new Date(jwt.decode(signed).exp * 1000),
    });
    return signed;
  }
  route("post", "/auth/register", async (req, res) => {
    const v = valid(
      z
        .object({
          email: z.string().trim().toLowerCase().email().max(254),
          password: z
            .string()
            .min(8)
            .refine((p) => Buffer.byteLength(p) <= 72, "Use at most 72 bytes"),
          displayName: text(200),
        })
        .strict(),
      req.body,
    );
    const passwordHash = await bcrypt.hash(v.password, 12);
    if (await User.exists({ email: v.email }))
      throw Object.assign(new Error("Unable to register with these details"), {
        status: 409,
        code: "CONFLICT",
      });
    const u = await User.create({
      email: v.email,
      displayName: v.displayName,
      passwordHash,
    });
    output(res, { user: safeUser(u), token: await token(u) }, 201);
  });
  route("post", "/auth/login", async (req, res) => {
    const v = valid(
        z
          .object({
            email: z.string().trim().toLowerCase().email(),
            password: z
              .string()
              .min(1)
              .refine((p) => Buffer.byteLength(p) <= 72),
          })
          .strict(),
        req.body,
      ),
      u = await User.findOne({ email: v.email });
    // Keep bcrypt work comparable when the account does not exist.
    const matches = u
      ? await bcrypt.compare(v.password, u.passwordHash)
      : await bcrypt.hash(v.password, 12);
    if (!u || !matches)
      throw Object.assign(new Error("Invalid email or password"), {
        status: 401,
        code: "INVALID_CREDENTIALS",
      });
    output(res, { user: safeUser(u), token: await token(u) });
  });
  route("get", "/auth/me", auth, (req, res) => output(res, safeUser(req.user)));
  route("post", "/auth/logout", auth, async (req, res) => {
    await Session.deleteOne({ _id: req.sessionId, user: req.user._id });
    res.status(204).end();
  });
};
