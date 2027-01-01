import { Router } from "express";
import channelRequest from "@/lib/channelRequest";
import u from "@/utils";

export default Router().get("/", (req, res) => channelRequest(req, res,
  async (source, options) => req.get("x-toonflow-demo") === "1" ? u.channel.demoCaptcha() : source.getCaptcha(options)));
