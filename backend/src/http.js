const { z } = require("zod");
const roles = ["Admin", "Member"],
  severities = ["Low", "Medium", "High", "Critical"],
  statuses = ["Open", "Investigating", "Resolved", "Closed"];
const id = z
    .string()
    .regex(/^[a-f\d]{24}$/i, "Invalid identifier")
    .toLowerCase(),
  text = (max) => z.string().trim().min(1).max(max);
const safeUser = (u) => ({
  id: String(u._id),
  email: u.email,
  displayName: u.displayName,
  createdAt: u.createdAt,
});
const serial = (d) =>
  d && { ...d.toObject(), id: String(d._id), _id: undefined };
const output = (res, value, status = 200) =>
  res.status(status).json({ data: value });
function valid(schema, value) {
  const r = schema.safeParse(value);
  if (!r.success)
    throw Object.assign(new Error("Validation failed"), {
      status: 400,
      code: "VALIDATION_ERROR",
      details: r.error.issues.map((x) => ({
        path: x.path.join("."),
        message: x.message,
      })),
    });
  return r.data;
}
function paging(req) {
  return valid(
    z.object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
    req.query,
  );
}
const collection = (res, rows, page, limit, total) =>
  res.json({ data: rows, pagination: { page, limit, total } });
module.exports = {
  z,
  roles,
  severities,
  statuses,
  id,
  text,
  safeUser,
  serial,
  output,
  valid,
  paging,
  collection,
};
