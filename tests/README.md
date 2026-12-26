# 图鉴、发布产物与旧档回归

- 安装：`npm ci`、`npm run install:test-browser`。验证：`npm run build`，先生成 `dist/`，再对同一份发布产物运行 Playwright。
- 仅预览：`npm run build:site`，然后运行 `python3 scripts/serve-phone.py`。同一局域网中的手机可用电脑的局域网地址和 8765 端口访问，而非手机自己的 localhost。
- 首屏请求比较：`node scripts/measure-first-screen.mjs`。旧版用同一脚本传入旧版项目目录和 `--legacy`。脚本统计冷启动、不滚动、屏蔽外站时浏览器请求到的本地文件原始字节，不含 HTTP 协议开销或 CDN 压缩。
- `/legacy-export/` 只读同源浏览器里的旧本地档与截图。历史样本是测试浏览器里创建的隔离数据，仅用于回归验证，不要用现版覆盖样本。
- Netlify 的历史云备份函数不属于主站流程。测试用内存存储验证旧档仍可读取，不连接真实云端。Netlify 构建仍在 Node 22 下运行；正式发布后可用响应头 `X-Night-Garage-Tested-Commit` 核对经过测试的提交。
