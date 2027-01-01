import { randomInt, randomUUID } from "node:crypto";
import type { LoginParams } from "./types";
import { isEnabled } from "@/utils/multiTenant/mode";

// 单机演示访客只完成本地引导，不签发供应商令牌或站点会话。
const userName = "demo@zhuoxi.example";
const challenges = new Map<string, { password: string; answer: string; expires: number }>();

export function demoCaptcha() {
  if (isEnabled()) throw Object.assign(new Error("无权访问"), { status: 403 });
  const left = randomInt(1, 10);
  const right = randomInt(1, 10);
  const captcha = "demo:" + randomUUID();
  const password = randomUUID().slice(0, 12);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><rect width="120" height="40" fill="#eef3fa"/><text x="60" y="28" text-anchor="middle" font-size="23" fill="#233c65">${left} + ${right} = ?</text></svg>`;
  if (challenges.size >= 128) challenges.delete(challenges.keys().next().value!);
  challenges.set(captcha, { password, answer: String(left + right), expires: Date.now() + 300000 });
  return { userName, password, captcha, svg };
}

export function demoLogin(input: LoginParams) {
  if (isEnabled()) throw Object.assign(new Error("无权访问"), { status: 403 });
  const challenge = challenges.get(input.originalCaptcha);
  challenges.delete(input.originalCaptcha);
  if (!challenge || challenge.expires < Date.now() || input.captcha.trim() !== challenge.answer)
    throw Object.assign(new Error("图形验证码错误或已失效，请重新输入"), { status: 400 });
  if (input.userName !== userName || input.password !== challenge.password)
    throw Object.assign(new Error("账号或密码错误"), { status: 400 });
  return { userName };
}
