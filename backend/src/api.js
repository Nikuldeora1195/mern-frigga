const express = require("express");
const { output } = require("./http");
function api({ jwtSecret, jwtExpiresIn }) {
  const r = express.Router();
  const { write } = require("./writeService");
  function route(method, path, ...handlers) {
    const controller = handlers.pop();
    r[method](path, ...handlers, async (req, res, next) => {
      try {
        if (method === "get" || path.startsWith("/auth"))
          return await controller(req, res);
        const result = await write(req, controller);
        if (method === "delete") return res.status(204).end();
        output(res, result, method === "post" ? 201 : 200);
      } catch (e) {
        next(e);
      }
    });
  }

  const { auth, member, admin } = require("./middleware")(jwtSecret);
  require("./authController")({ route, auth, jwtSecret, jwtExpiresIn });
  require("./workspaceController")({ route, auth, member, admin });
  require("./invitationController")({ route, auth, member, admin });
  require("./incidentController")({ route, auth, member });
  return r;
}
module.exports = { api };
