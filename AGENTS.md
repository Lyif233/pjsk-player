# AGENTS.md — PJSK Player 仓库导航与开发约定

> 本文档面向 AI Coding Agent，用于快速定位代码职责与修改入口，**避免全量读取仓库文件（尤其是 `lyrics/*.ttml` 与图片资源目录）**。

---

## 1. 项目概览与技术栈

- **定位**：纯静态 Web 端《世界计划（Project SEKAI）》多角色分词着色逐字歌词播放器。
- **技术栈**：零构建（无打包器 / 无 `package.json`），原生 HTML + CSS + ES Modules (`type="module"`) + Vue 3（CDN `unpkg.com/vue@3/dist/vue.global.js`）。
- **外部歌词库（CDN ESM）**：
  - `@applemusic-like-lyrics/ttml@1.0.1`（`esm.sh`）：标准 AMLL TTML 解析（`TTMLParser`）。
  - `@applemusic-like-lyrics/lyric@1.1.0` + `pako@2.1.0`（`esm.sh`）：仅在转换页使用，用于解密/解析 QRC、KRC、YRC、LRC/SPL。
- **本地运行**：任意静态服务器即可，例如 `python3 -m http.server 8080`。

---

## 2. 文件与目录索引

### 核心代码文件

| 文件 | 职责 | 关键符号 / 要点 |
| --- | --- | --- |
| `characters.js` | **单一事实源**：26 名 PJSK 角色配色/头像/中英日别名 + 6 团体主题色 | `DEFAULT_THEME_COLOR` (`#33ccbb`)、`PJSK_UNITS`、`PJSK_CHARACTERS`、`resolveCharacter()`、`resolveCharacterByColor()`、`resolveUnitTheme()`、`buildVocalColor()` |
| `index.html` | **歌曲库首页**（内联 CSS + JS） | 读取 `songs.json` 渲染封面墙；展示团体徽章与歌词状态徽章（`完整` / `基础歌词` / `不可用`）；筛选弹窗（状态 + 6 团体 + 排序）；点击后将歌曲对象写入 `localStorage` 并跳转 `player.html?id=<id>`。注：`UNITS` 常量需与 `characters.js` 保持一致 |
| `player.html` | **播放器页面模板**（Vue 3） | 左侧封面/进度/播放与「译」「音」开关；右侧歌词滚动区、前奏/句间三圆点间奏指示器、角色头像环、逐字 `<span>`、下方叠排罗马音与翻译、底部静态译者署名行；支持 `?demo` 调试边框 |
| `player.js` | **播放器核心逻辑**（ES Module） | 加载缓存/回退读 `songs.json` → 应用团体色 CSS 变量 → `TTMLParser` + 原生 `DOMParser` 提取词级 `ttm:agent` (`parsePjskTTML`) → `requestAnimationFrame` 零偏移逐字扫光 (`updateActiveWordSweep`) + 提前 `250ms` 居中滚动 + 长间奏（≥ 5s）检测 + 键盘快捷键 |
| `player.css` | **播放器样式** | 全局默认 `#33ccbb`（`--theme` / `--theme-rgb` / `--bg` 由 `player.js` 按歌曲团体动态覆写）；多色垂直渐变（`background-clip: text`）+ 逐字水平扫光遮罩（`mask-image` 35%→100%）；间奏呼吸动画；竖屏（`< 4:3`）自适应纯歌词模式 |
| `converter.html` | **独立前端 TTML 转换工具页**（不在首页展示入口） | 拖拽/粘贴角色源（XLRC / Sekaipedia HTML & Wikitext）+ 时间轴源（AMLL `.ttml` / QRC / KRC / YRC / 网易云 JSON / LRC）+ 译/音 LRC，提供逐行对比预览、异常高亮、手动微调与 `.ttml` 导出 |
| `converter.js` | **转换与对齐引擎**（ES Module） | `parseRoleSource()`、`parseTimelineSource()`、`decodeKrcBytes()`、`buildAlignedLines()`（字符级模糊对齐 + 多行罗马音合并）、`buildTtmlXml()` |

### 数据、资源与文档

| 路径 | 职责 | Agent 读取建议 |
| --- | --- | --- |
| `songs.json` | 全库歌曲清单与元数据 | 增删改歌曲或检查 `unit` / `lyricType` 时读取 |
| `lyrics/*.ttml` | AMLL TTML 逐字歌词文件（按歌曲 `id` 命名） | **不要全量读取**，仅按需读取单首目标文件 |
| `chara_icons/` | 26 名角色头像 PNG（`chr_ts_1.png` ~ `chr_ts_26.png`，含初音 5 个团体世界变体 `21_2` ~ `21_6`） | **无需读取**，路径映射见 `characters.js` |
| `jacket/` | 专辑封面 PNG（按歌曲 `id` 命名） | **无需读取** |
| `screenshots/` | README 展示截图 | **无需读取** |
| `README.md` | 项目简介与快速开始 | 仅在功能/目录结构发生显著变化时更新 |
| `CUSTOM.md` | 歌曲配置、TTML 角色格式规范、26 角色表与 `converter.html` 使用指南 | 修改歌词格式、角色约定或 `songs.json` 字段时同步更新 |

---

## 3. 核心数据结构与约定

### 3.1 `songs.json` 字段
```json
{
  "id": "19",
  "title": "シャルル",
  "artist": "東雲絵名&暁山瑞希",
  "cover": "./jacket/19.png",
  "lyric": "./lyrics/19.ttml",
  "lyricType": "chara",
  "unit": "25",
  "neteaseId": "1935705479"
}
```
- `lyricType`：`"chara"`（完整角色分色）| `"basic"`（无分色基础逐字）| `"none"`（无歌词）。
- `unit`：团体简称，取值限定为 `vs` / `ln` / `mmj` / `vbs` / `ws` / `25`。
- 音频优先级：`audio`（若提供）> `neteaseId`（拼网易云外链）。

### 3.2 团体简称与主题色（`PJSK_UNITS`）
| `unit` | 团体 | 主题色 | 初音未来变体写法 | 头像文件 |
| --- | --- | --- | --- | --- |
| `vs` | VIRTUAL SINGER（也是全局界面默认色） | `#33ccbb` | `初音未来` / `初音未来(vs)` | `chr_ts_21.png` |
| `ln` | Leo/need | `#4455dd` | `初音未来(ln)` | `chr_ts_21_2.png` |
| `mmj` | MORE MORE JUMP! | `#88dd44` | `初音未来(mmj)` | `chr_ts_21_3.png` |
| `vbs` | Vivid BAD SQUAD | `#ee1166` | `初音未来(vbs)` | `chr_ts_21_4.png` |
| `ws` | Wonderlands×Showtime | `#ff9900` | `初音未来(ws)` | `chr_ts_21_5.png` |
| `25` | 25時、ナイトコードで。 | `#884499` | `初音未来(25)` | `chr_ts_21_6.png` |

### 3.3 PJSK × AMLL TTML 扩展约定
- 根节点：`itunes:timing="Word"`（或 `"Line"`），行内空白敏感，逐字 `<span>` 间禁止插入格式化换行/空格。
- 演唱者：`<head><metadata>` 中用 `<ttm:agent type="person" xml:id="v1"><ttm:name type="full">角色名</ttm:name></ttm:agent>` 声明。
- 多人合唱（含全员）：统一在 `ttm:agent` 中空格分隔列出全部 ID（如 `ttm:agent="v1 v2 v3 v4 v5"`），播放器一律生成 `180deg` 多色垂直渐变。
- 行内切人：采用扁平结构，在对应逐字 `<span>` 上直接附加 `ttm:agent="..."` 覆盖行级默认角色。
- 翻译 / 罗马音：行内 `<span ttm:role="x-translation" xml:lang="zh-Hans">` 与 `<span ttm:role="x-roman" xml:lang="ja-Latn">`（解析侧同时兼容 `<iTunesMetadata>` Sidecar）。
- 元数据扩展：`<amll:meta key="translator" value="..." />`（译者静态署名，仅开启「译」时在歌词末尾展示）；可选 `charaColor:<id>` / `charaAvatar:<id>` / `themeColor` 单曲覆盖。

### 3.4 `localStorage` 键名
- `pjsk_song_<id>`：`index.html` 跳转 `player.html` 时的歌曲元数据缓存（含 `lyricUrl`、`unit`）。
- `pjsk_show_trans`：翻译开关偏好（默认 `true`）。
- `pjsk_show_roma`：罗马音开关偏好（默认 `false`）。

---

## 4. 常见修改快速路由

| 需求场景 | 直接修改的文件 |
| --- | --- |
| 修改角色代表色、别名、头像或团体主题色 | `characters.js`（若改团体色，同步检查 `index.html` 中的 `UNITS`） |
| 调整首页封面墙、徽章、筛选或排序 | `index.html` |
| 调整播放器布局、逐字扫光、间奏动画、字体/渐变样式 | `player.html`、`player.css` |
| 调整 TTML 解析、时间同步、滚行提前量、键盘快捷键 | `player.js` |
| 调整歌词格式解密、对齐算法、Sekaipedia 解析或导出格式 | `converter.js`、`converter.html` |
| 新增/修改歌曲条目 | `songs.json` + `lyrics/<id>.ttml`（及 `jacket/<id>.png`） |

---

## 5. 修改后基础校验

```bash
# JS 模块语法检查
node --check characters.js && node --check player.js && node --check converter.js

# songs.json 合法性检查
node -e 'JSON.parse(require("fs").readFileSync("songs.json","utf8")); console.log("OK")'
```
