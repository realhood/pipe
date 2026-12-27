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

function linkToJson(text) {
  const link = text.trim();
  if (!URL.canParse(link)) throw new Error('This needs one full link, like https://example.com/page?id=1.');
  const { protocol, username, password, hostname, port, pathname, searchParams, hash } = new URL(link);
  const query = Object.fromEntries([...new Set(searchParams.keys())].map(key => {
    const values = searchParams.getAll(key);
    return [key, values.length > 1 ? values : values[0]];
  }));
  return JSON.stringify({
    protocol: protocol.slice(0, -1),
    username: username || undefined,
    password: password || undefined,
    host: hostname,
    port: port || undefined,
    path: pathname,
    query,
    fragment: hash.slice(1) || undefined,
  }, null, 2);
}

export default [
  { id: 'extract-links', about: 'List every web link in the text', run: extract(LINK, 'links') },
  { id: 'extract-emails', about: 'List every email address in the text', run: extract(/(?<![\w.+-])[\w.+-]+@[\w-]+(\.[\w-]+)+/g, 'email addresses') },
  { id: 'clean-links', about: 'Remove tracking such as utm_source and fbclid from links', run: cleanLinks, looks: /[?&](utm_|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|igshid|mc_|_hs)/i },
  { id: 'link-to-json', about: 'Split a link into its parts', run: linkToJson, looks: /^\s*https?:\/\/\S+\?\S+\s*$/ },
];
