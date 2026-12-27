import { eachLine } from './text.js';

export const words = text => text
  .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
  .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
  .toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
export const capital = word => word.replace(/^./u, c => c.toUpperCase());
const joined = (separator, change = word => word) => eachLine(line => words(line).map(change).join(separator));

export default [
  { id: 'uppercase', about: 'ALL CAPITALS', run: text => text.toUpperCase() },
  { id: 'lowercase', about: 'no capitals', run: text => text.toLowerCase() },
  { id: 'title-case', about: 'Capital At The Start Of Each Word', run: text => text.toLowerCase().replace(/(?<![\p{N}\p{L}\p{M}'’])\p{L}/gu, capital) },
  { id: 'camel-case', about: 'camelCaseLikeThis', run: eachLine(line => words(line).map((word, i) => i ? capital(word) : word).join('')) },
  { id: 'pascal-case', about: 'PascalCaseLikeThis', run: joined('', capital) },
  { id: 'snake-case', about: 'snake_case_like_this', run: joined('_') },
  { id: 'kebab-case', about: 'kebab-case-like-this', run: joined('-') },
];
