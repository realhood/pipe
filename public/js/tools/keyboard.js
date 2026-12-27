// The Persian standard layout (ISIRI 9147), used by Windows, Linux and macOS, against a US keyboard.
// Each pair of lines is one row of keys: without Shift, then with it.
const ROWS = [
  ['`1234567890', '\u200d۱۲۳۴۵۶۷۸۹۰'],
  ['@#$%^&~()', '٬٫﷼٪×،÷)('],
  ["qwertyuiop[]", 'ضصثقفغعهخحجچ'],
  ['QWERTYUIOP{}', '\u0652\u064c\u064d\u064b\u064f\u0650\u064e\u0651][}{'],
  ["asdfghjkl;'", 'شسیبلاتنمکگ'],
  ['ASDFGHJKL"', 'ؤئيإأآة»«؛'],
  ['zxcvbnm,', 'ظطزرذدپو'],
  ['ZXCVBNM<>?', 'ك\u0653ژ\u0670\u200c\u0654ء><؟'],
  ['_', 'ـ'],
];

const pairs = ROWS.flatMap(([english, persian]) => [...english].map((key, i) => [key, [...persian][i]]));
const swap = entries => {
  const map = new Map(entries);
  return text => Array.from(text, c => map.get(c) ?? c).join('');
};

export const englishKeysToPersian = swap(pairs);
export const persianKeysToEnglish = swap(pairs.map(([english, persian]) => [persian, english]));
