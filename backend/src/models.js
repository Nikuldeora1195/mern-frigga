const mongoose = require("mongoose");
const { Schema } = mongoose;
const options = { timestamps: true, versionKey: false };
const user = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true },
    displayName: { type: String, required: true, trim: true, maxlength: 200 },
  },
  options,
);
const workspace = new Schema(
  {
    sequence: { type: Number, default: 0 },
    revision: { type: Number, default: 0 },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    creator: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  options,
);
const membership = new Schema(
  {
    workspace: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["Admin", "Member"], default: "Member" },
  },
  options,
);
membership.index({ workspace: 1, user: 1 }, { unique: true });
membership.index({ user: 1, workspace: 1 });
const incident = new Schema(
  {
    workspace: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    revision: { type: Number, default: 0 },
    reference: { type: String, required: true },
    creator: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reporter: { type: Schema.Types.ObjectId, ref: "User", required: true },
    assignee: { type: Schema.Types.ObjectId, ref: "User", default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 10000 },
    affectedService: { type: String, trim: true, maxlength: 200, default: "" },
    severity: {
      type: String,
      enum: ["Low", "Medium", "High", "Critical"],
      default: "Medium",
    },
    status: {
      type: String,
      enum: ["Open", "Investigating", "Resolved", "Closed"],
      default: "Open",
    },
    resolvedAt: Date,
    closedAt: Date,
  },
  options,
);
incident.index({ workspace: 1, reference: 1 }, { unique: true });
incident.index({ workspace: 1, status: 1, createdAt: -1 });
incident.index({ workspace: 1, severity: 1, createdAt: -1 });
incident.index({ workspace: 1, assignee: 1, status: 1 });
incident.index({ workspace: 1, createdAt: -1 });
const comment = new Schema(
  {
    workspace: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    incident: { type: Schema.Types.ObjectId, ref: "Incident", required: true },
    author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true, maxlength: 10000 },
  },
  options,
);
comment.index({ workspace: 1, incident: 1, createdAt: 1 });
const activity = new Schema(
  {
    workspace: {
      type: Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    incident: { type: Schema.Types.ObjectId, ref: "Incident", required: true },
    actor: { type: Schema.Types.ObjectId, ref: "User", required: true },
    event: { type: String, required: true },
    details: { type: Schema.Types.Mixed, default: {} },
  },
  options,
);
activity.index({ workspace: 1, incident: 1, createdAt: 1 });
activity.index({ workspace: 1, createdAt: -1 });
const session = new Schema(
  {
    _id: String,
    user: { type: Schema.Types.ObjectId, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  options,
);
const invitation = new Schema(
  {
    workspace: { type: Schema.Types.ObjectId, required: true },
    issuer: { type: Schema.Types.ObjectId, required: true },
    email: { type: String, required: true },
    role: { type: String, required: true, enum: ["Admin", "Member"] },
    tokenHash: { type: String, required: true, unique: true, select: false },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  options,
);
invitation.index({ workspace: 1, email: 1 }, { unique: true });
module.exports = {
  Session: mongoose.model("Session", session),
  Invitation: mongoose.model("Invitation", invitation),
  User: mongoose.models.User || mongoose.model("User", user),
  Workspace:
    mongoose.models.Workspace || mongoose.model("Workspace", workspace),
  Membership:
    mongoose.models.Membership || mongoose.model("Membership", membership),
  Incident: mongoose.models.Incident || mongoose.model("Incident", incident),
  Comment: mongoose.models.Comment || mongoose.model("Comment", comment),
  Activity: mongoose.models.Activity || mongoose.model("Activity", activity),
};
