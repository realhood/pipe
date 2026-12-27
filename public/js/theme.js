// Dark unless the visitor chose light. Loaded before the page is drawn, so the wrong theme never flashes.
const root = document.documentElement;

function readTheme() {
  try { return localStorage.getItem('theme'); } catch { return null; } // storage can be blocked
}

function setTheme(theme) {
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#fbfcfe' : '#0b0d12';
}

setTheme(readTheme() === 'light' ? 'light' : 'dark');

addEventListener('DOMContentLoaded', () => {
  const button = document.getElementById('theme');
  const label = () => {
    button.textContent = root.dataset.theme === 'light' ? 'Dark' : 'Light';
    button.title = `Switch to ${button.textContent.toLowerCase()} mode`;
  };
  label();
  button.addEventListener('click', () => {
    setTheme(root.dataset.theme === 'light' ? 'dark' : 'light');
    label();
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* the choice lasts until the page closes */ }
  });
});
