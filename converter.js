import {
    decryptQrcHex,
    parseQrc,
    parseYrc,
    parseLrc,
    parseLrcLike,
} from 'https://esm.sh/@applemusic-like-lyrics/lyric@1.1.0';
import { TTMLParser } from 'https://esm.sh/@applemusic-like-lyrics/ttml@1.0.1';
import pako from 'https://esm.sh/pako@2.1.0';
import {
    PJSK_CHARACTERS,
    resolveCharacter,
    resolveCharacterByColor,
    buildVocalColor,
} from './characters.js';

const KRC_KEY = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];

export function escapeXml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function formatTtmlTime(ms) {
    const safe = Math.max(0, Math.round(ms || 0));
    const totalSec = Math.floor(safe / 1000);
    const millis = safe % 1000;
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function parseTimeString(str) {
    const s = String(str || '').trim();
    const m = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
    if (!m) return null;
    const h = m[1] ? parseInt(m[1], 10) : 0;
    const min = parseInt(m[2], 10);
    const sec = parseInt(m[3], 10);
    const ms = m[4] ? parseInt(m[4].padEnd(3, '0'), 10) : 0;
    return ((h * 60 + min) * 60 + sec) * 1000 + ms;
}

function normalizeForMatch(str) {
    return String(str || '')
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[\s\u3000「」『』""''（）()\[\]【】、。，．.!！?？・･…~～\-—―ー：:；;\/／]/g, '')
        .replace(/泪/g, '涙')
        .replace(/爲/g, '為');
}

function normalizeCharaName(raw, mikuVariant = '初音未来(25)') {
    const s = String(raw || '').trim();
    if (/^初音(未来|ミク)\s*[（(]世界计划[）)]$/.test(s)) {
        return mikuVariant;
    }
    const resolved = resolveCharacter(s);
    if (resolved) {
        if (resolved.id === 'miku' && mikuVariant && mikuVariant !== '初音未来') {
            return mikuVariant;
        }
        return resolved.canonical;
    }
    return s.replace(/[（(][^）)]*[）)]\s*$/, '').trim();
}

/**
 * 1. 解析角色分配源：支持 XLRC 或 Sekaipedia（Wikitext / 复制的带颜色 HTML）
 */
export function parseRoleSource(rawText, rawHtml = '', mikuVariant = '初音未来(25)') {
    const text = String(rawText || '').trim();
    const html = String(rawHtml || '').trim();
    if (!text && !html) return null;

    // A) 检测 XLRC
    if (/^\|colors=/m.test(text) || /^\|charas=/m.test(text) || /^\[\d{2}:\d{2}/m.test(text)) {
        return parseXlrcRoles(text, mikuVariant);
    }

    // B) 检测复制的 Sekaipedia HTML（含 style="color:..." 或 linear-gradient）
    if (html && /color\s*:|linear-gradient/i.test(html)) {
        const fromHtml = parseSekaipediaHtml(html, mikuVariant);
        if (fromHtml && fromHtml.lines.length > 0) return fromHtml;
    }

    // C) 检测文本本身就是 HTML / Sekaipedia Wikitext
    if (/<span[^>]+style=/i.test(text)) {
        const fromHtml = parseSekaipediaHtml(text, mikuVariant);
        if (fromHtml && fromHtml.lines.length > 0) return fromHtml;
    }
    if (/\{\{[^}]*color|style\s*=\s*["'][^"']*color/i.test(text)) {
        return parseSekaipediaWikitext(text, mikuVariant);
    }

    return null;
}

function parseXlrcRoles(rawText, mikuVariant) {
    const fixedText = rawText.replace(/^(\|charas=[^\n]*?)(\[\d{2}:\d{2})/m, '$1\n$2');
    const colorsMatch = fixedText.match(/^\|colors=\s*(.+)$/m);
    const charasMatch = fixedText.match(/^\|charas=\s*(.+)$/m);

    const colorsRaw = colorsMatch ? colorsMatch[1].split(/;\s*/).map(s => s.trim()).filter(Boolean) : [];
    const charasRaw = charasMatch ? charasMatch[1].split(/[；;]\s*/).map(s => s.trim()).filter(Boolean) : [];

    const personList = [];
    const idToNames = {};
    let chorusId = null;

    const maxLen = Math.max(colorsRaw.length, charasRaw.length);
    for (let i = 0; i < maxLen; i++) {
        const id = String(i + 1);
        const chStr = charasRaw[i] || '';
        if (chStr.includes('@nolink') || chStr === '') {
            idToNames[id] = null;
            if (!chorusId) chorusId = id;
        } else {
            const names = chStr.split(/[、,，]\s*/).map(n => normalizeCharaName(n, mikuVariant)).filter(Boolean);
            idToNames[id] = names;
            for (const n of names) {
                if (!personList.includes(n)) personList.push(n);
            }
        }
    }

    const nameToAgentId = new Map();
    personList.forEach((name, idx) => nameToAgentId.set(name, `v${idx + 1}`));
    const resolveToAgents = (xlrcId) => {
        const names = idToNames[xlrcId];
        const list = names === null || names === undefined ? personList : names;
        return list.map(n => nameToAgentId.get(n)).filter(Boolean);
    };

    const lineRegex = /\[(\d{2}):(\d{2}(?:\.\d{1,3})?)\](.*)/;
    const idRegex = /@(\d+)/g;
    const rawLines = [];

    for (const rawLine of fixedText.split(/\r?\n/)) {
        const m = rawLine.match(lineRegex);
        if (!m) continue;
        const startMs = Math.round((parseInt(m[1], 10) * 60 + parseFloat(m[2])) * 1000);
        const rawRest = m[3].trim();
        const rest = rawRest.endsWith('^') ? rawRest.slice(0, -1).trim() : rawRest;
        if (!rest) {
            rawLines.push({ startMs, isGap: true, text: '', segments: [] });
            continue;
        }
        const segMatches = [...rest.matchAll(idRegex)];
        const segments = [];
        if (segMatches.length === 0) {
            segments.push({ text: rest, agents: resolveToAgents(chorusId || '0') });
        } else {
            if (segMatches[0].index > 0) {
                const pre = rest.slice(0, segMatches[0].index);
                if (pre.trim()) segments.push({ text: pre.replace(/^\s+/, ''), agents: resolveToAgents(chorusId || '0') });
            }
            for (let i = 0; i < segMatches.length; i++) {
                const segId = segMatches[i][1];
                const sIdx = segMatches[i].index + segMatches[i][0].length;
                const eIdx = i + 1 < segMatches.length ? segMatches[i + 1].index : rest.length;
                const rawSeg = rest.slice(sIdx, eIdx);
                const segText = i + 1 < segMatches.length ? rawSeg.replace(/^\s+/, '') : rawSeg.trim();
                if (segText.trim()) segments.push({ text: segText, agents: resolveToAgents(segId) });
            }
        }
        const exactText = rest.replace(/@\d+/g, '').trim();
        rawLines.push({ startMs, isGap: false, text: exactText, segments });
    }

    for (let i = 0; i < rawLines.length; i++) {
        if (rawLines[i].isGap) continue;
        rawLines[i].endMs = i + 1 < rawLines.length
            ? Math.max(rawLines[i].startMs + 500, rawLines[i + 1].startMs)
            : rawLines[i].startMs + 4000;
    }

    return {
        format: 'XLRC',
        agents: personList.map((name, i) => ({ id: `v${i + 1}`, name })),
        lines: rawLines.filter(l => !l.isGap),
    };
}

function rgbToHex(rgbStr) {
    const m = String(rgbStr || '').match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i);
    if (!m) return null;
    const hex = [m[1], m[2], m[3]]
        .map(n => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, '0'))
        .join('');
    return '#' + hex;
}

function extractHexColorsFromStyle(styleStr) {
    const colors = [];
    const s = String(styleStr || '');
    for (const m of s.matchAll(/#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)/g)) {
        const val = m[0].startsWith('rgb') ? rgbToHex(m[0]) : m[0].toLowerCase();
        if (val && !colors.includes(val)) colors.push(val);
    }
    return colors;
}

function parseSekaipediaHtml(htmlStr, mikuVariant) {
    const doc = new DOMParser().parseFromString(htmlStr, 'text/html');
    const personList = [];
    const ensureAgent = (name) => {
        const norm = normalizeCharaName(name, mikuVariant);
        if (!personList.includes(norm)) personList.push(norm);
        return `v${personList.indexOf(norm) + 1}`;
    };

    const lines = [];
    let currentSegs = [];

    const flushLine = () => {
        const merged = [];
        for (const seg of currentSegs) {
            const clean = seg.text.replace(/\r/g, '');
            if (!clean) continue;
            const prev = merged[merged.length - 1];
            if (prev && prev.agents.join(' ') === seg.agents.join(' ')) {
                prev.text += clean;
            } else {
                merged.push({ text: clean, agents: seg.agents });
            }
        }
        const full = merged.map(s => s.text).join('').trim();
        if (full) {
            lines.push({
                startMs: null,
                endMs: null,
                text: full,
                segments: merged.map(s => ({ text: s.text.trim(), agents: s.agents })).filter(s => s.text),
            });
        }
        currentSegs = [];
    };

    const walk = (node, inheritedAgents) => {
        if (node.nodeType === 3) {
            const parts = node.textContent.split('\n');
            parts.forEach((part, idx) => {
                if (part) currentSegs.push({ text: part, agents: inheritedAgents });
                if (idx < parts.length - 1) flushLine();
            });
            return;
        }
        if (node.nodeType !== 1) return;
        const tag = node.tagName.toLowerCase();
        if (tag === 'br') {
            flushLine();
            return;
        }
        let nextAgents = inheritedAgents;
        const style = node.getAttribute('style') || '';
        const title = node.getAttribute('title') || '';
        const hexes = extractHexColorsFromStyle(style);
        if (hexes.length > 0) {
            const matched = hexes
                .map(h => resolveCharacterByColor(h))
                .filter(Boolean)
                .map(c => ensureAgent(c.canonical));
            if (matched.length > 0) nextAgents = [...new Set(matched)];
        } else if (title) {
            const byTitle = resolveCharacter(title);
            if (byTitle) nextAgents = [ensureAgent(byTitle.canonical)];
        }

        const isBlock = tag === 'p' || tag === 'div' || tag === 'tr' || tag === 'li';
        // 若是 Sekaipedia 多列表格（日文 | 罗马音 | 英文），只取第一列 td
        if (tag === 'tr') {
            const firstTd = node.querySelector('td');
            if (firstTd) {
                walk(firstTd, nextAgents);
                flushLine();
                return;
            }
        }
        for (const child of Array.from(node.childNodes)) {
            walk(child, nextAgents);
        }
        if (isBlock) flushLine();
    };

    walk(doc.body, []);
    flushLine();

    return {
        format: 'Sekaipedia HTML',
        agents: personList.map((name, i) => ({ id: `v${i + 1}`, name })),
        lines,
    };
}

function parseSekaipediaWikitext(wt, mikuVariant) {
    // 兼容 {{Color|#bb6688|文本}} 或 {{Color|Kanade|文本}} 或 {{LyricsColor|...}}
    const personList = [];
    const ensureAgent = (name) => {
        const norm = normalizeCharaName(name, mikuVariant);
        if (!personList.includes(norm)) personList.push(norm);
        return `v${personList.indexOf(norm) + 1}`;
    };

    const lines = [];
    const tplRe = /\{\{(?:Color|LyricsColor|c)\s*\|([^|{}]+)\|([^{}]+)\}\}/gi;
    for (const rawLine of wt.split(/\r?\n/)) {
        const line = rawLine.replace(/<br\s*\/?>/gi, '').trim();
        if (!line || line.startsWith('{{') && !tplRe.test(line)) continue;
        tplRe.lastIndex = 0;
        const segments = [];
        let lastIdx = 0;
        let m;
        while ((m = tplRe.exec(line)) !== null) {
            if (m.index > lastIdx) {
                const plain = line.slice(lastIdx, m.index).trim();
                if (plain) segments.push({ text: plain, agents: [] });
            }
            const key = m[1].trim();
            const txt = m[2].trim();
            const keys = key.split(/[,/&+]+/).map(s => s.trim()).filter(Boolean);
            const agents = [];
            for (const k of keys) {
                const ch = k.startsWith('#') ? resolveCharacterByColor(k) : resolveCharacter(k);
                if (ch) agents.push(ensureAgent(ch.canonical));
            }
            if (txt) segments.push({ text: txt, agents: [...new Set(agents)] });
            lastIdx = m.index + m[0].length;
        }
        if (lastIdx < line.length) {
            const tail = line.slice(lastIdx).trim();
            if (tail) segments.push({ text: tail, agents: [] });
        }
        const full = segments.map(s => s.text).join('').trim();
        if (full) {
            lines.push({ startMs: null, endMs: null, text: full, segments });
        }
    }
    return {
        format: 'Sekaipedia Wikitext',
        agents: personList.map((name, i) => ({ id: `v${i + 1}`, name })),
        lines,
    };
}

/**
 * 2. 解密与解析时间轴源（QQ QRC / 酷狗 KRC / 网易云 YRC 或 JSON / LRC / SPL）
 */
export function decodeKrcBytes(uint8Array) {
    // 若前 4 字节为 "krc1" (0x6b 0x72 0x63 0x31)，执行 XOR + zlib 解压
    if (
        uint8Array.length > 4 &&
        uint8Array[0] === 0x6b &&
        uint8Array[1] === 0x72 &&
        uint8Array[2] === 0x63 &&
        uint8Array[3] === 0x31
    ) {
        const xored = new Uint8Array(uint8Array.length - 4);
        for (let i = 4; i < uint8Array.length; i++) {
            xored[i - 4] = uint8Array[i] ^ KRC_KEY[(i - 4) % 16];
        }
        return pako.inflate(xored, { to: 'string' });
    }
    return new TextDecoder('utf-8').decode(uint8Array);
}

function parseKrcText(krcText) {
    let romaLines = [];
    let transLines = [];
    const langMatch = krcText.match(/\[language:([A-Za-z0-9+/=]+)\]/);
    if (langMatch) {
        try {
            const bin = atob(langMatch[1]);
            const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
            const langJson = JSON.parse(new TextDecoder('utf-8').decode(bytes));
            for (const item of langJson.content || []) {
                if (item.type === 0) {
                    romaLines = (item.lyricContent || []).map(arr => arr.join('').replace(/\s+/g, ' ').trim());
                } else if (item.type === 1) {
                    transLines = (item.lyricContent || []).map(arr => arr.join('').trim());
                }
            }
        } catch {}
    }

    const lines = [];
    const lineRe = /^\[(\d+),(\d+)\](.*)$/;
    const wordRe = /<(\d+),(\d+),\d+>([^<]*)/g;
    let lyricIdx = 0;

    for (const raw of krcText.split(/\r?\n/)) {
        const m = raw.match(lineRe);
        if (!m) continue;
        const startTime = parseInt(m[1], 10);
        const dur = parseInt(m[2], 10);
        const endTime = startTime + dur;
        const words = [];
        for (const wm of m[3].matchAll(wordRe)) {
            const wStart = startTime + parseInt(wm[1], 10);
            const wDur = parseInt(wm[2], 10);
            if (wm[3].length > 0) {
                words.push({ startTime: wStart, endTime: wStart + wDur, word: wm[3] });
            }
        }
        const text = words.map(w => w.word).join('');
        const roma = romaLines[lyricIdx] || '';
        const trans = transLines[lyricIdx] || '';
        lyricIdx++;
        if (text.trim()) {
            lines.push({ startTime, endTime, text, words, roma, trans });
        }
    }
    return { format: 'KRC', timingMode: 'Word', lines, translator: '', extraTrans: [], extraRoma: [] };
}

export function parseTimelineSource(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return null;

    // 0) AMLL TTML XML（例如从 AMLL 歌词编辑器打轴导出的 .ttml）
    if (/<tt[\s>]/i.test(trimmed)) {
        const res = new TTMLParser().parse(trimmed);
        const meta = res.metadata || {};
        const rawProps = meta.rawProperties || {};
        const timingMode = meta.timingMode === 'Line' ? 'Line' : 'Word';
        const lines = (res.lines || []).map(l => {
            const zhTrans =
                (l.translations || []).find(t => /^zh/i.test(t.language || '')) ||
                (l.translations || [])[0];
            const romaObj = (l.romanizations || [])[0];
            return {
                startTime: l.startTime || 0,
                endTime: l.endTime || l.startTime || 0,
                text: l.text || (l.words || []).map(w => (w.endsWithSpace ? `${w.text} ` : w.text)).join(''),
                words: (l.words || []).map(w => ({
                    startTime: w.startTime || 0,
                    endTime: w.endTime || w.startTime || 0,
                    word: w.endsWithSpace ? `${w.text} ` : w.text,
                })),
                roma: (romaObj?.text || '').trim(),
                trans: (zhTrans?.text || '').trim(),
            };
        }).filter(l => l.text.trim());

        return {
            format: `AMLL TTML (${timingMode})`,
            timingMode,
            lines,
            translator: rawProps.translator?.[0] || '',
            parsedMeta: {
                title: meta.title?.[0] || '',
                artist: meta.artist?.[0] || '',
                ncmMusicId: meta.platformIds?.ncmMusicId?.[0] || '',
                qqMusicId: meta.platformIds?.qqMusicId?.[0] || '',
            },
            extraTrans: [],
            extraRoma: [],
        };
    }

    // A) 网易云 /api/song/lyric JSON 响应
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
            const json = JSON.parse(trimmed);
            const translator = json?.transUser?.nickname || '';
            const extraTrans = json?.tlyric?.lyric
                ? parseLrc(json.tlyric.lyric)
                    .map(l => ({ startTime: l.startTime, text: (l.words || []).map(w => w.word).join('').trim() }))
                    .filter(l => l.text)
                : [];
            const extraRoma = json?.romalrc?.lyric
                ? parseLrc(json.romalrc.lyric)
                    .map(l => ({ startTime: l.startTime, text: (l.words || []).map(w => w.word).join('').trim() }))
                    .filter(l => l.text)
                : [];

            if (json?.yrc?.lyric) {
                const parsed = parseYrc(json.yrc.lyric).map(l => ({
                    startTime: l.startTime,
                    endTime: l.endTime,
                    text: (l.words || []).map(w => w.word).join(''),
                    words: (l.words || []).map(w => ({ startTime: w.startTime, endTime: w.endTime, word: w.word })),
                    roma: '',
                    trans: '',
                })).filter(l => l.text.trim());
                return { format: 'NetEase JSON (YRC)', timingMode: 'Word', lines: parsed, translator, extraTrans, extraRoma };
            }
            if (json?.lrc?.lyric) {
                const parsed = parseLrc(json.lrc.lyric).map(l => ({
                    startTime: l.startTime,
                    endTime: l.endTime,
                    text: (l.words || []).map(w => w.word).join(''),
                    words: [],
                    roma: '',
                    trans: '',
                })).filter(l => l.text.trim());
                return { format: 'NetEase JSON (LRC)', timingMode: 'Line', lines: parsed, translator, extraTrans, extraRoma };
            }
        } catch {}
    }

    // B) 酷狗 Base64 加密 KRC（以 a3JjMQ = "krc1" 开头）
    if (/^a3JjMQ[A-Za-z0-9+/=\s]+$/.test(trimmed)) {
        try {
            const bin = atob(trimmed.replace(/\s+/g, ''));
            const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
            return parseKrcText(decodeKrcBytes(bytes));
        } catch {}
    }

    // C) 酷狗明文 KRC
    if (/^\[\d+,\d+\]<\d+,\d+,\d+>/m.test(trimmed)) {
        return parseKrcText(trimmed);
    }

    // D) QQ 音乐加密 XML 或纯 Hex QRC
    let qrcPlain = '';
    let extraRoma = [];
    const contentMatch = trimmed.match(/<content[^>]*><!\[CDATA\[([0-9A-Fa-f\s]+)\]\]><\/content>/);
    if (contentMatch) {
        const dec = decryptQrcHex(contentMatch[1].replace(/\s+/g, ''));
        const lm = dec.match(/LyricContent="([\s\S]*?)"\/>/);
        qrcPlain = (lm ? lm[1] : dec)
            .replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
        const romaMatch = trimmed.match(/<contentroma[^>]*><!\[CDATA\[([0-9A-Fa-f\s]+)\]\]><\/contentroma>/);
        if (romaMatch) {
            try {
                const decR = decryptQrcHex(romaMatch[1].replace(/\s+/g, ''));
                const rm = decR.match(/LyricContent="([\s\S]*?)"\/>/);
                const rText = (rm ? rm[1] : decR).replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
                extraRoma = parseQrc(rText).map(l => ({
                    startTime: l.startTime,
                    text: (l.words || []).map(w => w.word).join('').replace(/\s+/g, ' ').trim(),
                })).filter(r => r.text);
            } catch {}
        }
    } else if (/^[0-9A-Fa-f\s]{64,}$/.test(trimmed)) {
        const dec = decryptQrcHex(trimmed.replace(/\s+/g, ''));
        const lm = dec.match(/LyricContent="([\s\S]*?)"\/>/);
        qrcPlain = lm ? lm[1] : dec;
    } else if (/^\[\d+,\d+\].+\(\d+,\d+\)/m.test(trimmed)) {
        qrcPlain = trimmed;
    }

    if (qrcPlain) {
        const parsed = parseQrc(qrcPlain).map(l => ({
            startTime: l.startTime,
            endTime: l.endTime,
            text: (l.words || []).map(w => w.word).join(''),
            words: (l.words || []).map(w => ({ startTime: w.startTime, endTime: w.endTime, word: w.word })),
            roma: '',
            trans: '',
        })).filter(l => l.text.trim());
        return { format: 'QQ QRC', timingMode: 'Word', lines: parsed, translator: '', extraTrans: [], extraRoma };
    }

    // E) 网易云明文 YRC
    if (/^\[\d+,\d+\]\(\d+,\d+,\d+\)/m.test(trimmed)) {
        const parsed = parseYrc(trimmed).map(l => ({
            startTime: l.startTime,
            endTime: l.endTime,
            text: (l.words || []).map(w => w.word).join(''),
            words: (l.words || []).map(w => ({ startTime: w.startTime, endTime: w.endTime, word: w.word })),
            roma: '',
            trans: '',
        })).filter(l => l.text.trim());
        return { format: 'NetEase YRC', timingMode: 'Word', lines: parsed, translator: '', extraTrans: [], extraRoma: [] };
    }

    // F) LRC / 增强 LRC / SPL
    const lrcRes = parseLrcLike(trimmed);
    const hasWordTiming = (lrcRes.lines || []).some(l => l.words && l.words.length > 1);
    const lines = (lrcRes.lines || []).map((l, idx, arr) => {
        const nextStart = arr[idx + 1]?.startTime ?? (l.startTime + 4000);
        const end = l.endTime && l.endTime < 50000000 ? l.endTime : nextStart;
        return {
            startTime: l.startTime,
            endTime: Math.max(l.startTime, end),
            text: (l.words || []).map(w => w.word).join(''),
            words: hasWordTiming
                ? (l.words || []).map(w => ({ startTime: w.startTime, endTime: w.endTime, word: w.word }))
                : [],
            roma: '',
            trans: '',
        };
    }).filter(l => l.text.trim());

    return {
        format: hasWordTiming ? 'Enhanced LRC / SPL' : 'LRC',
        timingMode: hasWordTiming ? 'Word' : 'Line',
        lines,
        translator: '',
        extraTrans: [],
        extraRoma: [],
    };
}

export function parseSimpleLrcTrack(rawText) {
    const t = String(rawText || '').trim();
    if (!t) return [];
    // 若用户直接粘贴了网易云 JSON，也提取其中的 tlyric/romalrc
    if (t.startsWith('{') && t.endsWith('}')) {
        try {
            const j = JSON.parse(t);
            const src = j?.tlyric?.lyric || j?.romalrc?.lyric || '';
            if (src) {
                return parseLrc(src)
                    .map(l => ({ startTime: l.startTime, text: (l.words || []).map(w => w.word).join('').trim() }))
                    .filter(l => l.text);
            }
        } catch {}
    }
    return parseLrc(t)
        .map(l => ({ startTime: l.startTime, text: (l.words || []).map(w => w.word).join('').trim() }))
        .filter(l => l.text);
}

/**
 * 3. 核心对齐：将角色分配行与逐字时间轴、翻译、罗马音合并为可编辑的 TTML 行模型
 */
export function buildAlignedLines({ roleData, timelineData, extraTrans = [], extraRoma = [] }) {
    const allTrans = extraTrans.length > 0 ? extraTrans : (timelineData?.extraTrans || []);
    const allRoma = extraRoma.length > 0 ? extraRoma : (timelineData?.extraRoma || []);

    const matchByTime = (track, tMs, maxDiff = 1500) => {
        let best = '';
        let bestD = maxDiff;
        for (const item of track) {
            const d = Math.abs(item.startTime - tMs);
            if (d < bestD) { bestD = d; best = item.text; }
        }
        return best;
    };

    // 情况 1：仅有时间轴（无角色分配） -> 基础 TTML
    if (!roleData || !roleData.lines.length) {
        const srcLines = timelineData?.lines || [];
        return {
            agents: [],
            timingMode: timelineData?.timingMode || 'Word',
            lines: srcLines.map((sl, i) => ({
                id: `L${i + 1}`,
                startTime: sl.startTime,
                endTime: sl.endTime,
                agentKey: '',
                text: sl.text,
                words: (sl.words || []).map(w => ({
                    text: w.word,
                    startTime: w.startTime,
                    endTime: w.endTime,
                    agentKey: '',
                })),
                translation: matchByTime(allTrans, sl.startTime) || sl.trans || '',
                roma: sl.roma || matchByTime(allRoma, sl.startTime) || '',
                status: 'basic',
            })),
        };
    }

    // 情况 2：仅有 XLRC（无外部逐字源） -> 逐行 TTML
    if (!timelineData || !timelineData.lines.length) {
        return {
            agents: roleData.agents,
            timingMode: 'Line',
            lines: roleData.lines.map((rl, i) => {
                const startMs = rl.startMs ?? i * 3000;
                const endMs = rl.endMs ?? startMs + 3000;
                const totalChars = Math.max(1, rl.segments.reduce((s, seg) => s + [...seg.text].length, 0));
                let acc = 0;
                const words = rl.segments.map(seg => {
                    const len = [...seg.text].length;
                    const s = Math.round(startMs + ((endMs - startMs) * acc) / totalChars);
                    acc += len;
                    const e = Math.round(startMs + ((endMs - startMs) * acc) / totalChars);
                    return { text: seg.text, startTime: s, endTime: Math.max(s, e), agentKey: seg.agents.join(' ') };
                });
                return {
                    id: `L${i + 1}`,
                    startTime: startMs,
                    endTime: endMs,
                    agentKey: words[0]?.agentKey || '',
                    text: rl.text,
                    words,
                    translation: matchByTime(allTrans, startMs),
                    roma: matchByTime(allRoma, startMs),
                    status: 'line-only',
                };
            }),
        };
    }

    // 情况 3：角色分配 + 逐字时间轴 -> 字符级模糊对齐
    const srcLines = timelineData.lines;
    const srcChars = [];
    let sylCounter = 0;
    srcLines.forEach((line, lineIdx) => {
        const wList = line.words && line.words.length
            ? line.words
            : [{ startTime: line.startTime, endTime: line.endTime, word: line.text }];
        for (const w of wList) {
            const chars = [...w.word];
            const dur = Math.max(0, w.endTime - w.startTime);
            const count = Math.max(1, chars.length);
            const curSylId = sylCounter++;
            chars.forEach((ch, ci) => {
                const nc = normalizeForMatch(ch);
                if (!nc) return;
                const s = w.startTime + (dur * ci) / count;
                const e = w.startTime + (dur * (ci + 1)) / count;
                for (const c of nc) {
                    srcChars.push({ ch: c, startTime: s, endTime: e, lineIdx, sylId: curSylId });
                }
            });
        }
    });

    let cursor = 0;
    const outputLines = [];

    for (let li = 0; li < roleData.lines.length; li++) {
        const rl = roleData.lines[li];
        const targetNorm = normalizeForMatch(rl.text);
        const hasRefTime = rl.startMs !== null && rl.startMs !== undefined;

        let bestStart = -1;
        let bestEnd = -1;
        let bestScore = -1;
        let status = 'unmatched';

        if (targetNorm.length > 0 && srcChars.length > 0) {
            const winStart = Math.max(0, cursor - 12);
            const winEnd = Math.min(srcChars.length, cursor + Math.max(140, targetNorm.length * 4));
            const winStr = srcChars.slice(winStart, winEnd).map(x => x.ch).join('');

            let searchFrom = 0;
            while (searchFrom < winStr.length) {
                const pos = winStr.indexOf(targetNorm, searchFrom);
                if (pos === -1) break;
                const absIdx = winStart + pos;
                if (!hasRefTime || Math.abs(srcChars[absIdx].startTime - rl.startMs) < 6000) {
                    bestStart = absIdx;
                    bestEnd = absIdx + targetNorm.length;
                    bestScore = 1.0;
                    status = 'exact';
                    break;
                }
                searchFrom = pos + 1;
            }

            if (bestStart === -1) {
                const tLen = targetNorm.length;
                for (let p = winStart; p < winEnd; p++) {
                    if (hasRefTime && Math.abs(srcChars[p].startTime - rl.startMs) > 5500) continue;
                    let ti = 0, si = p, hits = 0;
                    const maxSi = Math.min(winEnd, p + Math.ceil(tLen * 1.35) + 3);
                    while (ti < tLen && si < maxSi) {
                        if (targetNorm[ti] === srcChars[si].ch) {
                            hits++; ti++; si++;
                        } else if (si + 1 < maxSi && targetNorm[ti] === srcChars[si + 1].ch) {
                            si++;
                        } else if (ti + 1 < tLen && targetNorm[ti + 1] === srcChars[si].ch) {
                            ti++;
                        } else {
                            ti++; si++;
                        }
                    }
                    const coverage = hits / tLen;
                    const timePenalty = hasRefTime ? Math.abs(srcChars[p].startTime - rl.startMs) / 50000 : (p - cursor) / 5000;
                    const score = coverage - timePenalty;
                    if (score > bestScore && coverage >= 0.58) {
                        bestScore = score;
                        bestStart = p;
                        bestEnd = Math.max(p + 1, si);
                        status = coverage >= 0.85 ? 'exact' : 'fuzzy';
                    }
                }
            }
        }

        const words = [];
        let lineStart = rl.startMs ?? (outputLines[li - 1]?.endTime || 0);
        let lineEnd = rl.endMs ?? (lineStart + 3000);
        let matchedSrcLineIndices = [];

        if (bestStart !== -1) {
            const slice = srcChars.slice(bestStart, bestEnd);
            cursor = bestEnd;
            matchedSrcLineIndices = [...new Set(slice.map(c => c.lineIdx))];
            lineStart = Math.round(slice[0].startTime);
            lineEnd = Math.round(slice[slice.length - 1].endTime);

            const flatSegChars = [];
            rl.segments.forEach((seg, si) => {
                const chars = [...seg.text];
                chars.forEach(ch => flatSegChars.push({ ch, agents: seg.agents, norm: normalizeForMatch(ch) }));
                if (si < rl.segments.length - 1) {
                    const lastCh = chars[chars.length - 1] || '';
                    const nextCh = [...rl.segments[si + 1].text][0] || '';
                    if (/[a-zA-Z0-9]/.test(lastCh) && /[a-zA-Z0-9]/.test(nextCh)) {
                        flatSegChars.push({ ch: ' ', agents: seg.agents, norm: '' });
                    }
                }
            });

            let si = 0;
            const charTimings = [];
            for (const fc of flatSegChars) {
                if (!fc.norm) {
                    charTimings.push({ ...fc, timing: null });
                    continue;
                }
                let matchedItem = null;
                for (let k = 0; k <= 3 && si + k < slice.length; k++) {
                    if (slice[si + k].ch === fc.norm[0]) {
                        matchedItem = slice[si + k];
                        si = si + k + fc.norm.length;
                        break;
                    }
                }
                if (!matchedItem && si < slice.length) {
                    matchedItem = slice[si++];
                }
                charTimings.push({ ...fc, timing: matchedItem });
            }

            for (let i = 0; i < charTimings.length; i++) {
                if (charTimings[i].timing) continue;
                let prevEnd = lineStart;
                for (let j = i - 1; j >= 0; j--) {
                    if (charTimings[j].timing) { prevEnd = charTimings[j].timing.endTime; break; }
                }
                let nextStart = prevEnd;
                for (let j = i + 1; j < charTimings.length; j++) {
                    if (charTimings[j].timing) { nextStart = charTimings[j].timing.startTime; break; }
                }
                charTimings[i].timing = { startTime: prevEnd, endTime: Math.max(prevEnd, nextStart), sylId: -1 };
            }

            for (const ct of charTimings) {
                const agentKey = ct.agents.join(' ');
                const last = words[words.length - 1];
                if (!ct.norm && last && last.agentKey === agentKey) {
                    last.text += ct.ch;
                    last.endTime = Math.max(last.endTime, Math.round(ct.timing.endTime));
                    continue;
                }
                if (last && last.agentKey === agentKey && ct.timing.sylId >= 0 && last.sylId === ct.timing.sylId) {
                    last.text += ct.ch;
                    last.endTime = Math.max(last.endTime, Math.round(ct.timing.endTime));
                } else {
                    words.push({
                        text: ct.ch,
                        startTime: Math.round(ct.timing.startTime),
                        endTime: Math.round(ct.timing.endTime),
                        agentKey,
                        sylId: ct.timing.sylId,
                    });
                }
            }
        } else {
            const totalChars = Math.max(1, rl.segments.reduce((s, seg) => s + [...seg.text].length, 0));
            const dur = Math.max(500, lineEnd - lineStart);
            let acc = 0;
            for (const seg of rl.segments) {
                const len = [...seg.text].length;
                const s = Math.round(lineStart + (dur * acc) / totalChars);
                acc += len;
                const e = Math.round(lineStart + (dur * acc) / totalChars);
                words.push({
                    text: seg.text,
                    startTime: s,
                    endTime: Math.max(s + 50, e),
                    agentKey: seg.agents.join(' '),
                    sylId: -1,
                });
            }
        }

        for (let wi = 0; wi < words.length; wi++) {
            if (words[wi].endTime < words[wi].startTime) words[wi].endTime = words[wi].startTime;
            if (wi > 0 && words[wi].startTime < words[wi - 1].startTime) {
                words[wi].startTime = words[wi - 1].endTime;
                if (words[wi].endTime < words[wi].startTime) words[wi].endTime = words[wi].startTime;
            }
        }
        if (words.length > 0) {
            lineStart = words[0].startTime;
            lineEnd = Math.max(lineStart, words[words.length - 1].endTime);
        }

        const srcLine = matchedSrcLineIndices.length > 0 ? srcLines[matchedSrcLineIndices[0]] : null;
        const translation = matchByTime(allTrans, lineStart) || (srcLine && Math.abs(srcLine.startTime - lineStart) < 1500 ? srcLine.trans : '') || '';
        const spannedRoma = matchedSrcLineIndices
            .map(idx => srcLines[idx]?.roma || '')
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
        const roma = spannedRoma || matchByTime(allRoma, lineStart) || '';

        outputLines.push({
            id: `L${li + 1}`,
            startTime: lineStart,
            endTime: lineEnd,
            agentKey: words[0]?.agentKey || '',
            text: words.map(w => w.text).join(''),
            words,
            translation,
            roma,
            status,
        });
    }

    return {
        agents: roleData.agents,
        timingMode: timelineData.timingMode || 'Word',
        lines: outputLines,
    };
}

/**
 * 4. 序列化为标准 AMLL TTML XML
 */
export function buildTtmlXml({ meta, agents, lines, timingMode = 'Word' }) {
    const metaLines = [];
    for (const ag of agents || []) {
        metaLines.push(`      <ttm:agent type="person" xml:id="${escapeXml(ag.id)}"><ttm:name type="full">${escapeXml(ag.name)}</ttm:name></ttm:agent>`);
    }
    if (meta.title) metaLines.push(`      <amll:meta key="musicName" value="${escapeXml(meta.title)}" />`);
    if (meta.artist) metaLines.push(`      <amll:meta key="artists" value="${escapeXml(meta.artist)}" />`);
    if (meta.ncmMusicId) metaLines.push(`      <amll:meta key="ncmMusicId" value="${escapeXml(meta.ncmMusicId)}" />`);
    if (meta.qqMusicId) metaLines.push(`      <amll:meta key="qqMusicId" value="${escapeXml(meta.qqMusicId)}" />`);
    if (meta.translator) metaLines.push(`      <amll:meta key="translator" value="${escapeXml(meta.translator)}" />`);

    const totalDur = lines.length ? lines[lines.length - 1].endTime : 0;
    const pLines = lines.map((line, idx) => {
        const keyAttr = `itunes:key="L${idx + 1}"`;
        const agentAttr = line.agentKey ? ` ttm:agent="${escapeXml(line.agentKey)}"` : '';
        const parts = [];
        if (timingMode === 'Word' && line.words && line.words.length > 0) {
            for (const w of line.words) {
                const wAgent = w.agentKey && w.agentKey !== line.agentKey ? ` ttm:agent="${escapeXml(w.agentKey)}"` : '';
                parts.push(`<span begin="${formatTtmlTime(w.startTime)}" end="${formatTtmlTime(w.endTime)}"${wAgent}>${escapeXml(w.text)}</span>`);
            }
        } else {
            parts.push(escapeXml(line.text));
        }
        if (line.translation) {
            parts.push(`<span ttm:role="x-translation" xml:lang="zh-Hans">${escapeXml(line.translation)}</span>`);
        }
        if (line.roma) {
            parts.push(`<span ttm:role="x-roman" xml:lang="ja-Latn">${escapeXml(line.roma)}</span>`);
        }
        return `      <p begin="${formatTtmlTime(line.startTime)}" end="${formatTtmlTime(line.endTime)}" ${keyAttr}${agentAttr}>${parts.join('')}</p>`;
    });

    return [
        `<?xml version="1.0" encoding="UTF-8"?>`,
        `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" xmlns:amll="http://www.example.com/ns/amll" xml:lang="ja" itunes:timing="${timingMode}">`,
        `  <head>`,
        `    <metadata>`,
        ...metaLines,
        `    </metadata>`,
        `  </head>`,
        `  <body dur="${formatTtmlTime(totalDur)}">`,
        `    <div begin="${formatTtmlTime(lines[0]?.startTime || 0)}" end="${formatTtmlTime(totalDur)}">`,
        ...pLines,
        `    </div>`,
        `  </body>`,
        `</tt>`,
        '',
    ].join('\n');
}

export { PJSK_CHARACTERS, resolveCharacter, buildVocalColor };
