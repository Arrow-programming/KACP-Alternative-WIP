import express from "express";

import path from "path";

import routerPublic from "./routes/public.js";
import routerProfiles from "./routes/profiles.js";
import routerHome from "./routes/home.js";
import routerProject from "./routes/project.js";
import routerSubscriptions from "./routes/subscriptions.js";
import routerEditProfile from "./routes/edit-profile.js";
import routerNotifications from "./routes/notifications.js";
import addProjectStorageProxy from "./middleware/project-storage-proxy.js";

//import { getPostgres, stopPostgres } from "./db-connection.js";

const app = express();
//const db = await getPostgres();

addProjectStorageProxy(app);
app.use(express.json());

app.get("/api/health", (_, res) => {
  res.json({
    message: "Server is up"
  });
});

const PORT = 5173;
const server = app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});

const basepath = "/KACP-Alternative-WIP/";

if (basepath !== "/") app.get("/", (_, res) => res.redirect(basepath));
app.get(basepath, (_, res) => res.sendFile(path.resolve("index.html")));

app.use(basepath, routerPublic);
app.use(basepath, routerProfiles);
app.use(basepath, routerHome);
app.use(basepath, routerProject);
app.use(basepath, routerSubscriptions);
app.use(basepath, routerEditProfile);
app.use(basepath, routerNotifications);

app.use((req, res) => res.status(404).json({ message: `Not found. Cannot ${req.method} ${req.originalUrl}` }));

/*
async function cleanup() {
  await server.close();
  await stopPostgres();
}

process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);*/