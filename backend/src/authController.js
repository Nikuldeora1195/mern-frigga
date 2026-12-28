const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { User } = require("./models");
const { z, text, safeUser, output, valid } = require("./http");
module.exports = ({ route, auth, jwtSecret, jwtExpiresIn }) => {
  const token = (u) =>
    jwt.sign({ sub: String(u._id) }, jwtSecret, { expiresIn: jwtExpiresIn });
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
    if (await User.exists({ email: v.email }))
      throw Object.assign(new Error("Email already registered"), {
        status: 409,
        code: "CONFLICT",
      });
    const u = await User.create({
      email: v.email,
      displayName: v.displayName,
      passwordHash: await bcrypt.hash(v.password, 12),
    });
    output(res, { user: safeUser(u), token: token(u) }, 201);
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
    if (!u || !(await bcrypt.compare(v.password, u.passwordHash)))
      throw Object.assign(new Error("Invalid email or password"), {
        status: 401,
        code: "INVALID_CREDENTIALS",
      });
    output(res, { user: safeUser(u), token: token(u) });
  });
  route("get", "/auth/me", auth, (req, res) => output(res, safeUser(req.user)));
  route("post", "/auth/logout", auth, (_q, res) => res.status(204).end());
};
