import { Router, type IRouter } from "express";
import healthRouter from "./health";
import iptvRouter from "./iptv";
import hlsProxyRouter from "./hls-proxy";
import transcodeRouter from "./transcode";

const router: IRouter = Router();

router.use(healthRouter);
router.use(iptvRouter);
router.use(hlsProxyRouter);
router.use(transcodeRouter);

export default router;
