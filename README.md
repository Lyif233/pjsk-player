# 🎵 PJSK Player

基于 Web 的《世界计划 多彩舞台！ feat. 初音未来》歌曲播放器，采用 AMLL TTML 逐字歌词格式，支持多角色分词着色、逐字卡拉 OK 扫光、翻译与罗马音切换以及角色头像展示。

## ✨ 主要功能

- 🎧 **歌曲库浏览** — 封面墙展示，按完整/基础歌词/不可用筛选与排序
- 🎤 **AMLL TTML 逐字分词着色** — 支持 26 名 PJSK 角色代表色、多人合唱多色垂直渐变与平滑逐字扫光
- 👤 **角色头像** — 演唱角色切换时自动显示对应头像（含初音未来多世界变体）
- 🈳 **翻译与罗马音** — 支持一键切换中文翻译（「译」）与罗马音（「音」），保留译者署名
- ⏸ **长间奏指示器** — 间奏空白 ≥ 5 秒时自动展示呼吸三圆点（•••）
- ⌨️ **键盘控制** — 空格播放/暂停，`←` `→` 快进快退，`Esc` 返回首页
- 📱 **响应式** — 适配桌面、平板、手机，竖屏自动切换纯歌词模式

## 截图演示

![Home Page](./screenshots/main.png)
*主页*

![悔やむと書いてミライ](./screenshots/player1.png)
*测试歌曲1*

![シャルル|糖画画糖都是神好吧](./screenshots/player2.png)
*测试歌曲2*

## 🚀 快速开始

1. 将项目放在任意静态服务器下（如 Nginx、Python `http.server` 等）
2. 打开 `index.html` 浏览歌曲库
3. 点击封面进入播放器

```bash
# 示例：Python 本地服务器
python -m http.server 8080
# 然后访问 http://localhost:8080/index.html
```

## 📁 项目结构

```text
PJSK Player/
├── index.html          # 歌曲库浏览页
├── player.html         # 播放器页面（Vue 3）
├── player.js           # 播放器逻辑（AMLL TTML 解析与逐字扫光）
├── player.css          # 播放器样式
├── characters.js       # 内置 PJSK 26 角色配色与头像库
├── converter.html      # 独立 TTML 可视化转换工具页
├── converter.js        # QRC/KRC/YRC/XLRC/Sekaipedia 对齐转换引擎
├── songs.json          # 歌曲元数据
├── jacket/             # 专辑封面
├── lyrics/             # AMLL TTML 歌词文件（.ttml）
├── chara_icons/        # 角色头像
└── .gitignore
```

> 📖 歌曲配置、TTML 角色歌词规范与转换工具指南详见 [自定义配置指南](./CUSTOM.md)

## 📄 许可

本项目仅供个人学习与娱乐，**不用于任何商业用途**。

歌曲、封面插图及角色素材的版权**均归原作者/版权方所有**。

本项目中的歌曲封面来源于 [sekai-viewer](https://github.com/Sekai-World/sekai-viewer)，歌词格式遵循 [AMLL TTML 规范](https://amll.dev/guides/lyric/ttml.html)，部分角色分配参考 [萌娘百科](https://zh.moegirl.org.cn) 与 [Sekaipedia](https://www.sekaipedia.org/)。特此感谢！
