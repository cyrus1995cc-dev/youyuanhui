# 九吨圣诞游园会

新版双旦线上游园会，包含园区、六个小游戏、实时多人互动、管理台和部署脚本。

## 快速启动

- Windows 双击 `deploy/Windows启动.cmd`
- Linux 运行 `bash ./deploy/Linux启动.sh`
- 也可以在项目目录运行 `node scripts/start-all.mjs --demo`

服务器需要 Node.js 24。完整部署说明见 [deploy/README.md](deploy/README.md)，版本变化见 [deploy/更新说明.md](deploy/更新说明.md)。

## 开发

```bash
pnpm install
pnpm build
pnpm test
```

正式环境请使用独立数据库和 `runtime/.env.local`，不要把密钥或运行数据提交到仓库。
