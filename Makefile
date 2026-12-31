.PHONY: help install \
        dev dev-web dev-server dev-desktop dev-plugins \
        build build-web build-desktop build-nodes build-tools build-ext build-mcp build-teams \
        start typecheck version clean \
        docker-build docker-up docker-down docker-logs

# ============================================================
# 版本与公共变量
# ============================================================
APP_NAME   := toonflow
OUTPUT_DIR := build
# 从 appVersion.ts 提取默认版本号（发布流程可用环境变量 appVersion 覆盖源码值）
APP_VERSION := $(shell sed -n 's/.*|| *"\([^"]*\)".*/\1/p' appVersion.ts 2>/dev/null | head -1)
ifeq ($(APP_VERSION),)
APP_VERSION := unknown
endif
GIT_COMMIT := $(shell git rev-parse --short HEAD 2>/dev/null || echo unknown)

# Docker 链路参数（make docker-up COMPOSE='docker compose -p other' 可覆盖）
COMPOSE         ?= docker compose
COMPOSE_SERVICE := toonflow

GREEN  := \033[0;32m
YELLOW := \033[0;33m
NC     := \033[0m

help: ## 显示帮助
	@echo ""
	@echo "$(APP_NAME) 构建工具  (版本 $(APP_VERSION))"
	@echo ""
	@echo "$(YELLOW)日常开发:$(NC)"
	@echo "  install       - 安装全部 workspace 依赖（bun install，含补丁）"
	@echo "  dev           - 同时启动 web + server 开发进程（watch）"
	@echo "  dev-web       - 仅启动 web（Vite，--host）"
	@echo "  dev-server    - 仅启动 server（bun --watch，NODE_ENV=dev）"
	@echo "  dev-desktop   - 启动桌面端开发流程（Electrobun）"
	@echo "  dev-plugins   - dev 模式构建 nodes/tools/ext 插件（改插件后跑）"
	@echo ""
	@echo "$(YELLOW)构建:$(NC)"
	@echo "  build         - 全量构建：nodes/tools/ext + web + server → build/"
	@echo "  build-web     - 仅构建 web → build/web"
	@echo "  build-desktop - 构建桌面端"
	@echo "  build-nodes   - 构建全部节点包 → build/nodes"
	@echo "  build-tools   - 构建全部工具包 → build/tools"
	@echo "  build-ext     - 构建全部扩展包 → build/ext"
	@echo "  build-mcp     - 构建 MCP 包"
	@echo "  build-teams   - 构建团队包"
	@echo ""
	@echo "$(YELLOW)生产与检查:$(NC)"
	@echo "  start     - 生产启动：运行 build/server/index.js（需先 make build）"
	@echo "  typecheck - 全 workspace 类型检查（tsc / vue-tsc）"
	@echo "  version   - 显示版本信息"
	@echo "  clean     - 清理构建产物 build/"
	@echo ""
	@echo "$(YELLOW)Docker:$(NC)"
	@echo "  docker-build - 构建生产镜像（多阶段：whisper + assets + builder）"
	@echo "  docker-up    - 启动容器（127.0.0.1:3000，数据卷 toonflowData）"
	@echo "  docker-down  - 停止并移除容器与网络（数据卷保留）"
	@echo "  docker-logs  - 跟随查看容器日志"
	@echo ""
	@echo "$(YELLOW)可覆盖变量:$(NC)"
	@echo "  COMPOSE=$(COMPOSE)  COMPOSE_SERVICE=$(COMPOSE_SERVICE)"
	@echo ""

version: ## 显示版本信息
	@echo "版本: $(APP_VERSION)  Git: $(GIT_COMMIT)"

clean: ## 清理构建产物
	rm -rf $(OUTPUT_DIR)
	@echo "$(GREEN)✓ 已清理 $(OUTPUT_DIR)/$(NC)"

# ============================================================
# 依赖安装 / 日常开发
# ============================================================

install: ## 安装全部 workspace 依赖（patchedDependencies 由 bun 自动应用）
	bun install
	@echo "$(GREEN)✓ 依赖安装完成$(NC)"

dev: ## 同时启动 web + server 开发进程
	bun run dev

dev-web: ## 仅启动 web（Vite，--host）
	bun run dev:web

dev-server: ## 仅启动 server（bun --watch，NODE_ENV=dev）
	bun run dev:server

dev-desktop: ## 启动桌面端开发流程（Electrobun）
	bun run dev:desktop

dev-plugins: ## dev 模式构建 nodes/tools/ext 插件（开发期改插件后执行）
	bun run dev:plugins

# ============================================================
# 构建（产物统一进 build/，Dockerfile 与 make start 均消费该目录）
# ============================================================

build: ## 全量构建：nodes/tools/ext + web + server → build/（buildStandalone.ts，与镜像产物一致）
	bun run build:server

build-web: ## 仅构建 web → build/web
	bun run --filter '@toonflow/web' build

build-desktop: ## 构建桌面端
	bun run build:desktop

build-nodes: ## 构建全部节点包 → build/nodes
	bun run build:nodes

build-tools: ## 构建全部工具包 → build/tools
	bun run build:tools

build-ext: ## 构建全部扩展包 → build/ext
	bun run build:ext

build-mcp: ## 构建 MCP 包
	bun run build:mcp

build-teams: ## 构建团队包
	bun run build:teams

# ============================================================
# 生产启动 / 检查
# ============================================================

start: ## 生产启动：运行 build/server/index.js（需先 make build）
	bun run start:server

typecheck: ## 全 workspace 类型检查
	bun run typecheck

# ============================================================
# Docker（compose.yaml：服务 toonflow，127.0.0.1:3000，数据卷 toonflowData）
# ============================================================

docker-build: ## 构建生产镜像
	$(COMPOSE) build

docker-up: ## 启动容器（后台；compose 首次启动会对无镜像服务自动构建）
	$(COMPOSE) up -d $(COMPOSE_SERVICE)
	@echo "$(GREEN)✓ http://127.0.0.1:3000$(NC)"

docker-down: ## 停止并移除容器与网络（数据卷保留）
	$(COMPOSE) down

docker-logs: ## 跟随查看容器日志
	$(COMPOSE) logs -f $(COMPOSE_SERVICE)
