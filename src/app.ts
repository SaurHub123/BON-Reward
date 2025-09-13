import express from "express";
import bodyParser from "body-parser";
import routes from "./routes/mainRoute";
import { authMiddleware } from "./middleware/auth";
import { errorHandler } from "./middleware/errorHandler";
import path from "path";

export function createApp() {
  const app = express();
  app.use(bodyParser.json());
  app.use(express.static(path.join(__dirname, "public")));

  app.use(authMiddleware); 
  app.use("/api", routes);

  app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

  app.use(errorHandler);
  return app;
}
