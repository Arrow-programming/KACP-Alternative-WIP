import express from "express";

import router from "./routes/public.js";

const app = express();

app.use(express.json());

app.get("/api/health", (_, res) => {
    res.json({
        message: "Server is up"
    });
});

const PORT = 5173;
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});

app.use("/KACP-Alternative-WIP/", router);