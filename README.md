# 视频壁纸 · Video Wallpaper

给 [EchoMusic](https://github.com/hoowhoami/EchoMusic) 用的全局动态背景主题插件。

把任意本地视频设为窗口背景，铺满侧栏与内容区；并提供**遮罩浓度**与**背景模糊**两个调节项，解决「视频太花、字看不清」这个绕不开的问题。

![界面预览](assets/screenshot.jpg)

---

## 功能

| 功能 | 说明 |
| --- | --- |
| 全局动态背景 | 视频铺满整个窗口，侧栏、内容区、外层留白共用同一层背景 |
| 随时更换 | 主题设置面板里点「更换视频…」，走系统文件选择器，支持 mp4 / webm / mov / m4v |
| 遮罩浓度 | 0–90%，压在视频与 UI 之间。画面太亮或太杂时往上拉，文字立刻能读 |
| 背景模糊 | 0–40px，想要柔和的氛围感时用；模糊时自动轻微放大，不会露出边缘透明带 |
| 尊重减少动效 | 窗口不可见、或系统开启「减少动态效果」时自动暂停播放，不空转解码 |
| 不复制文件 | 只登记文件授权，40MB 的视频也不会被拷进插件目录 |
| 授权失效兜底 | 原文件被移动或删除时回落到内置背景，不会白屏或报错 |

---

## 环境要求

- **EchoMusic ≥ 2.3.2-beta.10**（需要 `requestFiles` / `openMedia` 接口）
- Manifest 能力：`theme`、`localFiles`

---

## 安装

### 方式一：插件源（推荐）

在 EchoMusic「插件管理 → 插件源」中添加：

```
https://github.com/Wy12aa/EchoMusic-video-wallpaper
```

### 方式二：本地安装

下载本仓库 zip，解压到：

```
%APPDATA%\echo-music\plugins\video-wallpaper
```

安装后到「插件管理」启用，再到「个性主题 → 动态」里选择 **自定义视频**。

---

## 使用

1. 在「个性主题」中选中「自定义视频」
2. 展开下方的**插件专属设置**
3. 点「更换视频…」，选一个本地视频文件
4. 如果文字看不清，把「遮罩浓度」拉到 **50–65%**

设置即时生效并保存，不需要重启客户端。

---

## 注意事项

- **插件不附带任何视频素材。** 默认是深色底图，需要你自己选一个视频，这是有意为之——避免把别人的壁纸作品打包分发。
- **视频规格建议**：≤ 1080p、≤ 15 秒、码率 5–8 Mbps。4K 高码率视频会显著增加 GPU 解码开销与耗电，低配机器或笔记本用电池时更明显。
- **文件授权是持久化的**，但如果移动或删除了原文件，背景会失效，重新选一次即可。
- **卸载插件会撤销文件授权**，但不会删除你的原视频文件。
- **只支持本地文件**，不支持网络直链播放。
- 视频播放依赖系统解码器，个别编码（如某些 HEVC / AV1）可能不被支持，建议用 H.264 的 mp4。

---

## 目录结构

```
video-wallpaper/
├── manifest.json                插件清单
├── index.js                     插件入口（主题注册 + 设置面板 + 背景组件）
├── icon.svg                     插件图标
├── echo-plugins.json            插件源自索引（别人添加本仓库为源时读取）
└── assets/video-wallpaper/
    └── poster.png               主题卡片预览图（也是无视频时的底图）
```

如果你想让插件自带一个默认背景，把视频放到 `assets/video-wallpaper/background.mp4` 即可，无需改代码。

---

## 技术说明

基于 EchoMusic 的全局主题 API：

```js
ctx.theme.register({
  id: 'video-wallpaper',
  type: 'dynamic',
  variants: { light, dark },
  settings: { defaults, validate, component },   // 更换视频 / 遮罩 / 模糊
  decorations: { background: VideoComponent },    // 背景动画层
});
```

- 选视频：`ctx.fs.requestFiles({ persist: true, filters })` 取得文件引用
- 播放：`ctx.fs.openMedia(fileRef)` 取得短期租约 URL，切换或卸载时 `release()`
- 动画：所有播放与暂停都受 `theme.motionEnabled` 控制
- 遮罩与模糊为纯 CSS，拖动滑块不会重新加载视频

参考文档：[EchoMusicPlugins](https://github.com/hoowhoami/EchoMusicPlugins) 的 `docs/themes.md` 与 `docs/files-and-downloads.md`。

---

## 免责声明

本项目为第三方插件，与酷狗音乐、EchoMusic 官方无隶属关系。插件本身不提供、不存储、不分发任何音视频内容，所有背景素材由使用者自行提供，请确保你拥有相应素材的使用权。
