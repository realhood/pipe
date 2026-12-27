const extract = (pattern, what) => text => {
  const found = [...new Set(text.match(pattern))];
  if (!found.length) throw new Error(`No ${what} found.`);
  return found.join('\n');
};

const LINK = /https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]}]/g;
const TRACKING = /^(utm_\w+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|igshid|mc_eid|mc_cid|_hsenc|_hsmi)$/i;
const cleanLinks = text => text.replace(LINK, link => {
  if (!URL.canParse(link)) return link;
  const url = new URL(link);
  const tracking = [...url.searchParams.keys()].filter(key => TRACKING.test(key));
  tracking.forEach(key => url.searchParams.delete(key));
  return tracking.length ? url.href : link;
});

const HIDDEN = /[\u00a0\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
const showHidden = text => text.replace(HIDDEN, c =>
  `[U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}]`);

export default [
  { id: 'extract-links', about: 'List every web link in the text', run: extract(LINK, 'links') },
  { id: 'extract-emails', about: 'List every email address in the text', run: extract(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, 'email addresses') },
  { id: 'clean-links', about: 'Remove tracking such as utm_source and fbclid from links', run: cleanLinks, looks: /[?&](utm_|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|igshid|mc_|_hs)/i },
  { id: 'show-hidden', about: 'Reveal invisible characters', run: showHidden },
];
