// 八种祈愿主题：现代纸马/甲马式题名、下场句、英文小字与两侧短句（传统脚本）
(function () {
  'use strict';

const THEMES = [
  {
    id: 'pingan',
    label: '平安',
    title: '平安神',
    bottom: '出入平安',
    en: 'SAFE PASSAGE',
    pattern: 'clouds',
    sealChar: '安',
    left: '一念所至',
    right: '百事咸宁',
    wish: '出入平安，所行皆坦途。',
  },
  {
    id: 'kangning',
    label: '康宁',
    title: '康宁神',
    bottom: '身心康泰',
    en: 'BE WELL',
    pattern: 'waves',
    sealChar: '康',
    left: '身心康泰',
    right: '福寿绵长',
    wish: '身心康泰，四时皆安。',
  },
  {
    id: 'wenchang',
    label: '求学',
    title: '学业神',
    bottom: '学业有成',
    en: 'PASS EVERY EXAM',
    pattern: 'lattice',
    sealChar: '文',
    left: '文昌照临',
    right: '笔墨通神',
    wish: '心有所向，下笔有神。',
  },
  {
    id: 'caiyuan',
    label: '财运',
    title: '财运神',
    bottom: '财源广进',
    en: 'FORTUNE FOUND',
    pattern: 'coins',
    sealChar: '财',
    left: '财源广进',
    right: '利市三倍',
    wish: '财源广进，日用常足。',
  },
  {
    id: 'liangyuan',
    label: '爱情',
    title: '爱情神',
    bottom: '良缘天成',
    en: 'LOVE WILL FIND YOU',
    pattern: 'flowers',
    sealChar: '缘',
    left: '良缘天成',
    right: '琴瑟和鸣',
    wish: '良缘天成，同心相照。',
  },
  {
    id: 'yuanxing',
    label: '远行',
    title: '远行神',
    bottom: '行路无忧',
    en: 'GO IN PEACE',
    pattern: 'waves',
    sealChar: '行',
    left: '行路无忧',
    right: '四方平安',
    wish: '行路无忧，四方皆安。',
  },
  {
    id: 'jiazha',
    label: '家宅',
    title: '家宅神',
    bottom: '家宅安宁',
    en: 'HOME IS SAFE',
    pattern: 'lattice',
    sealChar: '家',
    left: '家宅安宁',
    right: '门庭吉庆',
    wish: '家宅安宁，门庭吉庆。',
  },
  {
    id: 'liuchu',
    label: '六畜',
    title: '六畜神',
    bottom: '六畜兴旺',
    en: 'ALL CREATURES THRIVE',
    pattern: 'grain',
    sealChar: '畜',
    left: '六畜兴旺',
    right: '五谷丰登',
    wish: '六畜兴旺，五谷丰登。',
  },
];

function findTheme(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

  window.THEMES = THEMES;
  window.findTheme = findTheme;
})();
