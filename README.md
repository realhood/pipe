<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.gif">
    <img src="docs/logo-light.gif" alt="Pipe" width="390">
  </picture>
</h1>

96 small tools that encode, convert, check and clean text, and that you can join:

```
text | base64-decode | json-format
```

**Use it at [pipe.aleyas.in](https://pipe.aleyas.in).**

Everything runs in the browser. No text is uploaded, and the page's Content Security Policy blocks its scripts from connecting to any server.

- **Chain tools.** Each one works on the result of the one before.
- **Change the order.** Drag a step, or use the arrow keys, and the result follows at once.
- **Set it up your way.** Find and replace, regex, split, join and filter have settings, and a regex that never ends is stopped.
- **Compare two texts.** Both go through your steps first, so you can sort the keys of two JSON files and then see what differs.
- **Save your steps.** Give them a name, and they wait among the tools in your browser.
- **Large files.** Open or drop files of up to 500 MB. See [the measurements](#large-files).
- **Works without internet.** Open the page once and it opens offline too. You can also install it as an app.
- **Know what happened.** Each step says what it removed or assumed, and errors say where the mistake is.
- **Share the steps.** The link holds the steps and their settings, never the text in the boxes.
- **Get suggestions.** Paste a JWT, Base64, JSON or a link with tracking, and the page offers the tool for it.
- **See it flow.** The pipe between the boxes carries the characters of your text and shows them change at each step.
- **Safer prompts.** Hide keys, passwords and phone numbers before you paste text into a chatbot, and pull the JSON or code out of its reply.
- **YAML, TOML and XML.** Convert to and from JSON, tidy them, and see where a mistake is.
- **Code.** Turn sample JSON into TypeScript or JSON Schema, a curl command into `fetch`, and a cron time into words.
- **Persian text.** Fix text typed with the wrong keyboard, convert dates between the Gregorian and Persian calendars, and write numbers in words.

## Large files

The tools run in a worker, so the page stays usable while they work, and there is a Stop button. The boxes show the first 200,000 characters. The tools, Copy and Download always use the complete text, down to its line breaks.

Measured in Chrome on a Mac with 24 GB of memory, from dropping the file to seeing the result:

| Tool | File | Time |
| --- | --- | --- |
| `json-to-csv` | 5 MB | 0.8 s |
| `uppercase` | 194 MB | 2 s |
| `json-format` | 200 MB | 10 s |
| `csv-to-json` | 200 MB | 9 s |
| `xml-format` | 150 MB | 8 s |
| `yaml-to-json` | 60 MB | 11 s |
| `sha-256` | 400 MB | 5 s |

A browser cannot hold a text above about 530 million characters, so a tool that makes its text much longer reaches that limit sooner and says so. Computers and phones with less memory manage less.

## Run it

There is nothing to install or build. You need Python 3 for the local server and Node 24 or newer for the tests.

```bash
npm start   # http://localhost:8799
npm test
```

## Add a tool

1. Add an entry to the file for its group in `public/js/tools/`:

   ```js
   { id: 'uppercase', about: 'ALL CAPITALS', run: text => text.toUpperCase() }
   ```

2. Run `npm run offline-files`, so the page also has it without internet.
3. Add its test to `test/every-tool.test.js`. The tests fail if a tool has none.

The page, the search and the links pick it up on their own. `public/js/tools/index.js` explains the fields.

## Code

| Path | What it does |
| --- | --- |
| `public/js/tools/` | The tools, one file per group |
| `public/js/vendor/` | The [yaml](https://github.com/eemeli/yaml) and [smol-toml](https://github.com/squirrelchat/smol-toml) libraries, packed and loaded only when needed |
| `public/js/pipeline.js` | Runs steps, suggests and searches |
| `public/js/steps.js` | What a step is, and how links store it |
| `public/js/diff.js` | Finds the differences between two texts |
| `public/js/compare.js` | Shows those differences |
| `public/js/settings.js` | Draws the fields of steps with settings |
| `public/js/regex-worker.js` | Runs a regex apart from the page, so it can be stopped |
| `public/js/app.js` | Connects the page to the pipeline |
| `public/js/job.js` | What runs in the worker: steps, counts, comparing |
| `public/js/runner.js` | Starts and stops that worker |
| `public/js/text-box.js` | A box that holds more text than it shows |
| `public/js/files.js` | Opens and saves files |
| `public/js/pipe.js` | Draws the live pipe between the boxes |
| `public/js/logo.js` | The logo, one pipe that carries your text |
| `public/js/reorder.js` | Lets you drag steps into another order |
| `public/js/saved.js` | Keeps the steps you save |
| `public/sw.js` | Opens the page without internet |
| `public/js/recent.js` | Remembers the last tools you used |
| `public/js/theme.js` | Dark by default, light on request |
| `test/` | Tests for the tools and the pipeline |

## License

[MIT](LICENSE)
