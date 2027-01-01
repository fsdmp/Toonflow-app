import { computed } from "vue";
import { demoAccount, demoMode, setDemoAccount } from "@/lib/demo";
import { defineStore } from "pinia";
import { customProviders, saveSettings, settings } from "@/stores/settings";

export const useHelloStore = defineStore("hello", () => {
  const completed = computed(() => demoMode ? demoAccount.value !== null : settings.value.helloCompleted === true);

  async function load() {
    if (demoMode || typeof settings.value.helloCompleted === "boolean") return completed.value;
    let previouslyCompleted = false;
    try {
      previouslyCompleted = JSON.parse(localStorage.getItem("toonflow.hello") ?? "null")?.completed === true;
    } catch {
      // ACT: 旧缓存不可读时仍可从已配置的模型恢复；桌面随机端口之间无法迁移 localStorage。
    }
    if (previouslyCompleted || customProviders.value.some(provider => typeof provider.apiKey === "string" && provider.apiKey.trim() && provider.models.length))
      await complete();
    return completed.value;
  }

  async function complete() {
    if (demoMode) {
      if (!completed.value) setDemoAccount("");
      return;
    }
    await saveSettings(() => ({ helloCompleted: true }));
  }

  async function reset() {
    if (demoMode) return setDemoAccount(null);
    await saveSettings(() => ({ helloCompleted: false }));
  }

  return { completed, load, complete, reset };
});
