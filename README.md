# mihomo-lite

自动跟随上游 [MetaCubeX/mihomo](https://github.com/MetaCubeX/mihomo) 正式版与 Alpha 版编译的 **Android arm64-v8 瘦身内核**。

## 特点

- **不 Fork 上游源码**：CI 每次直接拉取官方干净 tag / commit 编译，零合并冲突。
- **内置自更新重定向**：编译前自动将 `component/updater/update_core.go` 的更新源指向本仓库，首次替换后，后续在 Web 面板点「更新核心」都会自动拉取本仓库最新瘦身版，不会回退到官方 `with_gvisor` 大体积版本。
- **编译裁剪（`-tags`）**：
  - 移除 `with_gvisor`（完整保留 `tun.stack: mips` 与 `system`）
  - 启用 `no_tailscale,no_easytier,no_zerotier,no_naive,no_fake_tcp`
- **精准 15 分钟自动同步**：由 Cloudflare Workers Cron（源码见 [worker/](worker/)）每 15 分钟对比上游正式版与 Alpha 版 `version.txt`，仅在发现新版本时通过 `workflow_dispatch` 秒级触发构建（无无效跳过日志、不受 GitHub 60 天无提交禁用定时限制，也支持在 Actions 手动触发）。
