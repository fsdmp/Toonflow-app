import { ref } from "vue";
import { setProductName, supportedLocales } from "@toonflow/i18n";
import { actualPlatform, hideTitleBar } from "./platform";

// 单机网页演示开关。关闭后沿用原登录、品牌和语言设置。
const demoEnabled = true;
const memberDemoEnabled = true;
export let memberDemo = false;
export const demoDisplay = () => demoMode || memberDemo;
export const demoName = "Zhuoxi Reel";
export let demoMode = false;
export const demoLocales = ["ms", "en", "zh-CN"].map(code => supportedLocales.find(item => item.code === code)!);
export const demoLanguage = ref("ms");
// null 表示尚未完成引导，空字符串表示选择了“稍后配置”。
export const demoAccount = ref<string | null>(null);

// 成员只复用展示规则，身份、偏好和模型始终由站点提供。
export function startMemberDemo(siteName: string) {
  if (!memberDemoEnabled || actualPlatform.isDesktop || actualPlatform.isMobile) return;
  memberDemo = true;
  hideTitleBar();
  setProductName(siteName);
}

export function setDemoAccount(name: string | null) {
  if (name === null) sessionStorage.removeItem("demoAccount");
  else sessionStorage.setItem("demoAccount", name);
  demoAccount.value = name;
}

export function localContentUrl(value: string) {
  if (!value.trim()) return false;
  try {
    const url = new URL(value, location.href);
    return url.origin === location.origin && ["http:", "https:", "blob:"].includes(url.protocol);
  } catch {
    return false;
  }
}

// 只限制编辑器的可见链接，保留原文档中的链接属性和序列化结果。
export function localLinkView(mark: { attrs: { href?: string } }) {
  const dom = document.createElement("a");
  if (mark.attrs.href && localContentUrl(mark.attrs.href)) dom.href = mark.attrs.href;
  return { dom, contentDOM: dom };
}

export function startDemo() {
  if (!demoEnabled || actualPlatform.isDesktop || actualPlatform.isMobile) return;
  demoMode = true;
  hideTitleBar();
  setProductName(demoName);
  const language = localStorage.getItem("demoLanguage");
  demoLanguage.value = demoLocales.find(item => item.code === language)?.code ?? "ms";
  demoAccount.value = sessionStorage.getItem("demoAccount");
  return true;
}
