import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import channelRequest from "@/lib/channelRequest";
import u from "@/utils";

const fields = {
  userName: z.string().trim().min(1).max(320),
  password: z.string().min(1).max(4096),
  captcha: z.string().trim().min(1).max(128),
  originalCaptcha: z.string().min(1).max(4096),
};
const schema = z.strictObject(fields);

export default Router().post("/", validateFields(fields), (req, res) => channelRequest(req, res,
  async (source, options) => {
    const input = schema.parse(req.body);
    if (input.originalCaptcha.startsWith("demo:") || req.get("x-toonflow-demo") === "1") return u.channel.demoLogin(input);
    return source.login(input, options);
  }));
