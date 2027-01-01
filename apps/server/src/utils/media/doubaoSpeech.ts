import type { Provider } from "@toonflow/providers";

function failed(message: string): never {
  throw Object.assign(new Error(message), { code: "MEDIA_TASK_FAILED" });
}

// 流式 WAV 会重复返回文件头，改取单声道 16 位 PCM，合并后只写一次头。
function wavHeader(bytes: number, rate: number) {
  const header = Buffer.alloc(44);
  header.write("RIFF");
  header.writeUInt32LE(bytes + 36, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(bytes, 40);
  return header;
}

export default {
  id: "doubaoSpeech", label: "火山引擎 · 豆包语音", version: "1.0.0",
  readme: "请在豆包语音控制台的同一项目中开通语音合成 2.0 字符版并获取密钥。使用预设音色朗读文本，不支持声音复刻。",
  rules: [
    { type: "input", field: "apiKey", title: "豆包语音密钥", value: "", props: { type: "password", showPassword: true, autocomplete: "new-password" } },
  ],
  models: [{
    id: "seed-tts-2.0", type: "audio", label: "豆包语音合成 2.0",
    rules: [{
      type: "select", field: "speaker", title: "音色", value: "zh_female_vv_uranus_bigtts",
      options: [
        { label: "薇薇", value: "zh_female_vv_uranus_bigtts" },
        { label: "小何", value: "zh_female_xiaohe_uranus_bigtts" },
        { label: "云舟", value: "zh_male_m191_uranus_bigtts" },
        { label: "小天", value: "zh_male_taocheng_uranus_bigtts" },
      ],
    }],
  }],
  async generateAudio(input) {
    const key = typeof this.config.apiKey === "string" && this.config.apiKey.trim();
    if (!key) failed("请管理员配置豆包语音密钥");
    if (input.images?.length || input.audios?.length) failed("豆包语音合成只接受朗读文本，请移除参考素材");
    const text = (input.text ?? input.prompt)?.trim();
    if (!text) failed("请输入朗读文本");
    const { format = "wav", sampleRate = 24000, speed = 1, volume = 0, pitch = 0 } = input;
    const speaker = input.voice ?? input.other?.speaker ?? "zh_female_vv_uranus_bigtts";
    if (typeof speaker !== "string" || !/^zh_(female_(vv|xiaohe)|male_(m191|taocheng))_uranus_bigtts$/.test(speaker)) failed("请选择支持的豆包音色");
    const mimeTypes = new Map([["wav", "audio/wav"], ["mp3", "audio/mpeg"], ["pcm", "audio/pcm"], ["ogg_opus", "audio/ogg"]]);
    const mimeType = mimeTypes.get(format);
    if (!mimeType || ![8000, 16000, 24000, 48000].includes(sampleRate)) failed("不支持的音频格式或采样率");
    const loudness = Math.round((10 ** (volume / 20) - 1) * 100);
    if (speed < 0.5 || speed > 2 || loudness < -50 || loudness > 100 || !Number.isInteger(pitch) || Math.abs(pitch) > 12) failed("语速、音量或音调超出豆包语音支持范围");
    const response = await this.tool.fetch("https://openspeech.bytedance.com/api/v3/tts/unidirectional/sse", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(120000),
      headers: { "Content-Type": "application/json", "X-Api-Key": key, "X-Api-Resource-Id": "seed-tts-2.0" },
      body: JSON.stringify({ req_params: {
        text, speaker,
        audio_params: { format: format === "wav" ? "pcm" : format, sample_rate: sampleRate, speech_rate: Math.round((speed - 1) * 100), loudness_rate: loudness },
        additions: JSON.stringify({ enable_language_detector: true, explicit_language: input.language === "en" ? "en" : undefined, post_process: { pitch } }),
      } }),
    });
    if (response.status === 401 || response.status === 403) failed("豆包语音鉴权失败，请检查密钥和模型开通状态");
    if (!response.ok) throw new Error(`豆包语音请求失败 HTTP ${response.status}`);

    const chunks: Buffer[] = [];
    let bytes = 0;
    for (const line of (await response.text()).split("\n")) {
      if (!line.startsWith("data:")) continue;
      const { code, data, message } = JSON.parse(line.slice(5));
      if (code === 20000000) {
        if (!bytes) throw new Error("豆包语音未返回音频");
        if (format === "wav") chunks.unshift(wavHeader(bytes, sampleRate));
        return [{ type: "binary", mediaType: "audio", mimeType, data: Buffer.concat(chunks) }];
      }
      if (typeof code !== "number") throw new Error("豆包语音响应格式异常");
      if (code !== 0) failed(this.tool.errorMessage(message) || "豆包语音合成失败");
      if (!data) continue;
      const chunk = Buffer.from(data, "base64");
      bytes += chunk.length;
      if (bytes > 100 * 1024 * 1024) throw new Error("音频超过 100 MB，请分段合成");
      chunks.push(chunk);
    }
    throw new Error("豆包语音响应中断，未收到合成完成标记");
  },
} satisfies Provider;
