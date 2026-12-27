/**
 * PJSK 26 角色与 6 团体主题色内置配置库
 * 供 player.js、index.html 与 converter.html 共用
 */

export const DEFAULT_THEME_COLOR = '#33ccbb';

/**
 * 6 个团体简称、名称与官方主题色
 */
export const PJSK_UNITS = {
    vs:  { code: 'vs',  label: 'VS',  name: 'VIRTUAL SINGER',      color: '#33ccbb', rgb: '51, 204, 187',  bg: '#0f1a1b' },
    ln:  { code: 'ln',  label: 'LN',  name: 'Leo/need',            color: '#4455dd', rgb: '68, 85, 221',   bg: '#101222' },
    mmj: { code: 'mmj', label: 'MMJ', name: 'MORE MORE JUMP!',     color: '#88dd44', rgb: '136, 221, 68',  bg: '#131c10' },
    vbs: { code: 'vbs', label: 'VBS', name: 'Vivid BAD SQUAD',     color: '#ee1166', rgb: '238, 17, 102',  bg: '#1f1017' },
    ws:  { code: 'ws',  label: 'WS',  name: 'Wonderlands×Showtime', color: '#ff9900', rgb: '255, 153, 0',  bg: '#1f180e' },
    '25': { code: '25', label: '25',  name: '25時、ナイトコードで。', color: '#884499', rgb: '136, 68, 153', bg: '#1a1220' },
};

export function resolveUnitTheme(unitCode) {
    const key = String(unitCode || '').trim().toLowerCase();
    return PJSK_UNITS[key] || PJSK_UNITS.vs;
}

/**
 * 全部 26 名角色 + 初音未来 5 个团体世界变体
 * avatar 路径相对于站点根目录
 */
export const PJSK_CHARACTERS = [
    // Leo/need
    {
        id: 'ichika',
        canonical: '星乃一歌',
        color: '#33aaee',
        avatar: 'chara_icons/chr_ts_1.png',
        aliases: ['星乃一歌', 'Hoshino Ichika', 'Ichika Hoshino', 'Ichika', '一歌'],
    },
    {
        id: 'saki',
        canonical: '天马咲希',
        color: '#ffdd44',
        avatar: 'chara_icons/chr_ts_2.png',
        aliases: ['天马咲希', '天馬咲希', 'Tenma Saki', 'Saki Tenma', 'Saki', '咲希'],
    },
    {
        id: 'honami',
        canonical: '望月穗波',
        color: '#ee6666',
        avatar: 'chara_icons/chr_ts_3.png',
        aliases: ['望月穗波', '望月穂波', 'Mochizuki Honami', 'Honami Mochizuki', 'Honami', '穗波', '穂波'],
    },
    {
        id: 'shiho',
        canonical: '日野森志步',
        color: '#bbdd22',
        avatar: 'chara_icons/chr_ts_4.png',
        aliases: ['日野森志步', '日野森志歩', 'Hinomori Shiho', 'Shiho Hinomori', 'Shiho', '志步', '志歩'],
    },
    // MORE MORE JUMP!
    {
        id: 'minori',
        canonical: '花里实乃理',
        color: '#ffccaa',
        avatar: 'chara_icons/chr_ts_5.png',
        aliases: ['花里实乃理', '花里みのり', 'Hanasato Minori', 'Minori Hanasato', 'Minori', '实乃理', 'みのり'],
    },
    {
        id: 'haruka',
        canonical: '桐谷遥',
        color: '#99ccff',
        avatar: 'chara_icons/chr_ts_6.png',
        aliases: ['桐谷遥', 'Kiritani Haruka', 'Haruka Kiritani', 'Haruka', '遥'],
    },
    {
        id: 'airi',
        canonical: '桃井爱莉',
        color: '#ffaacc',
        avatar: 'chara_icons/chr_ts_7.png',
        aliases: ['桃井爱莉', '桃井愛莉', 'Momoi Airi', 'Airi Momoi', 'Airi', '爱莉', '愛莉'],
    },
    {
        id: 'shizuku',
        canonical: '日野森雫',
        color: '#99eedd',
        avatar: 'chara_icons/chr_ts_8.png',
        aliases: ['日野森雫', 'Hinomori Shizuku', 'Shizuku Hinomori', 'Shizuku', '雫'],
    },
    // Vivid BAD SQUAD
    {
        id: 'kohane',
        canonical: '小豆泽心羽',
        color: '#ff6699',
        avatar: 'chara_icons/chr_ts_9.png',
        aliases: ['小豆泽心羽', '小豆沢こはね', 'Azusawa Kohane', 'Kohane Azusawa', 'Kohane', '心羽', 'こはね'],
    },
    {
        id: 'an',
        canonical: '白石杏',
        color: '#00bbdd',
        avatar: 'chara_icons/chr_ts_10.png',
        aliases: ['白石杏', 'Shiraishi An', 'An Shiraishi', 'An', '杏'],
    },
    {
        id: 'akito',
        canonical: '东云彰人',
        color: '#ff7722',
        avatar: 'chara_icons/chr_ts_11.png',
        aliases: ['东云彰人', '東雲彰人', 'Shinonome Akito', 'Akito Shinonome', 'Akito', '彰人'],
    },
    {
        id: 'toya',
        canonical: '青柳冬弥',
        color: '#0077dd',
        avatar: 'chara_icons/chr_ts_12.png',
        aliases: ['青柳冬弥', 'Aoyagi Toya', 'Toya Aoyagi', 'Aoyagi Touya', 'Touya Aoyagi', 'Toya', 'Touya', '冬弥'],
    },
    // Wonderlands×Showtime
    {
        id: 'tsukasa',
        canonical: '天马司',
        color: '#ffbb00',
        avatar: 'chara_icons/chr_ts_13.png',
        aliases: ['天马司', '天馬司', 'Tenma Tsukasa', 'Tsukasa Tenma', 'Tsukasa', '司'],
    },
    {
        id: 'emu',
        canonical: '凤笑梦',
        color: '#ff66bb',
        avatar: 'chara_icons/chr_ts_14.png',
        aliases: ['凤笑梦', '鳳えむ', 'Otori Emu', 'Emu Otori', 'Ootori Emu', 'Emu', '笑梦', 'えむ'],
    },
    {
        id: 'nene',
        canonical: '草薙宁宁',
        color: '#33dd99',
        avatar: 'chara_icons/chr_ts_15.png',
        aliases: ['草薙宁宁', '草薙寧々', 'Kusanagi Nene', 'Nene Kusanagi', 'Nene', '宁宁', '寧々'],
    },
    {
        id: 'rui',
        canonical: '神代类',
        color: '#bb88ee',
        avatar: 'chara_icons/chr_ts_16.png',
        aliases: ['神代类', '神代類', 'Kamishiro Rui', 'Rui Kamishiro', 'Rui', '类', '類'],
    },
    // 25時、ナイトコードで。
    {
        id: 'kanade',
        canonical: '宵崎奏',
        color: '#bb6688',
        avatar: 'chara_icons/chr_ts_17.png',
        aliases: ['宵崎奏', 'Yoisaki Kanade', 'Kanade Yoisaki', 'Kanade', '奏'],
    },
    {
        id: 'mafuyu',
        canonical: '朝比奈真冬',
        color: '#8888cc',
        avatar: 'chara_icons/chr_ts_18.png',
        aliases: ['朝比奈真冬', '朝比奈まふゆ', 'Asahina Mafuyu', 'Mafuyu Asahina', 'Mafuyu', '真冬', 'まふゆ'],
    },
    {
        id: 'ena',
        canonical: '东云绘名',
        color: '#ccaa88',
        avatar: 'chara_icons/chr_ts_19.png',
        aliases: ['东云绘名', '東雲絵名', 'Shinonome Ena', 'Ena Shinonome', 'Ena', '绘名', '絵名'],
    },
    {
        id: 'mizuki',
        canonical: '晓山瑞希',
        color: '#ddaacc',
        avatar: 'chara_icons/chr_ts_20.png',
        aliases: ['晓山瑞希', '暁山瑞希', 'Akiyama Mizuki', 'Mizuki Akiyama', 'Mizuki', '瑞希'],
    },
    // VIRTUAL SINGER (初音未来多世界变体优先匹配带括号简称的)
    {
        id: 'miku_ln',
        canonical: '初音未来(ln)',
        color: '#33ccbb',
        avatar: 'chara_icons/chr_ts_21_2.png',
        aliases: ['初音未来(ln)', '初音ミク(ln)', '初音未来(L/n)', '初音ミク(L/n)', '初音未来(教室)', 'Hatsune Miku (L/n)', 'Miku (L/n)'],
    },
    {
        id: 'miku_mmj',
        canonical: '初音未来(mmj)',
        color: '#33ccbb',
        avatar: 'chara_icons/chr_ts_21_3.png',
        aliases: ['初音未来(mmj)', '初音ミク(mmj)', '初音未来(MMJ)', '初音ミク(MMJ)', '初音未来(舞台)', 'Hatsune Miku (MMJ)', 'Miku (MMJ)'],
    },
    {
        id: 'miku_vbs',
        canonical: '初音未来(vbs)',
        color: '#33ccbb',
        avatar: 'chara_icons/chr_ts_21_4.png',
        aliases: ['初音未来(vbs)', '初音ミク(vbs)', '初音未来(VBS)', '初音ミク(VBS)', '初音未来(街头)', 'Hatsune Miku (VBS)', 'Miku (VBS)'],
    },
    {
        id: 'miku_ws',
        canonical: '初音未来(ws)',
        color: '#33ccbb',
        avatar: 'chara_icons/chr_ts_21_5.png',
        aliases: ['初音未来(ws)', '初音ミク(ws)', '初音未来(WxS)', '初音ミク(WxS)', '初音未来(奇幻)', 'Hatsune Miku (WxS)', 'Miku (WxS)'],
    },
    {
        id: 'miku_25',
        canonical: '初音未来(25)',
        color: '#33ccbb',
        avatar: 'chara_icons/chr_ts_21_6.png',
        aliases: [
            '初音未来(25)', '初音ミク(25)',
            '初音未来(25时)', '初音未来(25時)', '初音ミク(25時)', '初音ミク(25时)',
            '初音未来(无人)', '初音未来(N25)', 'Hatsune Miku (N25)', 'Miku (N25)',
            'Hatsune Miku (25-ji)', 'Miku (25-ji)',
        ],
    },
    {
        id: 'miku',
        canonical: '初音未来',
        color: '#33ccbb',
        avatar: 'chara_icons/chr_ts_21.png',
        aliases: ['初音未来', '初音ミク', '初音未来(vs)', '初音ミク(vs)', '初音未来(原版)', 'Hatsune Miku', 'Miku Hatsune', 'Miku'],
    },
    {
        id: 'rin',
        canonical: '镜音铃',
        color: '#ffcc11',
        avatar: 'chara_icons/chr_ts_22.png',
        aliases: ['镜音铃', '鏡音リン', '镜音琳', 'Kagamine Rin', 'Rin Kagamine', 'Rin'],
    },
    {
        id: 'len',
        canonical: '镜音连',
        color: '#ffee11',
        avatar: 'chara_icons/chr_ts_23.png',
        aliases: ['镜音连', '鏡音レン', 'Kagamine Len', 'Len Kagamine', 'Len'],
    },
    {
        id: 'luka',
        canonical: '巡音流歌',
        color: '#ffbbcc',
        avatar: 'chara_icons/chr_ts_24.png',
        aliases: ['巡音流歌', '巡音ルカ', 'Megurine Luka', 'Luka Megurine', 'Luka'],
    },
    {
        id: 'meiko',
        canonical: 'MEIKO',
        color: '#dd4444',
        avatar: 'chara_icons/chr_ts_25.png',
        aliases: ['MEIKO', 'Meiko', 'meiko'],
    },
    {
        id: 'kaito',
        canonical: 'KAITO',
        color: '#3366cc',
        avatar: 'chara_icons/chr_ts_26.png',
        aliases: ['KAITO', 'Kaito', 'kaito'],
    },
];

// 构建标准化别名查找表
const aliasIndex = new Map();
const colorIndex = new Map();

function normalizeKey(str) {
    return String(str || '')
        .trim()
        .replace(/（/g, '(')
        .replace(/）/g, ')')
        .replace(/\s+/g, ' ')
        .toLowerCase();
}

for (const ch of PJSK_CHARACTERS) {
    aliasIndex.set(normalizeKey(ch.id), ch);
    aliasIndex.set(normalizeKey(ch.canonical), ch);
    for (const a of ch.aliases) {
        aliasIndex.set(normalizeKey(a), ch);
    }
    // 颜色反查仅用于非变体角色（用于解析 Sekaipedia 仅提供颜色的场景）
    if (!ch.id.startsWith('miku_')) {
        colorIndex.set(ch.color.toLowerCase(), ch);
    }
}

/**
 * 按名称（支持中文、日文、英文及括号后缀）查找角色配置
 * @param {string} name
 * @returns {{ id: string, canonical: string, color: string, avatar: string } | null}
 */
export function resolveCharacter(name) {
    if (!name) return null;
    const key = normalizeKey(name);
    if (aliasIndex.has(key)) return aliasIndex.get(key);

    // 去除未识别的括号后缀再回退匹配（如 "镜音铃(世界计划)" -> "镜音铃"）
    const stripped = normalizeKey(name.replace(/[（(][^）)]*[）)]\s*$/, ''));
    if (stripped && aliasIndex.has(stripped)) return aliasIndex.get(stripped);

    return null;
}

/**
 * 按十六进制颜色反查最接近的角色（用于 Sekaipedia HTML 颜色解析）
 * @param {string} hex
 */
export function resolveCharacterByColor(hex) {
    if (!hex) return null;
    let norm = hex.trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(norm)) {
        norm = '#' + norm[1] + norm[1] + norm[2] + norm[2] + norm[3] + norm[3];
    }
    if (colorIndex.has(norm)) return colorIndex.get(norm);
    return null;
}

/**
 * 根据参与角色的颜色列表生成最终 CSS 颜色或垂直渐变
 * 无论 2 人还是 5~6 人同唱，一律按角色代表色生成 180deg 多色垂直渐变
 * @param {string[]} colors
 * @param {string} fallbackColor
 * @returns {{ color: string, isGradient: boolean }}
 */
export function buildVocalColor(colors, fallbackColor = DEFAULT_THEME_COLOR) {
    const valid = (colors || []).filter(Boolean);
    if (valid.length === 0) {
        return { color: fallbackColor, isGradient: false };
    }
    if (valid.length === 1) {
        return {
            color: valid[0],
            isGradient: valid[0].startsWith('linear-gradient'),
        };
    }
    return {
        color: `linear-gradient(180deg, ${valid.join(', ')})`,
        isGradient: true,
    };
}
