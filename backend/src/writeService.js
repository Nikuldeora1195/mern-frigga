const mongoose = require("mongoose");
const { Workspace, Membership } = require("./models");
mongoose.set("transactionAsyncLocalStorage", true);

// Serialize writes per workspace so concurrent role and assignment checks share a consistent snapshot.
async function write(req, controller) {
  return mongoose.connection.transaction(async () => {
    if (req.workspaceId) {
      await Workspace.updateOne(
        { _id: req.workspaceId },
        { $inc: { revision: 1 } },
      );
      const current = await Membership.findOne({
        workspace: req.workspaceId,
        user: req.user._id,
      });
      if (!current || current.role !== req.membership.role)
        throw Object.assign(Error("Workspace access changed"), {
          status: 404,
          code: "NOT_FOUND",
        });
    }
    return controller(req);
  });
}
module.exports = { write };
