// Lets the visitor drag the items of a list into another order, with a mouse, pen or finger.
// The dragged item never leaves the page: the others move around it, so touch keeps working.

const START = 5; // pixels before a press counts as a drag

export function makeReorderable(list, handleSelector, onMove) {
  list.addEventListener('pointerdown', down => {
    const item = down.target.closest(handleSelector)?.closest('li');
    if (!item || down.button !== 0) return;
    let dragging = false;
    let grab;

    const follow = event => {
      item.style.transform = '';
      const box = item.getBoundingClientRect();
      item.style.transform = `translate(${event.clientX - grab.x - box.left}px, ${event.clientY - grab.y - box.top}px)`;
    };

    const move = event => {
      if (event.pointerId !== down.pointerId) return;
      if (!dragging) {
        if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) < START) return;
        dragging = true;
        const box = item.getBoundingClientRect();
        grab = { x: down.clientX - box.left, y: down.clientY - box.top };
        item.classList.add('dragging');
      }
      const items = [...list.children];
      const from = items.indexOf(item);
      const to = items.findIndex(other => {
        if (other === item) return false;
        const box = other.getBoundingClientRect();
        // Past the middle of the other item, so that two of different widths do not flicker.
        const middle = box.left + box.width / 2;
        const passed = items.indexOf(other) > from ? event.clientX > middle : event.clientX < middle;
        return event.clientY >= box.top && event.clientY <= box.bottom && event.clientX >= box.left && event.clientX <= box.right && passed;
      });
      if (to >= 0) {
        if (to > from) item.before(...items.slice(from + 1, to + 1));
        else item.after(...items.slice(to, from));
        onMove(from, to);
      }
      follow(event);
    };

    const stop = event => {
      if (event.pointerId !== down.pointerId) return;
      item.classList.remove('dragging');
      item.style.transform = '';
      for (const [type, listener] of listeners) document.removeEventListener(type, listener);
    };

    const listeners = [['pointermove', move], ['pointerup', stop], ['pointercancel', stop]];
    for (const [type, listener] of listeners) document.addEventListener(type, listener);
  });

  // The same with the arrow keys, for people who do not use a pointer.
  list.addEventListener('keydown', event => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const handle = event.target.closest(handleSelector);
    if (!step || !handle) return;
    const item = handle.closest('li');
    const from = [...list.children].indexOf(item);
    const other = list.children[from + step];
    if (!other) return;
    event.preventDefault();
    if (step > 0) item.before(other);
    else item.after(other);
    onMove(from, from + step);
  });
}
