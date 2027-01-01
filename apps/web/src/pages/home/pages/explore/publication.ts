import { computed } from "vue";
import { translate } from "@toonflow/i18n/vue";
import { useTenantFeature, useTenantPolicy } from "@/pages/multiTenant/tenantUi";
import { demoMode, memberDemo } from "@/lib/demo";
import { publicWeb } from "@/stores/multiTenant";
import { toonflowAccountToken } from "@/stores/settings";

type Publication = { headers?: Record<string, string>; signal?: AbortSignal; warning?: string; submitted: string };

// 个人版只展示本站作品。社区来源尚未配置或切回云端时不发起探索请求。
export function useCommunityAvailable() {
  const enabled = useTenantFeature("home.community");
  const tools = useTenantPolicy("community.tools");
  return computed(() => publicWeb.value ? enabled.value && (!memberDemo || !!tools.value) : !demoMode);
}

// 仅单机读取账号令牌。站点投稿始终由本站会话授权，页面包只能决定是否开放及显示文案。
export function usePublication(tools = useTenantPolicy("community.tools")) {
  return computed<Publication | undefined>(() => {
    if (!publicWeb.value) {
      const token = toonflowAccountToken.value;
      return {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        warning: token ? undefined : translate("请先在账号设置中登录"),
        submitted: translate("作品已提交，等待审核"),
      };
    }
    const policy = tools.value;
    if (policy?.data.publish !== true || policy.signal.aborted) return;
    return {
      signal: policy.signal,
      submitted: typeof policy.data.submitted === "string" ? policy.data.submitted : translate("作品已提交，等待审核"),
    };
  });
}
