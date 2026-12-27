import { latinDigits } from './digits.js';
import { englishKeysToPersian, persianKeysToEnglish } from './keyboard.js';
import { readWhole } from './numbers.js';
import { eachLine } from './text.js';

const fixLetters = text => text.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
const persianDigits = text => latinDigits(text).replace(/\d/g, d => String.fromCharCode(0x6f0 + Number(d)));

const ONES = ' یک دو سه چهار پنج شش هفت هشت نه ده یازده دوازده سیزده چهارده پانزده شانزده هفده هجده نوزده'.split(' ');
const TENS = '  بیست سی چهل پنجاه شصت هفتاد هشتاد نود'.split(' ');
const HUNDREDS = ' صد دویست سیصد چهارصد پانصد ششصد هفتصد هشتصد نهصد'.split(' ');
const SCALES = ['', ' هزار', ' میلیون', ' میلیارد', ' تریلیون'];

function groupToWords(number) {
  const rest = number % 100;
  const small = rest < 20 ? [ONES[rest]] : [TENS[Math.floor(rest / 10)], ONES[rest % 10]];
  return [HUNDREDS[Math.floor(number / 100)], ...small].filter(Boolean).join(' و ');
}

function numberToWords(line) {
  if (!line.trim()) return line;
  const { sign, digits } = readWhole(line);
  const number = digits.replace(/^0+/, '');
  if (!number) return 'صفر';
  if (number.length > SCALES.length * 3) throw new Error(`This works up to 15 digits, but the number has ${number.length}.`);
  const groups = number.match(/\d{1,3}(?=(\d{3})*$)/g).map(Number);
  const words = groups.map((group, i) => {
    const scale = groups.length - 1 - i;
    if (!group) return '';
    return group === 1 && scale === 1 ? 'هزار' : groupToWords(group) + SCALES[scale];
  });
  return (sign && 'منفی ') + words.filter(Boolean).join(' و ');
}

export default [
  { id: 'keyboard-to-persian', about: 'Typed Persian with the English keyboard on: sghl to سلام', run: englishKeysToPersian, tell: text => /[a-z]/i.test(text) ? '' : 'There are no English letters here. Did you mean keyboard-to-english?' },
  { id: 'keyboard-to-english', about: 'Typed English with the Persian keyboard on: اثممخ to hello', run: persianKeysToEnglish, tell: text => /[\u0621-\u06cc]/.test(text) ? '' : 'There are no Persian letters here. Did you mean keyboard-to-persian?' },
  { id: 'fix-persian-letters', about: 'Replace Arabic ي and ك with Persian ی and ک', run: fixLetters, looks: /[يىك]/ },
  { id: 'number-to-words', about: '123 to صد و بیست و سه', run: eachLine(numberToWords) },
  { id: 'digits-to-persian', about: '123 to ۱۲۳', run: persianDigits },
  { id: 'digits-to-latin', about: 'Persian or Arabic digits to 123', run: latinDigits },
];
