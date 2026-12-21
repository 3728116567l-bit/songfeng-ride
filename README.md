# 松风骑行

沿云杉湖山道骑完 2.40 公里。全程有 6 个路段、9 个情境目标。会车时减速、沿湖超车、上坡稳住踏频，最后挑战 220 米冲刺。速度表固定在左下角，其他五项读数沿底部排列。达成目标后，左上角会显示结果并播放一次完成音。

## 在另一台电脑上玩

1. 登录有仓库访问权限的 GitHub 账号，进入仓库，点 **Code → Download ZIP**。
2. 解压整个文件夹，双击 [dist/松风骑行.html](dist/松风骑行.html)，推荐使用 Chrome 或 Edge。游戏资源已内嵌，离线也能玩。
3. 按住 W 或 ↑ 直接起步，松开后滑行减速直至停车。上坡减速更快，下坡滑得更远。可以在地图中选择单独路段练习。

| 操作 | 按键 |
| --- | --- |
| 开始、暂停或继续 | 空格 |
| 踩踏加速、刹车 | ↑ ↓ 或 W S |
| 左右移动 | ← → 或 A D |
| 第一和第三视角 | V |
| 路线与分段 | M |
| 操作说明和任务音效开关 | H |
| 环境音开关 | B |
| 全屏 | F |

移动设备上滑后按住加速，下滑刹车，松手滑行，双击切换视角。心率和热量为游戏模拟值。

## 修改并同步

要在多台电脑间反复编辑，推荐使用 GitHub Desktop 登录同一账号，选择 **File → Clone repository**，选中本仓库并克隆。在 VS Code 打开包含 package.json 的目录。已用 Node.js 24 测试。

```sh
npm ci
npm run build
npm test
```

首次安装或依赖更新后运行 `npm ci`。修改源码后运行 `npm run build`，刷新 dist 里的网页即可。打包会覆盖该网页，持久修改请写在 src 里。可选的 `npm run check` 用本机 Chrome 检查布局和第一项任务的反馈。Chrome 不在默认位置时用环境变量 `CHROME_PATH` 指定可执行文件路径。

每次换电脑先在 GitHub Desktop 里点 **Fetch origin**，有更新就点 **Pull origin**。编辑结束并重新打包后，将源码和 dist 一起提交，点 **Push origin**。只用 ZIP 下载的副本不会自动同步。

| 修改内容 | 主要文件 |
| --- | --- |
| 骑行速度、目标条件、提示语 | src/ride.js |
| 路线、坡度与分段 | src/route.js |
| 运动数据、任务栏和位置 | src/hud.js、src/ride-ui.css、src/index.html |
| 提示音和环境音 | src/audio.js |
| 输入、镜头和事件分发 | src/main.js、src/scene.js |
| 地图、菜单与成绩 | src/map.js、src/panels.js、src/review.js |
| 场景与美术资源 | src/landscape.js、src/cyclist.js、src/cockpit.js、assets/ |

三维渲染使用 Three.js，数字字体使用 Barlow Semi Condensed。打包网页包含对应许可。图像生成说明见 assets/图像素材.txt。
