import { setProductName, supportedLocales } from "@toonflow/i18n";
import { actualPlatform, hideTitleBar } from "./platform";

// 只在多租户成员网页启动时启用，不改变后台和单机模式。
const memberDemoEnabled = true;
export let memberDemo = false;
export const demoLocales = ["ms", "en", "zh-CN"].map(code => supportedLocales.find(item => item.code === code)!);

// 成员只复用展示规则，身份、偏好和模型始终由站点提供。
export function startMemberDemo(siteName: string) {
  if (!memberDemoEnabled || actualPlatform.isDesktop || actualPlatform.isMobile) return;
  memberDemo = true;
  hideTitleBar();
  setProductName(siteName);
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
