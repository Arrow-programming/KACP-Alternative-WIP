import express from "express";
import path from "path";

const router = express.Router();

router.use("/assets", express.static(path.resolve("dist/assets")));

router.get(["/app", "/app/"], (_, res) => { res.sendFile(path.resolve("dist/app/index.html")); });

export default router;