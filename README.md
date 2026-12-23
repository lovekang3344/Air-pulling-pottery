# 空气捏陶

隔空捏陶的纯前端网页游戏：双指捏合抓握、内外推拉改粗细、上下拽改高矮；握拳局部涂写、松开手掌停笔，颜色与颗粒笔在底部面板点选；最后拍一张人器同框的合照保存到本地。无摄像头时可用「塑形/上色」模式切换与手指/鼠标拖动。

## 本地运行

```bash
npm install
npm run dev
```

生产构建：`npm run build`（输出到 `dist/`），本地预览：`npm run preview`。

## 发布到 GitHub Pages

仓库开启 **Settings → Pages → Build and deployment → GitHub Actions** 后，推送到 `main` 分支即可自动发布（见 `.github/workflows/deploy.yml`）。构建使用相对路径（`base: './'`），也适合放在项目子路径下。

## 说明

- 摄像头默认不采集、不显示；仅在点击「开启手势」时于本地运行 MediaPipe 手部识别，或在点击「合照」时采集一帧人像合成 PNG，图片不上传。
- 手势模型与 WASM 从 jsDelivr / Google 官方 CDN 加载，需联网首次加载；若不可用可自动降级为手指/鼠标拖动塑形。
- 摄像头权限要求 HTTPS（GitHub Pages 原生满足）。
