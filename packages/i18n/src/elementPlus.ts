import type { Locale } from "./index";
import zhCn from "./elementPlus/zhCn.json";

export const elementLocales: Partial<Record<Locale, typeof zhCn>> = { "zh-CN": zhCn };

export async function loadElementLocale(language: Locale) {
  if (elementLocales[language]) return;
  const file = language === "zh-TW" ? "zhTw" : language;
  elementLocales[language] = (await import(`./elementPlus/${file}.json`)).default;
}
