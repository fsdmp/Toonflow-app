<template>
  <section v-loading="loading" class="projectAssets">
    <div class="toolbar">
      <h2 v-if="!directory">素材库</h2>
      <el-select v-if="!directory && projects.length" v-model="selected" filterable :disabled="uploading" aria-label="选择项目" class="projectSelect">
        <el-option v-for="project in projects" :key="project.id" :value="project.id" :label="project.name" />
      </el-select>
      <el-input v-if="selected" v-model="search" class="search" clearable placeholder="搜索素材" aria-label="搜索素材" />
      <el-button :icon="IconRefresh" :disabled="loading || uploading" aria-label="刷新" @click="load" />
      <el-button v-if="selected" type="primary" :icon="IconUpload" :loading="uploading" :disabled="loading || !!error" @click="picker?.click()">本地上传</el-button>
      <input ref="picker" type="file" hidden multiple accept="image/*,audio/*,video/*" @change="upload" />
    </div>
    <el-alert v-if="error" type="error" :title="error" :closable="false" />
    <el-empty v-else-if="!selected && !loading" description="暂无项目">
      <el-button type="primary" @click="emit('create')">新建项目</el-button>
    </el-empty>
    <template v-else-if="selected">
      <div class="path">
        <el-button v-if="folder !== 'assets'" text :icon="IconArrowLeft" :disabled="uploading" @click="folder = folder.slice(0, folder.lastIndexOf('/'))">返回</el-button>
        <span dir="ltr">{{ folder }}</span>
      </div>
      <div class="items">
        <button v-for="item in visibleItems" :key="item.path" type="button" class="assetItem" :title="item.name" :disabled="uploading" @click="open(item)">
          <icon-folder v-if="item.type === 'directory'" :size="42" />
          <icon-music v-else-if="item.mime.startsWith('audio/')" :size="42" />
          <mentionThumbnail v-else class="thumbnail" :directory="selected" :thumbnail="{ url: item.path, mimeType: item.mime }">
            <icon-file :size="42" />
          </mentionThumbnail>
          <span>{{ item.name }}</span>
        </button>
      </div>
      <el-empty v-if="!visibleItems.length && !loading" description="暂无素材" />
    </template>
    <el-dialog v-if="preview" :modelValue="true" :title="preview.name" width="min(800px, 90vw)" alignCenter appendToBody destroyOnClose @close="closePreview">
      <videoPlayer v-if="preview.mime.startsWith('video/')" :src="preview.url" :label="preview.name" />
      <audio v-else-if="preview.mime.startsWith('audio/')" :src="preview.url" controls />
      <img v-else :src="preview.url" :alt="preview.name" style="width: 100%; max-height: 65vh; object-fit: contain" />
      <template #footer><el-button tag="a" :href="preview.url" :download="preview.name" type="primary">下载</el-button></template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { IconArrowLeft, IconFile, IconFolder, IconMusic, IconRefresh, IconUpload } from "@tabler/icons-vue";
import { getMediaMimeType } from "@toonflow/node-shared/mediaTypes";
import useWorkspaceFiles, { listProjects, type WorkspaceProject } from "@/lib/workspaceFiles";
import mentionThumbnail from "@/components/agent/mentionThumbnail.vue";
import videoPlayer from "@/components/videoPlayer.vue";

const props = defineProps<{ directory?: string }>();
const emit = defineEmits<{ create: [] }>();
const projects = ref<WorkspaceProject[]>([]);
const selected = ref(props.directory ?? "");
const folder = ref("assets");
const search = ref("");
const picker = ref<HTMLInputElement>();
const error = ref("");
const loading = ref(false);
const uploading = ref(false);
type Item = { name: string; path: string; type: "file" | "directory"; mime: string };
const items = ref<Item[]>([]);
const visibleItems = computed(() => items.value.filter(item => item.name.toLowerCase().includes(search.value.trim().toLowerCase())));
const preview = ref<{ name: string; mime: string; url: string; release: () => void }>();
let request: AbortController | undefined;

function closePreview() {
  preview.value?.release();
  preview.value = undefined;
}
onBeforeUnmount(() => { request?.abort(); closePreview(); });

// 只用当前用户的项目文件接口，目录按需展开，避免一次扫描全部项目。
async function load() {
  request?.abort();
  const { signal } = request = new AbortController();
  error.value = "";
  loading.value = true;
  items.value = [];
  try {
    if (!props.directory && !selected.value) {
      const list = await listProjects(signal);
      if (signal.aborted) return;
      projects.value = list;
      selected.value = list[0]?.id ?? "";
      return;
    }
    const files = useWorkspaceFiles(selected.value);
    const path = folder.value;
    if (path === "assets" && !(await files.list("", signal)).entries.some(entry => entry.name === path)) return;
    const { entries } = await files.list(path, signal);
    if (!signal.aborted) items.value = entries.map(entry => ({ ...entry, mime: getMediaMimeType({ name: entry.name, type: "" }) }))
      .filter(item => item.type === "directory" || /^(image|audio|video)\//.test(item.mime));
  } catch (cause) {
    if (!signal.aborted) error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    if (!signal.aborted) loading.value = false;
  }
}

watch(() => props.directory, directory => { if (directory) selected.value = directory; });
watch(selected, () => { folder.value = "assets"; });
watch([selected, folder], () => { closePreview(); search.value = ""; void load(); }, { immediate: true });

async function open(item: Item) {
  if (item.type === "directory") { folder.value = item.path; return; }
  const file = useWorkspaceFiles(selected.value).acquireUrl(item.path);
  const signal = request?.signal;
  const url = await file.url;
  if (signal?.aborted) return file.release();
  preview.value = { ...item, url, release: file.release };
}

async function upload(event: Event) {
  const input = event.target as HTMLInputElement;
  const pending = Array.from(input.files ?? []);
  input.value = "";
  if (!pending.length || uploading.value) return;
  const files = useWorkspaceFiles(selected.value);
  const path = folder.value;
  const signal = request?.signal;
  uploading.value = true;
  try {
    if (path === "assets" && !(await files.list("", signal)).entries.some(entry => entry.name === path)) await files.mkdir(path);
    for (const file of pending) {
      if (!/^(image|audio|video)\//.test(getMediaMimeType({ name: file.name, type: "" }))) throw new Error("不支持的文件类型");
      if (file.size > 100 * 1024 * 1024) throw new Error("素材文件不能超过 100 MB");
      await files.write(path + "/" + file.name, file, true, signal);
    }
  } catch (cause) {
    if (!signal?.aborted) ElMessage.error(cause instanceof Error ? cause.message : String(cause));
  } finally {
    uploading.value = false;
    if (!signal?.aborted) void load();
  }
}
</script>

<style scoped lang="scss">
.projectAssets {
  max-width: 1280px;
  margin: auto;
  .toolbar {
    display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
    h2 { margin: 0; font-size: 22px; }
    .projectSelect { width: 220px; }
    .search { width: 200px; margin-inline-start: auto; }
    .el-button { margin: 0; }
  }
  .path { display: flex; align-items: center; gap: 8px; margin: 16px 0; color: var(--el-text-color-secondary); overflow-wrap: anywhere; }
  .items {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 14px;
    .assetItem {
      display: grid; grid-template-rows: 120px auto; place-items: center; gap: 8px; padding: 10px;
      background: var(--el-bg-color); border: 1px solid var(--el-border-color-light); border-radius: var(--el-border-radius-base);
      cursor: pointer; min-width: 0; color: inherit;
      &:hover { border-color: var(--el-color-primary); }
      .thumbnail { width: 100%; height: 100%; }
      > span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    }
  }
}
</style>
