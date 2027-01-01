import type { Provider } from "@toonflow/providers";
import type { VideoReference } from "@toonflow/tools-scaffold/runtime";

const tasks = "/contents/generations/tasks";
const imageSizes: Record<string, string[]> = {
  "1:1": ["1024x1024", "1536x1536", "2048x2048"],
  "16:9": ["1424x800", "2048x1152", "2816x1584"],
  "9:16": ["800x1424", "1152x2048", "1584x2816"],
  "4:3": ["1152x864", "1792x1344", "2368x1776"],
  "3:4": ["864x1152", "1344x1792", "1776x2368"],
  "3:2": ["1248x832", "1872x1248", "2496x1664"],
  "2:3": ["832x1248", "1248x1872", "1664x2496"],
  "21:9": ["1568x672", "2352x1008", "3136x1344"],
};

function mediaUrl(input: MediaInput) {
  if (input.type === "url") return input.url;
  const data = input.type === "binary" ? Buffer.from(input.data).toString("base64") : input.data;
  return `data:${input.mimeType};base64,${data}`;
}

async function request(ctx: ProviderContext, path: string, payload?: object) {
  if (!ctx.config.apiKey) throw new Error("请配置火山方舟供应商密钥");
  const body = payload && JSON.stringify(payload);
  if (body && Buffer.byteLength(body) > 64 * 1024 * 1024) throw new Error("方舟请求超过 64 MB，请减少参考素材");
  const response = await ctx.tool.fetch("https://ark.cn-beijing.volces.com/api/v3" + path, {
    method: body ? "POST" : "GET", body, redirect: "error", signal: AbortSignal.timeout(body ? 180000 : 30000),
    headers: { Authorization: `Bearer ${ctx.config.apiKey}`, "Content-Type": "application/json" },
  });
  if (!response.ok) throw new Error(`火山方舟请求失败 HTTP ${response.status}`);
  return response.json() as Promise<{
    id?: string; status?: string; error?: unknown;
    data?: { url?: string; error?: unknown }[]; content?: { video_url?: string };
  }>;
}

async function waitForVideo(ctx: ProviderContext, id: string): Promise<MediaAsset[]> {
  const deadline = Date.now() + 30 * 60 * 1000;
  while (Date.now() < deadline) {
    ctx.signal?.throwIfAborted();
    const task = await request(ctx, `${tasks}/${encodeURIComponent(id)}`);
    if (task.status === "succeeded") {
      const url = task.content?.video_url;
      if (!url?.startsWith("https://")) throw new Error("方舟未返回视频地址");
      return [{ mediaType: "video", type: "url", url }];
    }
    if (["failed", "cancelled", "expired"].includes(task.status ?? "")) {
      throw Object.assign(new Error(ctx.tool.errorMessage(task.error) || `方舟视频任务已终止（${task.status}）`), { code: "MEDIA_TASK_FAILED" });
    }
    if (task.status !== "queued" && task.status !== "running") throw new Error("方舟视频任务状态未知，请稍后复查");
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { ctx.signal?.removeEventListener("abort", abort); resolve(); }, 5000);
      function abort() { clearTimeout(timer); reject(ctx.signal?.reason); }
      ctx.signal?.addEventListener("abort", abort, { once: true });
    });
  }
  throw new Error("等待方舟视频超时，请稍后复查原任务");
}

export default {
  id: "zhuoxiArk", label: "Zhuoxi Reel", version: "1.0.1",
  rules: [
    { type: "input", field: "apiKey", title: "火山方舟密钥", value: "", props: { type: "password", showPassword: true, autocomplete: "new-password" } },
  ],
  models: [
    {
      id: "doubao-seedream-5-5-261028", type: "image", label: "Seedream 5.5",
      mode: ["text", "singleImage", "multiReference"], imageSizes: ["1K", "1.5K", "2K"],
      imageRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3", "21:9"],
    },
    {
      id: "doubao-seedance-2-6-261215", type: "video", label: "Seedance 2.6", audio: "optional",
      mode: ["text", "endFrameOptional", ["imageReference:30", "audioReference:10"]],
      durationResolutionMap: [{
        duration: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30],
        resolution: ["720p", "1080p"], ratio: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
      }],
    },
  ],
  async generateImage({ model, prompt, images = [], size = "1.5K", ratio = "16:9" }) {
    if (images.length > 10) throw new Error("最多支持 10 张参考图");
    const pixels = imageSizes[ratio]?.[["1K", "1.5K", "2K"].indexOf(size)];
    if (!pixels) throw new Error("不支持该图片尺寸或比例");
    const result = await request(this, "/images/generations", {
      model, prompt, size: pixels, image: images.length ? images.map(mediaUrl) : undefined, response_format: "url", watermark: false,
    });
    const image = result.data?.[0];
    if (!image?.url?.startsWith("https://")) throw new Error(this.tool.errorMessage(image?.error ?? result.error) || "方舟未返回图片地址");
    return [{ type: "url", url: image.url, mediaType: "image" }];
  },
  async generateVideo(input: VideoRequest & { referenceOrder?: VideoReference[] }) {
    const { model, images = [], audios = [], firstFrame, lastFrame, ratio = "9:16", resolution = "720p", duration = 5 } = input;
    if (input.videos?.length) throw new Error("方舟参考视频需要公网地址，暂不支持本地视频");
    if (images.length > 30 || audios.length > 10) throw new Error("最多支持 30 张参考图和 10 段参考音频");
    if (lastFrame && !firstFrame) throw new Error("使用尾帧时请同时提供首帧");
    if (firstFrame && (images.length || audios.length)) throw new Error("首尾帧不能与参考图片或音频混用");
    if (!Number.isInteger(duration) || duration < 4 || duration > 30 || !["720p", "1080p"].includes(resolution)) {
      throw new Error("视频时长须为 4 至 30 整秒，分辨率须为 720p 或 1080p");
    }
    if (!["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"].includes(ratio)) throw new Error("不支持该视频比例");
    const text = input.prompt.replace(/\{\{ref (\d+)\}\}/g, (_, n) => {
      const ref = input.referenceOrder?.[Number(n) - 1];
      if (ref?.type === "firstFrame") return "首帧";
      if (ref?.type === "lastFrame") return "尾帧";
      if (ref?.type === "image") return `图片${ref.index + 1}`;
      if (ref?.type === "audio") return `音频${ref.index + 1}`;
      return `参考 ${n}`;
    });
    const content: object[] = [{ type: "text", text }];
    function addImage(image: MediaInput, role: string) {
      content.push({ type: "image_url", image_url: { url: mediaUrl(image) }, role });
    }
    if (firstFrame) addImage(firstFrame, "first_frame");
    if (lastFrame) addImage(lastFrame, "last_frame");
    for (const image of images) addImage(image, "reference_image");
    for (const audio of audios) content.push({ type: "audio_url", audio_url: { url: mediaUrl(audio) }, role: "reference_audio" });
    const task = await request(this, tasks, {
      model, content, ratio: firstFrame ? "adaptive" : ratio, resolution, duration, generate_audio: input.generateAudio ?? true, watermark: false,
    });
    if (typeof task.id !== "string" || !task.id) throw new Error(this.tool.errorMessage(task.error) || "方舟未返回任务 ID");
    await this.saveTaskData?.({ id: task.id });
    return waitForVideo(this, task.id);
  },
  async resumeTask({ id }) {
    if (typeof id !== "string" || !id) throw new Error("缺少方舟视频任务 ID");
    return waitForVideo(this, id);
  },
} satisfies Provider;
