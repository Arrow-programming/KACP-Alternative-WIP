import express from "express";

import router from "./routes/public.js";
import { getPostgres, stopPostgres } from "./db-connection.js";

const app = express();
const db = await getPostgres();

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

app.use("/KACP-Alternative-WIP/", router);

async function cleanup() {
    await server.close();
    await stopPostgres();
}

process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);