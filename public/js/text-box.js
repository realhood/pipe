// A text area that can hold much more text than it shows. Browsers get slow when a text area has
// several hundred thousand characters, so it shows the beginning and keeps the rest here, unchanged.


export const SHOWN = 200_000; // characters

export function createTextBox(area, info, onInput) {
  const alwaysReadOnly = area.readOnly;
  let text = '';
  let name;

  // A large text cannot be edited here, so it needs a way out.
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Remove';
  remove.addEventListener('click', () => {
    box.set('');
    onInput();
    area.focus();
  });

  function beginning() {
    // Never cut an emoji in half.
    const end = /[\ud800-\udbff]/.test(text[SHOWN - 1]) ? SHOWN - 1 : SHOWN;
    return text.slice(0, end);
  }

  const box = {
    get text() { return text; },
    get name() { return name; },
    get isLarge() { return text.length > SHOWN; },
    // Text areas change Windows line breaks, so the exact text stays here until the visitor edits it.
    set(newText, newName) {
      text = newText;
      name = newName;
      area.value = box.isLarge ? beginning() : text;
      area.readOnly = alwaysReadOnly || box.isLarge;
      area.scrollTop = 0;
      info.textContent = box.isLarge ? alwaysReadOnly ? 'Only the start is shown.' : `Only the start of ${text.length.toLocaleString('en')} characters is shown.` : '';
      if (box.isLarge && !alwaysReadOnly) info.append(' ', remove);
      info.hidden = !box.isLarge;
    },
  };

  area.addEventListener('input', () => {
    if (box.isLarge) return;
    text = area.value;
    name = undefined;
    // Several smaller pieces can also add up to a large text.
    if (box.isLarge) box.set(text);
    onInput();
  });

  // A large paste goes straight into memory, before the text area can choke on it.
  area.addEventListener('paste', event => {
    const pasted = event.clipboardData?.getData('text/plain') ?? '';
    if (area.readOnly && !box.isLarge) return;
    if (pasted.length <= SHOWN && !box.isLarge) return;
    event.preventDefault();
    box.set(box.isLarge ? pasted : area.value.slice(0, area.selectionStart) + pasted + area.value.slice(area.selectionEnd));
    onInput();
  });

  return box;
}
