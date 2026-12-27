# 🛠 自定义配置指南

## 🎵 歌曲配置

在 `songs.json` 中添加歌曲：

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

| 字段 | 说明 |
| ------ | ------ |
| `id` | 歌曲唯一 ID |
| `title` | 歌曲标题 |
| `artist` | 歌手/作者 |
| `cover` | 封面图片路径 |
| `lyric` | TTML 歌词文件路径（无歌词时留空 `""`） |
| `lyricType` | 歌词状态：`chara`（完整角色分色）、`basic`（基础逐字歌词）、`none`（无歌词） |
| `unit` | 所属团体简称：`vs` (`#33ccbb`)、`ln` (`#4455dd`)、`mmj` (`#88dd44`)、`vbs` (`#ee1166`)、`ws` (`#ff9900`)、`25` (`#884499`)；播放界面自动应用对应团体色 |
| `neteaseId` | 网易云歌曲 ID（与 `audio` 二选一） |
| `audio` | 自定义音频 URL 或本地路径（可选，优先于 `neteaseId`） |

> 封面与歌曲基础信息可于 [sekai-viewer](https://github.com/Sekai-World/sekai-viewer) 获取。

---

## 📝 歌词格式（AMLL TTML）

本项目采用符合 [AMLL TTML 规范](https://amll.dev/guides/lyric/ttml.html) 的 `.ttml` 格式，兼容逐字（`Word`）与逐行（`Line`）模式，并基于标准 `<ttm:agent>` 扩展了 PJSK 多角色分词着色与头像展示。

### 基本结构

```xml
<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml"
    xmlns:ttm="http://www.w3.org/ns/ttml#metadata"
    xmlns:itunes="http://music.apple.com/lyric-ttml-internal"
    xmlns:amll="http://www.example.com/ns/amll"
    xml:lang="ja" itunes:timing="Word">
  <head>
    <metadata>
      <ttm:agent type="person" xml:id="v1"><ttm:name type="full">东云绘名</ttm:name></ttm:agent>
      <ttm:agent type="person" xml:id="v2"><ttm:name type="full">晓山瑞希</ttm:name></ttm:agent>
      <amll:meta key="musicName" value="シャルル" />
      <amll:meta key="artists" value="東雲絵名&amp;暁山瑞希" />
      <amll:meta key="ncmMusicId" value="1935705479" />
      <amll:meta key="translator" value="译者昵称" />
    </metadata>
  </head>
  <body>
    <div>
      <p begin="00:23.000" end="00:26.500" itunes:key="L1" ttm:agent="v1">
        <span begin="00:23.000" end="00:24.200">さよならは</span><span begin="00:24.200" end="00:25.100" ttm:agent="v1 v2">あなたから</span><span begin="00:25.100" end="00:26.500" ttm:agent="v2">言った</span><span ttm:role="x-translation" xml:lang="zh-Hans">再见是你先说出口的</span><span ttm:role="x-roman" xml:lang="ja-Latn">sayonara wa anata kara itta</span>
      </p>
    </div>
  </body>
</tt>
```

> **注意**：TTML 对行内空白敏感，逐字 `<span>` 之间请勿随意插入换行或缩进空格。

### PJSK 角色与合唱约定

- **单人演唱**：`<p ttm:agent="v1">`
- **多人同唱 / 全员合唱**：用空格列出所有参与角色的 ID，如 `ttm:agent="v1 v2"` 或 `ttm:agent="v1 v2 v3 v4 v5"`。播放器会自动按顺序生成多色垂直渐变并展示全部对应角色头像。
- **行内切换演唱角色**：采用扁平结构，在需要切换角色的逐字 `<span>` 上直接附加 `ttm:agent="v2"` 覆盖行级默认角色。
- **无角色基础歌词**：省略 `<ttm:agent>` 与 `ttm:agent` 属性即可，播放器将自动隐藏头像并以纯白逐字扫光渲染。
- **译者署名**：通过 `<amll:meta key="translator" value="译者名" />` 保存，开启播放器「译」开关时会在歌词末尾静态显示。
- **单曲配色 / 头像覆盖**：可通过 `<amll:meta key="charaColor:v1" value="#rrggbb" />` 与 `<amll:meta key="charaAvatar:v1" value="路径" />` 覆盖内置角色配置。

### 内置 26 角色表（[characters.js](./characters.js)）

播放器内置全部 26 名 PJSK 角色的代表色与头像（支持简中、日文与英文名自动识别）：

| 团体 | 角色（默认代表色） |
| ------ | ------ |
| **Leo/need** | 星乃一歌 `#33aaee` · 天马咲希 `#ffdd44` · 望月穗波 `#ee6666` · 日野森志步 `#bbdd22` |
| **MORE MORE JUMP!** | 花里实乃理 `#ffccaa` · 桐谷遥 `#99ccff` · 桃井爱莉 `#ffaacc` · 日野森雫 `#99eedd` |
| **Vivid BAD SQUAD** | 小豆泽心羽 `#ff6699` · 白石杏 `#00bbdd` · 东云彰人 `#ff7722` · 青柳冬弥 `#0077dd` |
| **Wonderlands×Showtime** | 天马司 `#ffbb00` · 凤笑梦 `#ff66bb` · 草薙宁宁 `#33dd99` · 神代类 `#bb88ee` |
| **25時、ナイトコードで。** | 宵崎奏 `#bb6688` · 朝比奈真冬 `#8888cc` · 东云绘名 `#ccaa88` · 晓山瑞希 `#ddaacc` |
| **VIRTUAL SINGER** | 初音未来 `#33ccbb` · 镜音铃 `#ffcc11` · 镜音连 `#ffee11` · 巡音流歌 `#ffbbcc` · MEIKO `#dd4444` · KAITO `#3366cc` |

- **初音未来多世界头像**：`初音未来` / `初音未来(vs)` 默认使用原版头像（`chr_ts_21.png`）；可通过团体简称后缀指定世界形态：`初音未来(ln)`、`初音未来(mmj)`、`初音未来(vbs)`、`初音未来(ws)`、`初音未来(25)`。

---

## 🔄 TTML 歌词制作与转换工具（`converter.html`）

项目根目录内置纯前端独立转换页 `converter.html`（直接访问 `http://localhost:8080/converter.html` 打开）：

1. **角色分配源（可选）**：
   - 支持粘贴旧 `.xlrc` 文本；
   - 或直接从 [Sekaipedia](https://www.sekaipedia.org/) 歌曲歌词页复制带角色颜色的歌词表格粘贴（自动捕获颜色并映射为角色 ID），也支持粘贴 Sekaipedia Wikitext。
2. **逐字时间轴源**：
   - 支持直接导入 **AMLL 歌词编辑器打轴导出的 `.ttml`**（自动保留逐字轴、翻译、罗马音与元数据，方便「AMLL 编辑器打轴 → 回填 PJSK 角色分色」往返工作流）；
   - 也支持腾讯系 **QQ 音乐 QRC**（明文/XML/加密 Hex）、**酷狗 KRC**（二进制 `.krc`/Base64/明文，自动提取内嵌罗马音）、**网易云 YRC / 歌词接口 JSON** 与标准 **LRC / SPL**。
3. **翻译与译者源**：
   - 粘贴网易云 `tlyric` 或完整歌词接口 JSON，自动对齐中文翻译并提取 `transUser.nickname` 译者署名。
4. 点击 **解析并对齐生成 TTML**，在预览表中微调异常行后即可一键复制或下载 `.ttml`。

---

## ⌨️ 键盘快捷键

| 按键 | 功能 |
| ------ | ------ |
| `Space` / `Shift + P` | 播放 / 暂停 |
| `←` / `→` | 后退 / 前进 5 秒 |
| `Esc` | 返回歌曲库首页 |

## 🧪 Demo 调试模式

在播放器 URL 后添加 `?demo` 即可开启调试可视化：

```text
player.html?id=19&demo
```
