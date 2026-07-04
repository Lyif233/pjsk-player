const { createApp, ref, nextTick, onMounted } = Vue;

createApp({
    setup() {
        const avatars = {
            "宵崎奏": "chara_icons/chr_ts_17.png",
            "朝比奈真冬": "chara_icons/chr_ts_18.png",
            "东云绘名": "chara_icons/chr_ts_19.png",
            "晓山瑞希": "chara_icons/chr_ts_20.png",
            "初音未来": "chara_icons/chr_ts_21_6.png",
            "镜音铃": "chara_icons/chr_ts_22.png",
            "镜音连": "chara_icons/chr_ts_23.png",
            "巡音流歌": "chara_icons/chr_ts_24.png",
            "MEIKO": "chara_icons/chr_ts_25.png",
            "KAITO": "chara_icons/chr_ts_26.png",
        };
        const themeColor = '#884499';
        
        // 响应式状态定义
        const launched = ref(true);
        const songTitle = ref('');
        const songArtist = ref('');
        const coverUrl = ref('');
        const audioSrc = ref('');
        const parsedLyrics = ref([]); // 解析后的歌词数组
        const currentIndex = ref(-1); // 当前高亮的歌词行索引
        const currentTime = ref(0);   // 当前播放时间
        const duration = ref(0);      // 音频总时长
        const progressPercent = ref(0); // 播放进度百分比
        const isPlaying = ref(false); // 播放状态
        const audioLoaded = ref(false); // 音频是否加载完成
        const audioError = ref('');   // 音频加载错误信息

        // DOM 引用
        const audioPlayer = ref(null);
        const lyricsBox = ref(null);

        const xlrcText = ref(''); // 原始歌词文本
        const trText = ref('');   // 翻译歌词文本
        const showTranslation = ref(localStorage.getItem('pjsk_show_translation') !== 'false'); // 默认开启翻译
        const dynamicConfig = ref(null); // 动态配置：{ colors: {}, charas: {}, charColors: {} } 覆盖
        const configReady = ref(false); // 配置是否准备就绪

        /**
         * 自动加载歌曲数据
         * 从 localStorage 或 lyrics/[id].xlrc 加载
         */
        (async function autoLoad() {
            const params = new URLSearchParams(window.location.search);
            const songId = params.get('id');
            if (!songId) return;

            // 1) 优先从 localStorage 读取（由 index.html 跳转触发）
            const raw = localStorage.getItem('pjsk_song_' + songId);
            let neteaseId = null;
            if (raw) {
                try {
                    const data = JSON.parse(raw);
                    songTitle.value = data.title || '';
                    songArtist.value = data.artist || '';
                    coverUrl.value = data.coverUrl || '';
                    audioSrc.value = data.audioUrl || '';
                    xlrcText.value = data.xlrcText || '';
                    neteaseId = data.neteaseId || null;
                } catch (e) {
                    console.warn('Parse localStorage failed:', e);
                }
            }

            // // 2) 如果有 neteaseId，从 Meting API 获取音频和歌手信息（暂注释）
            // if (neteaseId) {
            //     try {
            //         const resp = await fetch(`https://meting.mikus.ink/api?server=netease&type=song&id=${neteaseId}`);
            //         if (resp.ok) {
            //             const apiData = await resp.json();
            //             if (apiData && apiData.length > 0) {
            //                 const songInfo = apiData[0];
            //                 // 覆盖音频链接
            //                 audioSrc.value = songInfo.url;
            //                 
            //                 // 尝试从 title 中提取 (feat. xxx) 作为歌手名
            //                 const featMatch = songInfo.title.match(/\(feat\.\s*(.+?)\)/i);
            //                 if (featMatch && featMatch[1]) {
            //                     songArtist.value = featMatch[1].trim();
            //                 } else if (songInfo.author) {
            //                     // 如果 title 中没有 feat，则回退到处理 author 字段
            //                     const authors = songInfo.author.split('/').map(s => s.trim());
            //                     if (authors.length > 1) {
            //                         if (!authors[0].includes('25時')) {
            //                             authors.shift();
            //                         }
            //                         songArtist.value = authors.join(' / ');
            //                     } else {
            //                         songArtist.value = songInfo.author;
            //                     }
            //                 }
            //                 
            //                 // 如果本地没有封面，也可以用网易云的封面
            //                 if (!coverUrl.value) {
            //                     coverUrl.value = songInfo.pic;
            //                 }
            //             }
            //         }
            //     } catch (e) {
            //         console.warn('Fetch Meting API failed:', e);
            //     }
            // }

            // 3) 如果还没有歌词，尝试从 lyrics/[id].xlrc 加载
            if (!xlrcText.value) {
                try {
                    const resp = await fetch('lyrics/' + songId + '.xlrc');
                    if (resp.ok) {
                        xlrcText.value = await resp.text();
                    }
                } catch (e) {
                    // 文件不存在，忽略
                }
            }

            // 3.5) 加载翻译：优先本地 .tr.xlrc，否则从 Meting API 提取
            let trLoaded = false;
            try {
                const respTr = await fetch('lyrics/' + songId + '.tr.xlrc');
                if (respTr.ok) {
                    trText.value = await respTr.text();
                    trLoaded = true;
                }
            } catch (e) {
                // 本地翻译文件不存在，忽略
            }

            // 3.6) 如果本地没有翻译且有 neteaseId，从 Meting API 获取
            if (!trLoaded && neteaseId) {
                try {
                    const resp = await fetch(`https://meting.mikus.ink/api?server=netease&type=lrc&id=${encodeURIComponent(neteaseId)}`);
                    if (resp.ok) {
                        const apiLrc = await resp.text();
                        // 从 API 歌词中提取翻译，生成标准 LRC 格式
                        trText.value = extractTranslation(apiLrc);
                    }
                } catch (e) {
                    console.warn('Fetch translation from Meting API failed:', e);
                }
            }

            // 4) 尝试从歌词头部解析角色映射
            const headersOk = tryParseHeaders(xlrcText.value || '');
            if (headersOk) {
                configReady.value = true;
            }

            // 5) 解析歌词（仅在有歌词时）
            if (audioSrc.value && xlrcText.value && configReady.value) {
                parsexlrc();
                // 默认滚动到第一句实词
                nextTick(() => {
                    const lyrics = parsedLyrics.value;
                    let first = 0;
                    while (first < lyrics.length && lyrics[first].isGap) first++;
                    if (first < lyrics.length) scrollToIndex(first);
                });
            }

            // 6) 准备音频（不再自动播放）
            if (audioSrc.value) {
                audioLoaded.value = true;
            }
        })();

        /**
         * 从 Meting API 返回的混合歌词中提取翻译，生成标准 LRC 格式文本
         * API 返回格式：翻译可能在同一行末尾 (翻译) 或下一行 (翻译)
         * @param {string} rawLrc API 返回的原始歌词文本
         * @returns {string} 标准 LRC 格式的翻译文本
         */
        function extractTranslation(rawLrc) {
            const lines = rawLrc.split('\n');
            const result = [];
            const timeRegex = /^\[(\d{2}:\d{2}(?:\.\d{1,3})?)\]/;

            for (let i = 0; i < lines.length; i++) {
                const line = lines[i].trim();
                const timeMatch = line.match(timeRegex);
                if (!timeMatch) {
                    // 无时间戳的行：检查是否是 (翻译) 格式
                    const pureTranslation = line.match(/^\((.+)\)$/);
                    if (pureTranslation && result.length > 0) {
                        const last = result[result.length - 1];
                        if (last.text) {
                            last.text += ' ' + pureTranslation[1];
                        } else {
                            last.text = pureTranslation[1];
                        }
                    }
                    continue;
                }

                const timestamp = timeMatch[1];
                const content = line.substring(timeMatch[0].length).trim();
                if (!content) continue;

                // 检查行内是否有 (翻译) 在末尾
                const inlineMatch = content.match(/^(.+?)\s*\((.+)\)$/);
                if (inlineMatch) {
                    result.push({ timestamp, text: inlineMatch[2] });
                } else {
                    // 没有行内翻译，先占位，等下一行可能是 (翻译)
                    result.push({ timestamp, text: '' });
                }
            }

            return result
                .filter(r => r.text)
                .map(r => `[${r.timestamp}]${r.text}`)
                .join('\n');
        }

        /**
         * 将翻译碎片合并为指定数量的段落
         * 尽量按标点分割点均匀分配
         * @param {string[]} parts 分割后的翻译碎片
         * @param {number} count 目标段落数
         * @returns {string[]} 合并后的段落数组
         */
        function mergeTranslationParts(parts, count) {
            if (parts.length <= count) {
                // 碎片数 <= 目标数，直接返回（不足的部分为空）
                return parts;
            }
            // 将碎片均匀分配到 count 个桶中
            const result = [];
            const perBucket = parts.length / count;
            for (let i = 0; i < count; i++) {
                const start = Math.round(i * perBucket);
                const end = Math.round((i + 1) * perBucket);
                result.push(parts.slice(start, end).join(''));
            }
            return result;
        }

        /**
         * 解析 xlrc 歌词文本
         * 将原始文本解析为包含时间、文本、角色、颜色等信息的对象数组
         */
        function parsexlrc() {
            const lineRegex = /\[(\d{2}):(\d{2}(?:\.\d{1,3})?)\](.*)/;
            const idRegex = /@(\d+)/g;
            const lines = xlrcText.value.trim().split('\n');
            let lastIdSet = new Set();
            const result = [];

            // 解析翻译文本
            const trLines = [];
            if (trText.value) {
                const trRawLines = trText.value.trim().split('\n');
                trRawLines.forEach(line => {
                    const m = line.match(lineRegex);
                    if (m) {
                        const time = parseInt(m[1], 10) * 60 + parseFloat(m[2]);
                        const text = m[3].trim();
                        if (text) trLines.push({ time, text });
                    }
                });
            }

            /**
             * 合并多个 ID 的所有角色名（去重）
             * 合唱 ID 自动包含前面所有角色
             * @param {Array} ids 角色 ID 数组
             * @param {Object} dc 动态配置对象
             * @returns {Object} 包含角色名数组和对应颜色数组的对象
             */
            function mergeCharas(ids, dc) {
                const nameMap = new Map(); // name -> color
                const chorusId = dc._chorusId;
                ids.forEach(id => {
                    const charasList = id === chorusId
                        ? Object.keys(dc.charas || {}).reduce((acc, k) => {
                            if (parseInt(k) < parseInt(chorusId)) {
                                acc.push(...(dc.charas?.[k] || []));
                            }
                            return acc;
                        }, [])
                        : (dc.charas?.[id] || []);
                    const colorList = id === chorusId
                        ? Object.keys(dc.charas || {}).reduce((acc, k) => {
                            if (parseInt(k) < parseInt(chorusId)) {
                                acc.push(...(dc.charColors?.[k] || []));
                            }
                            return acc;
                        }, [])
                        : (dc.charColors?.[id] || []);
                    charasList.forEach((n, i) => {
                        const name = n.replace(/\(.*?\)\s*$/, '');
                        if (!nameMap.has(name)) {
                            nameMap.set(name, colorList[i] || '');
                        }
                    });
                });
                const chars = [...nameMap.keys()];
                const charColors = chars.map(name => nameMap.get(name));
                return { chars, charColors };
            }

            lines.forEach(line => {
                const m = line.match(lineRegex);
                if (!m) return;

                const time = parseInt(m[1], 10) * 60 + parseFloat(m[2]) - 0.4; // 提前 400ms
                const rest = m[3].trim();
                if (!rest) { result.push({ time, text: '', isGap: true }); lastIdSet = new Set(); return; }

                const dc = dynamicConfig.value || {};
                const segMatch = [...rest.matchAll(idRegex)];
                let effectiveIds;

                if (segMatch.length === 0) {
                    effectiveIds = [dc._chorusId || "6"];
                } else {
                    effectiveIds = [...new Set(segMatch.map(s => s[1]))];
                }

                const sortedIds = [...effectiveIds].sort();
                const idSetKey = sortedIds.join(',');
                const showAvatar = idSetKey !== [...lastIdSet].sort().join(',');
                lastIdSet = new Set(effectiveIds);

                if (segMatch.length <= 1) {
                    const effectiveId = effectiveIds[0];
                    const text = segMatch.length === 1 ? rest.replace(/@\d+/g, '').trim() : rest;
                    const colorValue = dc.colors ? (dc.colors[effectiveId] || themeColor) : themeColor;
                    const merged = mergeCharas(effectiveIds, dc);
                    result.push({
                        time, text, id: effectiveId,
                        showAvatar, color: colorValue,
                        isGradient: typeof colorValue === 'string' && colorValue.startsWith('linear-gradient'),
                        chars: merged.chars, charColors: merged.charColors,
                    });
                } else {
                    const segments = [];
                    for (let i = 0; i < segMatch.length; i++) {
                        const segId = segMatch[i][1];
                        const endIdx = i + 1 < segMatch.length ? segMatch[i + 1].index : rest.length;
                        const segText = rest.substring(segMatch[i].index + segMatch[i][0].length, endIdx).trim();
                        if (!segText) continue;
                        const cv = dc.colors ? (dc.colors[segId] || themeColor) : themeColor;
                        segments.push({ text: segText, id: segId, color: cv, isGradient: typeof cv === 'string' && cv.startsWith('linear-gradient') });
                    }
                    const merged = mergeCharas(effectiveIds, dc);
                    const fullText = rest.replace(/@\d+/g, '').trim();
                    const firstColor = segments[0]?.color || themeColor;
                    result.push({
                        time, text: fullText, segments,
                        id: effectiveIds[0], showAvatar,
                        color: firstColor,
                        isGradient: typeof firstColor === 'string' && firstColor.startsWith('linear-gradient'),
                        chars: merged.chars, charColors: merged.charColors,
                    });
                }
            });

            // 匹配翻译
            if (trLines.length > 0) {
                // 策略：按时间顺序，为每条翻译行确定它覆盖的原词范围
                // 翻译行 i 覆盖的时间范围：[trLines[i].time, trLines[i+1].time)
                const nonGapIndices = [];
                for (let i = 0; i < result.length; i++) {
                    if (!result[i].isGap) nonGapIndices.push(i);
                }

                let origPtr = 0; // 指向 nonGapIndices 的指针

                for (let ti = 0; ti < trLines.length; ti++) {
                    const tr = trLines[ti];
                    const trTime = tr.time;
                    // 下一条翻译的时间作为当前翻译的结束边界
                    const nextTrTime = ti + 1 < trLines.length ? trLines[ti + 1].time : Infinity;

                    // 收集属于这条翻译时间范围内的原词行
                    const covered = [];
                    while (origPtr < nonGapIndices.length) {
                        const idx = nonGapIndices[origPtr];
                        const origTime = result[idx].time + 0.3; // 加回提前的 0.3s
                        if (origTime < trTime - 1.5) {
                            // 原词时间远早于翻译，跳过
                            origPtr++;
                            continue;
                        }
                        if (origTime >= nextTrTime - 0.5) {
                            // 原词时间已经属于下一条翻译了，停止
                            break;
                        }
                        covered.push(idx);
                        origPtr++;
                    }

                    if (covered.length === 0) continue;

                    if (covered.length === 1) {
                        result[covered[0]].translation = tr.text;
                    } else {
                        // 多条原词对应一条翻译，尝试分句
                        const parts = tr.text
                            .split(/\s+|(?<=[，。！？、；：])/g)
                            .map(s => s.trim())
                            .filter(Boolean);

                        const merged = mergeTranslationParts(parts, covered.length);

                        if (merged.length === covered.length) {
                            covered.forEach((idx, i) => {
                                result[idx].translation = merged[i];
                            });
                        } else {
                            // 分句失败，所有原词共享
                            covered.forEach(idx => {
                                result[idx].translation = tr.text;
                            });
                        }
                    }
                }
            }

            parsedLyrics.value = result;
        }

        /**
         * 尝试解析歌词头部的配置信息（|colors= 和 |charas=）
         * @param {string} text 原始歌词文本
         * @returns {boolean} 是否成功解析
         */
        function tryParseHeaders(text) {
            const colorsMatch = text.match(/^\|colors=\s*(.+)$/m);
            const charasMatch = text.match(/^\|charas=\s*(.+)$/m);
            if (!colorsMatch || !charasMatch) { dynamicConfig.value = null; return false; }

            const colorsRaw = colorsMatch[1].split(/;\s*/).map(s => s.trim()).filter(Boolean);
            const charasRaw = charasMatch[1].split(/[；;]\s*/).map(s => s.trim()).filter(Boolean);

            const result = { colors: {}, charas: {}, charColors: {}, _chorusId: null };
            colorsRaw.forEach((c, i) => {
                const id = String(i + 1);
                const color = c.replace(/^lg\(/, 'linear-gradient(180deg,').replace(/\)$/, ')');
                result.colors[id] = color || '#999999';

                const chStr = charasRaw[i] || '';
                if (chStr.includes('@nolink') || chStr === '') {
                    result.charas[id] = [];
                    result.charColors[id] = [];
                    if (!result._chorusId) result._chorusId = id;
                } else {
                    const names = chStr.split(/[、,，]\s*/).map(s => s.trim().replace(/\(.*?\)\s*$/, '')).filter(Boolean);
                    result.charas[id] = names;
                    if (names.length === 1) {
                        result.charColors[id] = [color];
                    } else if (c.startsWith('lg(')) {
                        // 从 lg(#c1, #c2, ...) 中提取各角色对应的颜色
                        const inner = c.replace(/^lg\(/, '').replace(/\)$/, '');
                        const lgColors = inner.split(',').map(s => s.trim());
                        result.charColors[id] = names.map((_, i) => lgColors[i] || '');
                    } else {
                        result.charColors[id] = names.map(() => color);
                    }
                }
            });

            dynamicConfig.value = result;
            configReady.value = true;
            return true;
        }

        // 工具函数
        
        /**
         * 格式化时间（秒 -> mm:ss）
         * @param {number} s 秒数
         * @returns {string} 格式化后的时间字符串
         */
        function formatTime(s) {
            if (!s || !isFinite(s)) return '0:00';
            const m = Math.floor(s / 60);
            const sec = Math.floor(s % 60).toString().padStart(2, '0');
            return m + ':' + sec;
        }

        /**
         * 切换播放/暂停状态
         */
        function togglePlay() {
            const audio = audioPlayer.value;
            if (!audio) return;
            if (audio.paused) {
                audio.play().then(() => isPlaying.value = true).catch(() => { });
            } else {
                audio.pause();
                isPlaying.value = false;
            }
        }
        
        /**
         * 音频加载错误回调
         */
        function onAudioError() {
            audioError.value = '音频加载失败，请手动选择本地文件';
            audioLoaded.value = false;
        }
        
        /**
         * 音频元数据加载完成回调
         */
        function onLoadedMeta() {
            const audio = audioPlayer.value;
            if (audio) { duration.value = audio.duration; audioLoaded.value = true; audioError.value = ''; }
        }

        /**
         * 音频播放时间更新回调
         * 更新进度条和当前高亮的歌词行
         */
        function onTimeUpdate() {
            const audio = audioPlayer.value;
            if (!audio) return;
            const t = audio.currentTime;
            currentTime.value = t;
            if (duration.value > 0) {
                progressPercent.value = (t / duration.value) * 100;
            }

            const lyrics = parsedLyrics.value;
            let idx = lyrics.findIndex(l => l.time > t) - 1;
            if (idx === -2) idx = lyrics.length - 1;
            if (idx < 0) idx = -1;

            if (idx < 0) return;
            const line = lyrics[idx];

            if (line.isGap) {
                // 间奏：焦点停留在空行上
                if (currentIndex.value !== idx) {
                    currentIndex.value = idx;
                    scrollToCurrent();
                }
            } else {
                // 实词：正常高亮 + 滚动
                if (idx !== currentIndex.value) {
                    currentIndex.value = idx;
                    scrollToCurrent();
                }
            }
        }

        /**
         * 音频播放结束回调
         */
        function onEnded() {
            progressPercent.value = 100;
        }

        /**
         * 滚动到当前高亮的歌词行
         */
        function scrollToCurrent() {
            nextTick(() => {
                const el = getLineEl(currentIndex.value);
                if (!el) return;
                centerLine(el);
            });
        }
        
        /**
         * 滚动到指定索引的歌词行
         * @param {number} n 歌词行索引
         */
        function scrollToIndex(n) {
            nextTick(() => {
                const el = getLineEl(n);
                if (!el) return;
                centerLine(el);
            });
        }
        
        /**
         * 获取指定索引的歌词行 DOM 元素
         * @param {number} idx 歌词行索引
         * @returns {HTMLElement|null} 歌词行 DOM 元素
         */
        function getLineEl(idx) {
            const box = lyricsBox.value;
            if (!box || idx < 0) return null;
            return box.querySelectorAll('.lyric-line')[idx];
        }
        
        /**
         * 将指定的歌词行 DOM 元素居中显示
         * @param {HTMLElement} el 歌词行 DOM 元素
         */
        function centerLine(el) {
            const box = lyricsBox.value;
            if (!box) return;
            const LINE_H = 64;
            const textEl = el.querySelector('.lyric-text');
            const targetTop = (textEl ? textEl.offsetTop : el.offsetTop + 10) - LINE_H * 2;
            smoothScrollTo(box, targetTop, 500);
        }

        /**
         * 自定义缓动滚动
         * @param {HTMLElement} el 滚动容器
         * @param {number} to 目标 scrollTop
         * @param {number} duration 动画时长（ms）
         */
        function smoothScrollTo(el, to, duration) {
            const start = el.scrollTop;
            const diff = to - start;
            if (Math.abs(diff) < 1) return;
            const startTime = performance.now();

            function step(now) {
                const elapsed = now - startTime;
                const t = Math.min(elapsed / duration, 1);
                // ease-out cubic
                const ease = 1 - Math.pow(1 - t, 3);
                el.scrollTop = start + diff * ease;
                if (t < 1) requestAnimationFrame(step);
            }
            requestAnimationFrame(step);
        }

        /**
         * 点击进度条跳转播放进度
         * @param {MouseEvent} e 鼠标点击事件
         */
        function seekAudio(e) {
            const bar = e.currentTarget;
            const rect = bar.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            const audio = audioPlayer.value;
            if (audio && duration.value > 0) {
                audio.currentTime = ratio * duration.value;
            }
        }

        /**
         * 跳转到指定时间
         * @param {number} t 目标时间（秒）
         */
        function seekTo(t) {
            const audio = audioPlayer.value;
            if (audio && t != null) audio.currentTime = t;
        }

        /**
         * 从指定时间开始播放
         * @param {number} t 目标时间（秒）
         */
        function playFrom(t) {
            const audio = audioPlayer.value;
            if (!audio || t == null) return;
            audio.currentTime = t;
            audio.play().catch(() => { });
        }

        // 键盘控制
        onMounted(() => {
            document.addEventListener('keydown', (e) => {
                const tag = e.target.tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
                const audio = audioPlayer.value;
                if (!audio) return;

                if (e.code === 'Space' || (e.shiftKey && e.code === 'KeyP')) {
                    e.preventDefault();
                    e.stopPropagation();
                    togglePlay();
                } else if (e.code === 'Escape') {
                    e.preventDefault();
                    window.location.href = 'index.html';
                } else if (e.code === 'ArrowLeft') {
                    e.preventDefault();
                    audio.currentTime = Math.max(0, audio.currentTime - 5);
                } else if (e.code === 'ArrowRight') {
                    e.preventDefault();
                    audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
                }
            });
        });

        function toggleTranslation() {
            showTranslation.value = !showTranslation.value;
            localStorage.setItem('pjsk_show_translation', showTranslation.value);
            // 切换翻译显示后，歌词高度会变化，需要重新计算滚动位置
            scrollToCurrent();
        }

        return {
            avatars,
            launched,
            songTitle, songArtist,
            parsedLyrics,
            currentIndex,
            currentTime, duration, progressPercent,
            coverUrl, audioSrc,
            isPlaying, audioLoaded, audioError,
            audioPlayer, lyricsBox,
            xlrcText, configReady,
            showTranslation,
            formatTime,
            togglePlay,
            toggleTranslation,
            onAudioError,
            onLoadedMeta,
            onTimeUpdate, onEnded,
            seekAudio, seekTo, playFrom,
        };
    }
}).mount('#app');