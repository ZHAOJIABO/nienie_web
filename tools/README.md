# 从照片制作头像纹理

使用 Node.js 24，先运行 `npm ci` 安装依赖（含 pngjs）。只处理获授权的照片。请先在本地移除定位等元数据，选一张清晰的单人正面 JPEG 或 PNG（不超过 10 MiB），原图不要放进仓库或公开目录。

通过密钥管理器将 `OPENAI_API_KEY` 注入当前环境，脚本不会自行加载 `.env`。以下示例在项目根目录运行：

```sh
mkdir -p -m 700 "$HOME/portrait-staging"
node tools/create-portrait.mjs \
  --photo "$HOME/Pictures/portrait.jpg" \
  --id pat --name-en 'Pat' --name-zh '小派' \
  --out "$HOME/portrait-staging" --send-photo
```

- 默认 `--provider openai`。改用 RelayRouter：设置 `RELAY_API_KEY` 并在上面的命令追加 `--provider relayrouter`。默认地址 `https://api.relayrouter.app`，可设置 `RELAY_BASE_URL=https://api.relayrouter.ai`，支持带 `/v1`。此时默认图片模型为 `gpt-image-2`，三次请求都经过中转平台，不回退到直连。请确认允许该平台及上游处理照片。
- `--style pop`（默认潮玩）、`--style clay`（黏土）或 `--style anime`（日系）。每款独立调用，不复用其他款的几何参数。
- `--body auto`（默认）先用视觉模型看原照片判断构图：`head` 头像、`half` 半身（保留头、肩、躯干、手臂，没有腿脚）、`full` 全身（含腿脚）。也可以直接传 `--body head|half|full` 跳过这次判断。半身和全身时，第二步还会让视觉模型按成图轮廓估计头身比、颈宽、肩宽、躯干宽/深、手臂宽/长、腿宽/长（`geometry.bodyType` 及 `headRatio`、`neckWidth`、`shoulderWidth`、`torsoWidth`、`torsoDepth`、`armWidth`、`armLength`、`legWidth`、`legLength`，均为相对身高的比例）。引擎用成图的透明剪影做正面轮廓，再用这些参数决定各部位的厚度，所以同一张照片不同构图会有不同的立体造型。
- `--send-photo` 明确同意本次上传。（`--body auto` 时先做一次构图分类。）再把原始文件（包括尚未移除的元数据）发给所选服务生成正常图。然后让视觉模型分析这张成图，返回几何、颜色和眼嘴纵坐标。最后用同一张成图编辑按压表情，程序仅融合眼嘴附近区域，保留正常图的透明轮廓；按压图可为 RGB 或 RGBA。该方法不保证语义正确或五官完全对齐。调用可能收费；缺少确认不会上传。不要将密钥写在命令参数中。
- `--id` 须匹配 `^[a-z][a-z0-9_-]{0,31}$`，中英文名称各 1–48 字符，不含控制字符或尖括号。`--out` 必须是已存在、项目外、非公开的私有目录，已有同名 ID 不会被覆盖。
- 可选 `--vision-model`（默认 `gpt-4o-mini`）需支持图片输入和 JSON 模式；`--image-model`（默认 `gpt-image-1`）需支持透明背景编辑并返回 base64 编码的 1024×1024 非交错 8 位 RGBA PNG。

## 验收和部署

输出到 `--out` 下的 `<id>/`，只包含 `config.json`、`normal.png` 和 `pressed.png`。几何参数按范围截断；响应异常或图片校验失败时停止，不自动重试。若中断后目录残留，请人工检查后再处理。

叠放两张图检查：均为正方形透明底、纯平面居中正面，人物占满画布；头像构图头顶贴顶、眼睛约在高度 46%、衣领延伸到底边；半身构图头发贴顶、腰部抵到底边；全身构图头发贴顶、双脚抵到底边。切换时应只有表情变化，不应有轮廓跳动。模型不能保证像素级对齐；请人工检查隐私、相似度和边缘，必要时修图。确认可公开后，手动将整个 `<id>/` 复制到 `assets/squishies/` 下，按部署环境设置可读权限。工具不会自动发布。

## 手工制作和验收（无需 AI）

[眼镜仔](../assets/squishies/portrait/config.json) 是从既有造型烘焙得到的 `radial` 样例。手绘或其他 AI 输出的普通图片请使用 `front`，不要直接覆盖径向贴图。下面是一份最小实用示例。在 `assets/squishies/pat/` 下保存 `config.json`，同目录放 `normal.png` 和 `pressed.png` 后重启后端：

```json
{
  "version": 1,
  "id": "pat",
  "name": {"en":"Pat", "zh":"小派"},
  "geometry": {"template":"human", "faceWidth":1.08, "faceHeight":1.09, "noseHeight":0.1, "earSize":0.16, "hairHeight":0.08, "scale":0.8},
  "textures": {"mapping":"front", "normal":"normal.png", "pressed":"pressed.png", "skin":"#ffc397", "hair":"#17161c", "clothing":"#161921"},
  "physics": {"preset":"egg"},
  "shell": {"enabled":true, "thickness":0.038, "transparency":0.93, "crackAt":0.055, "shatterAt":0.13, "detachAt":0.22},
  "juice": {"enabled":true, "type":"cream", "color":"#ffca42"},
  "preserveTexture": true
}
```

- ID 与目录名一致，不能占用内置 ID；发布后保持稳定以沿用历史、权限和订单。配置限 16 KiB，不能添加未声明字段。启动日志 `[squishies] skipped` 表示配置无效、重名或缺文件，不影响其它款式。
- `human` 的 `faceWidth / faceHeight / noseHeight / earSize / hairHeight / scale` 范围依次是 0.90–1.16、0.95–1.22、0.04–0.16、0.06–0.20、0–0.12、0.72–0.85。也可以把整个 `geometry` 替换成 `{"template":"round","width":1.1,"height":0.8,"depth":1.0}`，宽深 0.6–1.4，高 0.5–1.1。全新的拓扑或玩法仍需扩展引擎。
- 正方形 PNG/WebP，建议 1024，最大边长 4096，每张不超过 16 MiB。文件名只用英文字母、数字、下划线和连字符，扩展名小写，不能引用外部 URL。`front` 的三种颜色补全侧面、背面和透明区；`round` 用 skin 补全。可在顶层加 `"thumbnail":"thumbnail.webp"`，否则首页调用游戏引擎渲染带壳缩略图。新人物包还使用 `jaw`（下颌宽度偏移）、`depth`（前后半径）、`hairWave`（发束起伏）、`earY` 和 `noseY`（向上为正）控制几何；形状叠加正常图透明轮廓。`radial` 直接使用引擎坐标贴图，必须另配封面。
- `egg` 为流心手感，`clay` 为黏土，`soft` 跟随底部手感选择。流心类型 `cream` 浓稠或 `yolk` 稀，依赖 `egg` 和脆壳。`preserveTexture: true` 关闭揉混、染色。壳厚 0.02–0.12、透光 0–1，裂开、碎裂和脱落阈值在 0.01–1 内依次递增。普通软体可设 `physics.preset` 为 `soft`，`shell` 和 `juice` 各设为 `{"enabled":false}`。
- **公开范围**：首页、后台、账号历史、权限和商品初始化共享目录；默认可玩，新单品默认未上架。已有商品、礼包、已购权益不会自动改写。锁定只限制游玩，不保护贴图。上架前请审核授权及内容，不要把原图、密钥或私人信息放入数据包。

## 测试

可选 Chrome 集成验收：安装本地 Google Chrome、Node 24.4+，项目根目录运行 `npm i --prefix .shorts-deps playwright-core three@0.170.0`，再运行 `sh server/run-node.sh tools/check-squishy-browser.mjs`。它用临时目录、模拟正面图和内存数据库，不调用 AI。

离线测试（模拟 fetch，不需要密钥）：

```sh
node --test server/test/create-portrait.test.mjs
```
