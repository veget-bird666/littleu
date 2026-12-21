# LittleU 部署与 CI/CD

## 部署方案

GitHub Actions 先运行前端测试、构建和后端测试。仅 main 分支通过检查后执行部署；dev、功能分支和 PR 只检查。

前端在 GitHub runner 上构建。流水线只通过 SSH/SCP 传输前端 dist、后端源码和部署配置，服务器使用 Docker 构建缓存生成镜像。服务器不需要安装 Node/Python，也不用上传或拉取业务镜像。首次构建仍需要基础镜像源及 PyPI；当前服务器已有所需基础镜像，已验证构建成功。

曾实测完整镜像压缩包经 SCP 传输仍然很慢，所以改用通常不到 1 MB 的应用发布包。前端依赖安装在 GitHub 完成，服务器仅把静态产物放进 Nginx 镜像；后端只有依赖变化时才需要重新下载 Python 包。

服务器需有 Docker、Docker Compose、curl、gzip、flock，部署账号需能免密执行 sudo docker。这里使用 ubuntu；SSH 端口为 22。

## GitHub 配置

在仓库 Settings → Environments 创建 `production`。为该环境添加 Secrets：

| 名称 | 内容 |
| --- | --- |
| DEPLOY_HOST | 82.156.15.50 |
| DEPLOY_USER | ubuntu（小写） |
| DEPLOY_SSH_KEY | 专用部署私钥完整内容，不使用登录密码 |
| DEPLOY_KNOWN_HOSTS | 经确认的服务器 SSH 公钥记录，格式为 IP、算法、公钥 |

公钥需提前追加到服务器的 `~/.ssh/authorized_keys`。私钥只存放在自己的安全目录和 GitHub Secrets，不得提交。

在该环境添加 Variable `DEPLOY_PORT`，首次使用 `8080`。腾讯云安全组按需放行 TCP 8080；自动部署需要 runner 能访问 TCP 22。不要为此关闭整个防火墙。

建议给 production 配置审批规则，给 main 配置分支保护并要求 CI 通过。第一次启用时需将本次功能分支合并进 main。

## 服务器目录

```text
~/littleu/releases/
├── <commit SHA>/
│   ├── compose.yaml
│   ├── deploy.sh
│   └── .env              # 镜像版本、监听端口
├── current -> <成功发布目录>
└── deploy.lock
```

应用发布包完成健康检查后删除；版本源码、构建产物及版本镜像保留以便回滚。定期检查 `docker system df` 和磁盘空间，确认回滚版本后再定向清理旧镜像及发布目录，不要直接清空所有容器和卷。

## 首次验证与替换旧网站

1. main 推送触发流水线，或在 main 上手动运行 Actions。
2. 在服务器执行 `curl -f http://127.0.0.1:8080/api/health`。
3. 浏览器访问 `http://82.156.15.50:8080`。如果本机检查成功但外网失败，检查安全组及 UFW。
4. 确认后停止占用 80 端口的旧前端容器：`sudo docker stop virtual-pal-frontend`。保留旧容器、镜像和数据卷。
5. 将 GitHub 环境变量 `DEPLOY_PORT` 改为 `80`，在 main 上重新运行部署。
6. 验证 `http://82.156.15.50/` 和 `/api/health`。

旧后端、Redis、MinIO 并不是 LittleU 的依赖，不能为了释放端口盲目删除数据卷。它们的下线可以另行处理。正式对外运行时，另行配置域名与 HTTPS。

## 回滚

部署脚本在容器更新或健康检查失败时会尝试恢复前一个成功发布的 Compose 配置。首次发布没有上一个版本；应用上传或镜像构建失败不会触碰正在运行的服务。容器更新过程中可能短暂中断，这不是零停机部署。

手动回滚时进入目标版本目录执行：

```bash
cd ~/littleu/releases/<目标提交SHA>
sudo docker compose up -d --no-build --pull never --wait --wait-timeout 120
curl -f http://127.0.0.1:8080/api/health
# 检查通过后再更新 current 指向
ln -sfn "$PWD" ../current
```

检查 `.env` 中的端口是否与当前要求一致。切换端口期间回滚到旧网站，可先停止 LittleU 的 frontend，再启动 `virtual-pal-frontend`。

## 本地或可访问镜像源的服务器手动构建

在仓库根目录执行：

```bash
docker compose up -d --build --wait
```

默认端口 8080。北京服务器直连 Docker Hub 可能超时，此命令依赖基础镜像源可用。当前服务器的镜像加速配置可用，已缓存所需基础镜像；自动流水线同样会复用这些基础镜像与依赖缓存。

前端由 Nginx 提供静态文件并将 `/api/` 转发给后端。后端不发布宿主机端口，使用非 root 用户启动，不启用 reload。容器日志有轮转限制。现有前端 Mock 功能不变。
