import { shallowRef, triggerRef } from "vue";
import { catalogs } from "#catalogs";
import * as core from "./index";
export { supportedLocales, normalizeLocale, detectLocale, msg, markMessages } from "./index";
export type { Catalogs, Locale, MessageDescriptor } from "./index";

export const locale = shallowRef<core.Locale>(core.getLocale());
core.subscribeLocale(value => { locale.value = value; });
export function setLocale(value: core.Locale) { core.setLocale(value); }
export async function loadCatalog(language: core.Locale) {
  if (language === "zh-CN" || catalogs[language]) return;
  const file = language === "zh-TW" ? "zhTw" : language;
  catalogs[language] = (await import(`./locales/${file}.json`)).default;
  // 启动握手已设置浏览器语言，字典就绪时刷新提前计算过的译文。
  if (locale.value === language) triggerRef(locale);
}
export function translate(message: string | core.MessageDescriptor, values?: Record<string, unknown>) {
  return core.translate(message, values, locale.value);
}
export function t(strings: TemplateStringsArray, ...values: unknown[]) {
  return translate(core.msg(strings, ...values));
}
export function createTranslator(dictionaries: core.Catalogs, hostFallback = false) {
  return { locale, ...core.createTranslator(dictionaries, () => locale.value, hostFallback) };
}
