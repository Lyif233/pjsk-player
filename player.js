import { TTMLParser } from 'https://esm.sh/@applemusic-like-lyrics/ttml@1.0.1';
import {
    DEFAULT_THEME_COLOR,
    resolveCharacter,
    resolveUnitTheme,
    buildVocalColor,
} from './characters.js';

const { createApp, ref, computed, nextTick, onMounted, onBeforeUnmount } = Vue;

const INTERLUDE_GAP_SEC = 5.0;
const SYNC_OFFSET_SEC = 0.25;   // 补偿音频输出缓冲与 KRC 相对网易云音频的轻微延迟
const SCROLL_LEAD_SEC = 0.35;   // 滚动提前量（相对视觉同步时间）
const LS_SHOW_TRANS = 'pjsk_show_trans';
const LS_SHOW_ROMA = 'pjsk_show_roma';
const TTM_NS = 'http://www.w3.org/ns/ttml#metadata';

function readBoolPref(key, defaultVal) {
    try {
        const v = localStorage.getItem(key);
        if (v === null) return defaultVal;
        return v === '1' || v === 'true';
    } catch {
        return defaultVal;
    }
}

function writeBoolPref(key, val) {
    try {
        localStorage.setItem(key, val ? '1' : '0');
    } catch {}
}

/**
 * 从原始 TTML XML 提取每行 <p> 内每个词 <span> 的 ttm:agent 属性
 * 弥补 @applemusic-like-lyrics/ttml 标准解析结果未暴露词级 agent 的缺口
 */
function extractSpanAgents(ttmlXml) {
    const doc = new DOMParser().parseFromString(ttmlXml, 'application/xml');
    const pEls = Array.from(doc.getElementsByTagName('p'));
    return pEls.map((pEl) => {
        const lineAgent =
            pEl.getAttributeNS(TTM_NS, 'agent') ||
            pEl.getAttribute('ttm:agent') ||
            '';
        const wordAgents = [];
        for (const child of Array.from(pEl.childNodes)) {
            if (child.nodeType !== 1) continue;
            const local = child.localName || child.tagName;
            if (local !== 'span') continue;
            const role =
                child.getAttributeNS(TTM_NS, 'role') ||
                child.getAttribute('ttm:role') ||
                '';
            if (role === 'x-translation' || role === 'x-roman' || role === 'x-bg') {
                continue;
            }
            const spanAgent =
                child.getAttributeNS(TTM_NS, 'agent') ||
                child.getAttribute('ttm:agent') ||
                lineAgent;
            wordAgents.push(spanAgent);
        }
        return { lineAgent, wordAgents };
    });
}

/**
 * 解析 AMLL TTML 并叠加 PJSK 角色配置（颜色、渐变、头像、译者）
 */
function parsePjskTTML(ttmlText) {
    const parser = new TTMLParser();
    const ttmlResult = parser.parse(ttmlText);
    const spanAgentMap = extractSpanAgents(ttmlText);

    const meta = ttmlResult.metadata || {};
    const rawProps = meta.rawProperties || {};

    const getRawMeta = (key) => {
        const arr = rawProps[key];
        return Array.isArray(arr) && arr.length > 0 ? arr[0] : '';
    };

    const themeColor = getRawMeta('themeColor') || DEFAULT_THEME_COLOR;
    const translator = getRawMeta('translator') || '';
    const timingMode = meta.timingMode === 'Line' ? 'Line' : 'Word';

    // 构建 agentId -> { id, name, color, avatar } 映射表
    const agentRegistry = new Map();
    const agentsObj = meta.agents || {};
    for (const [aid, info] of Object.entries(agentsObj)) {
        const displayName = (info?.name || aid).trim();
        const builtin = resolveCharacter(displayName);
        const overrideColor = getRawMeta(`charaColor:${aid}`);
        const overrideAvatar = getRawMeta(`charaAvatar:${aid}`);
        agentRegistry.set(aid, {
            id: aid,
            name: builtin ? builtin.canonical : displayName,
            color: overrideColor || (builtin ? builtin.color : themeColor),
            avatar: overrideAvatar || (builtin ? builtin.avatar : ''),
        });
    }

    function resolveAgentIds(agentStr) {
        if (!agentStr) return [];
        const ids = agentStr
            .trim()
            .split(/\s+/)
            .filter(Boolean);
        const resolved = [];
        const seen = new Set();
        for (const id of ids) {
            if (seen.has(id)) continue;
            seen.add(id);
            if (agentRegistry.has(id)) {
                resolved.push(agentRegistry.get(id));
            } else {
                const builtin = resolveCharacter(id);
                if (builtin) {
                    resolved.push({
                        id,
                        name: builtin.canonical,
                        color: builtin.color,
                        avatar: builtin.avatar,
                    });
                }
            }
        }
        return resolved;
    }

    let lastCharSetKey = '';
    const lines = [];
    const srcLines = ttmlResult.lines || [];

    srcLines.forEach((srcLine, idx) => {
        const domInfo = spanAgentMap[idx] || { lineAgent: '', wordAgents: [] };
        const lineAgentStr = srcLine.agentId || domInfo.lineAgent || '';
        const lineStartSec = (srcLine.startTime || 0) / 1000;
        const lineEndSec = (srcLine.endTime || 0) / 1000;

        // 提取翻译（优先 zh）与罗马音
        const translations = srcLine.translations || [];
        const zhTrans =
            translations.find((t) => /^zh/i.test(t.language || '')) ||
            translations[0];
        const translation = (zhTrans?.text || '').trim();

        const romanizations = srcLine.romanizations || [];
        const roma = (romanizations[0]?.text || '').trim();

        // 收集该行所有参与角色（含行内切人）用于头像展示
        const lineCharsMap = new Map();
        const addCharsFromAgentStr = (aStr) => {
            for (const ch of resolveAgentIds(aStr)) {
                if (!lineCharsMap.has(ch.name)) {
                    lineCharsMap.set(ch.name, ch);
                }
            }
        };

        const rawWords = srcLine.words || [];
        const words = rawWords.map((w, wi) => {
            const wAgentStr = domInfo.wordAgents[wi] || lineAgentStr;
            const wChars = resolveAgentIds(wAgentStr);
            wChars.forEach((ch) => {
                if (!lineCharsMap.has(ch.name)) lineCharsMap.set(ch.name, ch);
            });
            const hasChara = wChars.length > 0;
            const vc = hasChara
                ? buildVocalColor(wChars.map((c) => c.color), themeColor)
                : { color: '#ffffff', isGradient: false };
            const wordText = w.endsWithSpace ? `${w.text} ` : w.text;
            return {
                text: wordText,
                startTime: (w.startTime || 0) / 1000,
                endTime: (w.endTime || 0) / 1000,
                color: vc.color,
                isGradient: vc.isGradient,
            };
        });

        if (words.length === 0) {
            addCharsFromAgentStr(lineAgentStr);
        }

        const lineChars = [...lineCharsMap.values()];
        const charSetKey = lineChars
            .map((c) => c.name)
            .sort()
            .join(',');
        const showAvatar = lineChars.length > 0 && charSetKey !== lastCharSetKey;
        lastCharSetKey = charSetKey;

        const lineBaseChars = resolveAgentIds(lineAgentStr);
        const lineVocalColor =
            lineBaseChars.length > 0
                ? buildVocalColor(lineBaseChars.map((c) => c.color), themeColor)
                : { color: '#ffffff', isGradient: false };

        lines.push({
            key: srcLine.id || `L${idx + 1}`,
            startTime: lineStartSec,
            endTime: Math.max(lineStartSec, lineEndSec),
            text: srcLine.text || words.map((w) => w.text).join(''),
            words,
            translation,
            roma,
            chars: lineChars,
            showAvatar,
            color: lineVocalColor.color,
            isGradient: lineVocalColor.isGradient,
            hasGapAfter: false,
        });
    });

    // 标记句间长间奏（>= 5 秒）
    for (let i = 0; i < lines.length - 1; i++) {
        if (lines[i + 1].startTime - lines[i].endTime >= INTERLUDE_GAP_SEC) {
            lines[i].hasGapAfter = true;
        }
    }

    return {
        timingMode,
        translator,
        lines,
        title: meta.title?.[0] || '',
        artist: meta.artist?.[0] || '',
    };
}

createApp({
    setup() {
        // 响应式状态定义
        const launched = ref(true);
        const songTitle = ref('');
        const songArtist = ref('');
        const coverUrl = ref('');
        const audioSrc = ref('');
        const parsedLyrics = ref([]);
        const timingMode = ref('Word');
        const translator = ref('');

        const currentIndex = ref(-1);
        const activeInterludeIndex = ref(null); // -1 表示前奏间奏，i 表示第 i 行后的句间间奏，null 表示无间奏
        const currentTime = ref(0);
        const duration = ref(0);
        const progressPercent = ref(0);
        const isPlaying = ref(false);
        const audioLoaded = ref(false);
        const audioError = ref('');

        // 翻译 / 罗马音显示开关（默认开译、关音，持久化到 localStorage）
        const showTranslation = ref(readBoolPref(LS_SHOW_TRANS, true));
        const showRomaji = ref(readBoolPref(LS_SHOW_ROMA, false));

        const hasTranslation = computed(() =>
            parsedLyrics.value.some((l) => Boolean(l.translation))
        );
        const hasRomaji = computed(() =>
            parsedLyrics.value.some((l) => Boolean(l.roma))
        );

        // DOM 引用
        const audioPlayer = ref(null);
        const lyricsBox = ref(null);

        let rafId = null;
        let lastScrolledTarget = null; // 'line:N' | 'interlude:N'
        let prevActiveWordLineIdx = -1;

        // 高精度平滑时钟锚点：避免浏览器 audio.currentTime 阶梯跳变导致逐字扫光速度不均
        let clockAnchorAudio = 0;
        let clockAnchorPerf = 0;
        let lastRawAudioTime = -1;

        function resetSmoothClock(t = 0) {
            clockAnchorAudio = t;
            clockAnchorPerf = performance.now();
            lastRawAudioTime = t;
        }

        function getSmoothAudioTime(audio) {
            const raw = audio.currentTime;
            const now = performance.now();
            if (audio.paused || !isPlaying.value) {
                resetSmoothClock(raw);
                return raw;
            }
            const rate = audio.playbackRate || 1;
            // 当浏览器推送了新的 audio.currentTime 采样时，重新校准锚点
            if (raw !== lastRawAudioTime) {
                lastRawAudioTime = raw;
                const predicted = clockAnchorAudio + ((now - clockAnchorPerf) / 1000) * rate;
                // 若跳变过大（如 seek 或缓冲卡顿 > 120ms），直接硬切；否则平滑收敛到真实采样
                if (Math.abs(raw - predicted) > 0.12) {
                    clockAnchorAudio = raw;
                    clockAnchorPerf = now;
                } else {
                    clockAnchorAudio = predicted + (raw - predicted) * 0.35;
                    clockAnchorPerf = now;
                }
            }
            const interpolated = clockAnchorAudio + ((now - clockAnchorPerf) / 1000) * rate;
            return Math.min(audio.duration || interpolated, Math.max(0, interpolated));
        }

        function toggleTranslation() {
            showTranslation.value = !showTranslation.value;
            writeBoolPref(LS_SHOW_TRANS, showTranslation.value);
        }

        function toggleRomaji() {
            showRomaji.value = !showRomaji.value;
            writeBoolPref(LS_SHOW_ROMA, showRomaji.value);
        }

        function applyUnitTheme(unitCode) {
            const theme = resolveUnitTheme(unitCode);
            const rootStyle = document.documentElement.style;
            rootStyle.setProperty('--theme', theme.color);
            rootStyle.setProperty('--theme-rgb', theme.rgb);
            rootStyle.setProperty('--bg', theme.bg);
        }

        /**
         * 自动加载歌曲数据（localStorage -> songs.json -> lyrics/[id].ttml）
         */
        (async function autoLoad() {
            const params = new URLSearchParams(window.location.search);
            const songId = params.get('id');
            if (!songId) return;

            let lyricUrl = '';
            let songUnit = '';

            // 1) 优先从 localStorage 读取（由 index.html 跳转写入）
            const raw = localStorage.getItem('pjsk_song_' + songId);
            if (raw) {
                try {
                    const data = JSON.parse(raw);
                    songTitle.value = data.title || '';
                    songArtist.value = data.artist || '';
                    coverUrl.value = data.coverUrl || '';
                    audioSrc.value = data.audioUrl || '';
                    lyricUrl = data.lyricUrl || '';
                    songUnit = data.unit || '';
                } catch (e) {
                    console.warn('Parse localStorage failed:', e);
                }
            }

            // 2) 若直链打开 player.html?id=xx 或缺少团体/音频缓存，则从 songs.json 补全
            if (!audioSrc.value || !songTitle.value || !songUnit) {
                try {
                    const resp = await fetch('songs.json');
                    if (resp.ok) {
                        const list = await resp.json();
                        const song = list.find((s) => s.id === songId);
                        if (song) {
                            const NETBASE = 'http://music.163.com/song/media/outer/url?id=';
                            songTitle.value = songTitle.value || song.title || '';
                            songArtist.value = songArtist.value || song.artist || '';
                            coverUrl.value = coverUrl.value || song.cover || '';
                            if (!audioSrc.value && (song.audio || song.neteaseId)) {
                                audioSrc.value = song.audio || `${NETBASE}${song.neteaseId}.mp3`;
                            }
                            lyricUrl = lyricUrl || song.lyric || '';
                            songUnit = songUnit || song.unit || '';
                        }
                    }
                } catch (e) {
                    console.warn('Fallback songs.json fetch failed:', e);
                }
            }

            applyUnitTheme(songUnit);

            // 3) 加载 TTML 歌词文件
            const targetLyricUrl = lyricUrl || `lyrics/${songId}.ttml`;
            if (targetLyricUrl) {
                try {
                    const resp = await fetch(targetLyricUrl);
                    if (resp.ok) {
                        const ttmlText = await resp.text();
                        const parsed = parsePjskTTML(ttmlText);
                        parsedLyrics.value = parsed.lines;
                        timingMode.value = parsed.timingMode;
                        translator.value = parsed.translator;
                        if (!songTitle.value && parsed.title) songTitle.value = parsed.title;
                        if (!songArtist.value && parsed.artist) songArtist.value = parsed.artist;

                        nextTick(() => {
                            if (parsedLyrics.value.length > 0) {
                                scrollToLine(0, 'instant');
                            }
                        });
                    }
                } catch (e) {
                    console.warn('Load TTML failed:', e);
                }
            }

            if (audioSrc.value) {
                audioLoaded.value = true;
            }
        })();

        /**
         * 清理某一行的逐字扫光内联状态
         */
        function clearLineWordStates(lineIdx) {
            const box = lyricsBox.value;
            if (!box || lineIdx < 0) return;
            const lineEl = box.querySelector(`.lyric-line[data-line-index="${lineIdx}"]`);
            if (!lineEl) return;
            lineEl.querySelectorAll('.lyric-word').forEach((el) => {
                el.classList.remove('sung', 'singing');
                el.style.removeProperty('--sweep-start');
                el.style.removeProperty('--sweep-end');
            });
        }

        /**
         * 刷新当前激活行内各词的水平扫光进度（零偏移对齐真实音频时间 t）
         */
        function updateActiveWordSweep(lineIdx, t) {
            if (prevActiveWordLineIdx !== lineIdx) {
                if (prevActiveWordLineIdx >= 0) {
                    clearLineWordStates(prevActiveWordLineIdx);
                }
                prevActiveWordLineIdx = lineIdx;
            }
            if (lineIdx < 0 || timingMode.value !== 'Word') return;
            const line = parsedLyrics.value[lineIdx];
            if (!line || !line.words.length) return;
            const box = lyricsBox.value;
            if (!box) return;
            const lineEl = box.querySelector(`.lyric-line[data-line-index="${lineIdx}"]`);
            if (!lineEl) return;
            const wordEls = lineEl.querySelectorAll('.lyric-word');

            for (let i = 0; i < line.words.length; i++) {
                const w = line.words[i];
                const el = wordEls[i];
                if (!el) continue;

                if (t >= w.endTime) {
                    el.classList.add('sung');
                    el.classList.remove('singing');
                    el.style.removeProperty('--sweep-start');
                    el.style.removeProperty('--sweep-end');
                } else if (t <= w.startTime) {
                    el.classList.remove('sung', 'singing');
                    el.style.removeProperty('--sweep-start');
                    el.style.removeProperty('--sweep-end');
                } else {
                    const dur = Math.max(0.015, w.endTime - w.startTime);
                    const p = Math.min(1, Math.max(0, (t - w.startTime) / dur));
                    const soft = 14;
                    const center = p * (100 + soft * 2) - soft;
                    const sStart = Math.max(0, Math.min(100, center - soft)).toFixed(2) + '%';
                    const sEnd = Math.max(0, Math.min(100, center + soft)).toFixed(2) + '%';
                    el.classList.remove('sung');
                    el.classList.add('singing');
                    el.style.setProperty('--sweep-start', sStart);
                    el.style.setProperty('--sweep-end', sEnd);
                }
            }
        }

        /**
         * 核心同步逻辑：
         * - 使用平滑插值时钟 + SYNC_OFFSET_SEC 补偿音频缓冲与歌词源延迟
         * - 逐字扫光严格按每词自身 [startTime, endTime] 时长推进
         * - 行滚动提前 SCROLL_LEAD_SEC 触发
         * - 长间奏 (>= 5s 空白) 取消激活行并显示三圆点指示器
         */
        function syncLyricsAtTime(rawT) {
            const lyrics = parsedLyrics.value;
            if (!lyrics.length) return;

            const t = rawT + SYNC_OFFSET_SEC;

            // 1) 判断当前处于哪一句或哪一段长间奏
            let activeIdx = -1;
            let interludeIdx = null;

            if (t < lyrics[0].startTime) {
                // 前奏：如果首句开始时间 >= 5s 且已开始播放，展示前奏间奏圆点
                if (lyrics[0].startTime >= INTERLUDE_GAP_SEC && rawT > 0.05) {
                    interludeIdx = -1;
                }
            } else {
                let candidate = -1;
                for (let i = 0; i < lyrics.length; i++) {
                    if (lyrics[i].startTime <= t) {
                        candidate = i;
                    } else {
                        break;
                    }
                }
                if (candidate >= 0) {
                    const cur = lyrics[candidate];
                    const next = lyrics[candidate + 1];
                    if (next && cur.hasGapAfter && t >= cur.endTime && t < next.startTime) {
                        activeIdx = -1;
                        interludeIdx = candidate;
                    } else {
                        activeIdx = candidate;
                    }
                }
            }

            if (currentIndex.value !== activeIdx) {
                currentIndex.value = activeIdx;
            }
            if (activeInterludeIndex.value !== interludeIdx) {
                activeInterludeIndex.value = interludeIdx;
            }

            // 2) 刷新逐字扫光（按每词真实时长推进）
            updateActiveWordSweep(activeIdx, t);

            // 3) 提前触发目标行居中滚动
            const leadT = t + SCROLL_LEAD_SEC;
            let scrollTargetKey = null;
            if (interludeIdx !== null) {
                const nextIdx = interludeIdx + 1;
                if (nextIdx < lyrics.length && leadT >= lyrics[nextIdx].startTime) {
                    scrollTargetKey = `line:${nextIdx}`;
                } else {
                    scrollTargetKey = `interlude:${interludeIdx}`;
                }
            } else {
                let leadIdx = -1;
                for (let i = 0; i < lyrics.length; i++) {
                    if (lyrics[i].startTime <= leadT) leadIdx = i;
                    else break;
                }
                if (leadIdx >= 0) {
                    scrollTargetKey = `line:${leadIdx}`;
                }
            }

            if (scrollTargetKey && scrollTargetKey !== lastScrolledTarget) {
                lastScrolledTarget = scrollTargetKey;
                const [kind, numStr] = scrollTargetKey.split(':');
                const n = parseInt(numStr, 10);
                if (kind === 'line') {
                    scrollToLine(n);
                } else {
                    scrollToInterlude(n);
                }
            }
        }

        function startRafLoop() {
            if (rafId !== null) return;
            const tick = () => {
                const audio = audioPlayer.value;
                if (audio) {
                    const smoothT = getSmoothAudioTime(audio);
                    currentTime.value = audio.currentTime;
                    if (duration.value > 0) {
                        progressPercent.value = (smoothT / duration.value) * 100;
                    }
                    syncLyricsAtTime(smoothT);
                }
                if (isPlaying.value) {
                    rafId = requestAnimationFrame(tick);
                } else {
                    rafId = null;
                }
            };
            rafId = requestAnimationFrame(tick);
        }

        function stopRafLoop() {
            if (rafId !== null) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
        }

        // ── 滚动控制 ──

        function scrollToLine(idx, behavior = 'smooth') {
            nextTick(() => {
                const box = lyricsBox.value;
                if (!box || idx < 0) return;
                const el = box.querySelector(`.lyric-line[data-line-index="${idx}"]`);
                if (!el) return;
                centerElement(el, behavior);
            });
        }

        function scrollToInterlude(idx) {
            nextTick(() => {
                const box = lyricsBox.value;
                if (!box) return;
                const el = box.querySelector(`.interlude-dots[data-interlude="${idx}"]`);
                if (!el) return;
                const LINE_H = 64;
                const targetTop = Math.max(0, el.offsetTop - LINE_H * 2);
                box.scrollTo({ top: targetTop, behavior: 'smooth' });
            });
        }

        function centerElement(el, behavior = 'smooth') {
            const box = lyricsBox.value;
            if (!box) return;
            const LINE_H = 64;
            const textEl = el.querySelector('.lyric-text');
            const targetTop = Math.max(0, (textEl ? textEl.offsetTop : el.offsetTop + 10) - LINE_H * 2);
            box.scrollTo({ top: targetTop, behavior });
        }

        // ── 音频控制与事件 ──

        function formatTime(s) {
            if (!s || !isFinite(s)) return '0:00';
            const m = Math.floor(s / 60);
            const sec = Math.floor(s % 60).toString().padStart(2, '0');
            return m + ':' + sec;
        }

        function togglePlay() {
            const audio = audioPlayer.value;
            if (!audio) return;
            if (audio.paused) {
                audio.play().catch(() => {});
            } else {
                audio.pause();
            }
        }

        function onAudioPlay() {
            isPlaying.value = true;
            if (audioPlayer.value) resetSmoothClock(audioPlayer.value.currentTime);
            startRafLoop();
        }

        function onAudioPause() {
            isPlaying.value = false;
            stopRafLoop();
            if (audioPlayer.value) resetSmoothClock(audioPlayer.value.currentTime);
        }

        function onAudioError() {
            audioError.value = '音频加载失败，请检查网络或音频源';
            audioLoaded.value = false;
        }

        function onLoadedMeta() {
            const audio = audioPlayer.value;
            if (audio) {
                duration.value = audio.duration;
                audioLoaded.value = true;
                audioError.value = '';
            }
        }

        function onTimeUpdate() {
            const audio = audioPlayer.value;
            if (!audio) return;
            const t = audio.currentTime;
            currentTime.value = t;
            if (duration.value > 0) {
                progressPercent.value = (t / duration.value) * 100;
            }
            if (!isPlaying.value) {
                resetSmoothClock(t);
                syncLyricsAtTime(t);
            }
        }

        function onEnded() {
            progressPercent.value = 100;
            isPlaying.value = false;
            stopRafLoop();
        }

        function seekAudio(e) {
            const bar = e.currentTarget;
            const rect = bar.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            const audio = audioPlayer.value;
            if (audio && duration.value > 0) {
                audio.currentTime = ratio * duration.value;
                resetSmoothClock(audio.currentTime);
                lastScrolledTarget = null;
                syncLyricsAtTime(audio.currentTime);
            }
        }

        function playFrom(t) {
            const audio = audioPlayer.value;
            if (!audio || t == null) return;
            const target = Math.max(0, t - SYNC_OFFSET_SEC);
            audio.currentTime = target;
            resetSmoothClock(target);
            lastScrolledTarget = null;
            syncLyricsAtTime(target);
            audio.play().catch(() => {});
        }

        // 键盘控制
        function onKeyDown(e) {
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
                resetSmoothClock(audio.currentTime);
                lastScrolledTarget = null;
                syncLyricsAtTime(audio.currentTime);
            } else if (e.code === 'ArrowRight') {
                e.preventDefault();
                audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
                resetSmoothClock(audio.currentTime);
                lastScrolledTarget = null;
                syncLyricsAtTime(audio.currentTime);
            }
        }

        onMounted(() => {
            document.addEventListener('keydown', onKeyDown);
        });

        onBeforeUnmount(() => {
            stopRafLoop();
            document.removeEventListener('keydown', onKeyDown);
        });

        return {
            launched,
            songTitle,
            songArtist,
            parsedLyrics,
            timingMode,
            translator,
            currentIndex,
            activeInterludeIndex,
            currentTime,
            duration,
            progressPercent,
            coverUrl,
            audioSrc,
            isPlaying,
            audioLoaded,
            audioError,
            audioPlayer,
            lyricsBox,
            showTranslation,
            showRomaji,
            hasTranslation,
            hasRomaji,
            toggleTranslation,
            toggleRomaji,
            formatTime,
            togglePlay,
            onAudioPlay,
            onAudioPause,
            onAudioError,
            onLoadedMeta,
            onTimeUpdate,
            onEnded,
            seekAudio,
            playFrom,
        };
    },
}).mount('#app');