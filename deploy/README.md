# 九吨圣诞游园会 · 部署与升级

## 从旧版升级

将本次整包解压到新目录。备份正式 PostgreSQL 和原配置，停掉旧服务后再切换。沿用正式数据库和管理密钥，配置放在 `runtime/.env.local`。服务器首次启动会自动检查数据库结构。试玩库保存在 `runtime/.local-data`，与正式库分开。

## 启动

服务器需要 Node.js 24 和 npm。Windows 双击根目录的 `Windows启动.cmd`，Linux 运行 `bash ./Linux启动.sh`。菜单选 1 试玩，选 2 正式。也可以在启动命令后加 `--demo` 或 `--production`。

- 试玩用姓名登录。管理密钥保存在 `runtime/.local-data/admin-key.txt`。同事可访问服务器局域网地址的 8092 端口。
- 首次选择正式模式时会生成 `runtime/.env.local`。填入 PostgreSQL 连接地址和随机管理密钥，保存后重新启动。也可以事先复制 `runtime/deploy/.env.example` 到 `runtime/.env.local` 再填写。
- 使用正式域名访问根路径，管理台路径为 `/admin`。默认网页端口 8092，API 45570，实时房间 45571。正式模式均绑定本机。Nginx 转发到 8092，保留 `/api/` 和 `/realtime/` 路径，实时房间需要 WebSocket 升级。
- 首次启动需联网下载运行依赖。也可以提前在 runtime 执行 `npx --yes pnpm@11.18.0 install --ignore-scripts --frozen-lockfile --prod`。如需重新构建或运行测试，先用 `--prod=false` 安装完整依赖，再运行 `pnpm build` 和 `pnpm test`。网页构建输出与 public 资源目录一起使用。

## Linux 托管

- systemd 模板位于 `runtime/deploy/systemd`。按模板使用 /opt/jiudun-carnival 和 jiudun-carnival 用户。确保服务用户能访问 Node、配置和运行文件，并能写入 runtime/.local-data。建议先用服务用户装好依赖。
- Docker 部署时先配置 runtime/.env.local。填写容器可访问的数据库地址，网页端口使用 8092。确保容器用户 node 可读取该文件。在 runtime 运行 `docker compose -f deploy/docker-compose.yml up -d --build`。宿主机通过 127.0.0.1:8092 访问。
- Nginx 模板位于 `runtime/deploy/nginx`。替换域名及证书路径，按公司访问规则限制管理台权限。切换版本时刷新静态资源缓存。

## 静态资源和带宽

- 整包已包含高清图、预览图和网页构建结果。正常启动无需生成素材。修改美术源文件时，可在装有 FFmpeg 和 ffprobe 的环境中先执行 `pnpm run pack:previews`，再执行 `pnpm build`，一起发布 public 和 dist/web。保留图集 URL 的版本查询参数。
- 大家集中入园时，建议用 CDN 缓存 `/assets/`、`/audio/`、`/fonts/`。转发并遵守源站的 Cache-Control 和 Vary，支持 Brotli、gzip 和音频范围请求。文件名带哈希的脚本及样式可缓存一年，普通素材一小时。更新同名素材时刷新对应 CDN 缓存。首页及管理页需要重新验证，API 和实时连接绕过缓存。
- 本机手机模拟中，按 350 人均无缓存估算，入园至可走动合计约 1.84 GB。四套服装同屏并原地停留 10 秒时，按样本折算累计约 2.32 GB。若要在 60 秒内发出 2.32 GB，静态流量平均约 310 Mbps。此为客户端合计下载估算，实际源站流量取决于缓存命中和进园时段，还需为活动期间的后续加载和实时通信预留带宽。

## 上线核对

1. 访问 `/api/health`，正式模式应返回 ok 为 true、storage 为 PostgreSQL、demo 为 false。再用邀请码进园并确认能看到同事。
2. 在管理台核对礼物品类、库存、集图名额和暂停状态。新建正式库默认库存为 0，录入实际数量并保存后再开放。新库默认截止时间为北京时间 2027 年 1 月 1 日 23 时 59 分 59 秒。
3. 日志保存在 runtime/.local-data/server.log 和 web.log。手动启动时按 Ctrl+C 停止。
