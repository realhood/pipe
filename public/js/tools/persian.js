import { latinDigits } from './digits.js';

const fixLetters = text => text.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
const persianDigits = text => latinDigits(text).replace(/\d/g, d => String.fromCharCode(0x6f0 + Number(d)));

export default [
  { id: 'fix-persian-letters', about: 'Replace Arabic ي and ك with Persian ی and ک', run: fixLetters, looks: /[يىك]/ },
  { id: 'digits-to-persian', about: '123 to ۱۲۳', run: persianDigits },
  { id: 'digits-to-latin', about: 'Persian or Arabic digits to 123', run: latinDigits },
];
