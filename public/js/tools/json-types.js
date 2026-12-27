// Works out types from sample JSON. It only knows what the sample shows.

import { capital, words } from './case.js';
import { isObject, parseJson } from './json.js';

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (isObject(value)) return 'object';
  if (typeof value === 'string' || typeof value === 'boolean') return typeof value;
  return /^-?\d+$/.test(JSON.stringify(value)) ? 'integer' : 'number';
}

// Merges all samples of one place in the JSON into a single shape.
function shapeOf(samples) {
  const types = new Set(samples.map(typeOf));
  if (types.has('number')) types.delete('integer');
  const objects = samples.filter(value => typeOf(value) === 'object');
  const names = [...new Set(objects.flatMap(Object.keys))];
  return {
    types: [...types],
    fields: names.map(name => {
      const holders = objects.filter(object => Object.hasOwn(object, name));
      return { name, required: holders.length === objects.length, shape: shapeOf(holders.map(object => object[name])) };
    }),
    items: types.has('array') ? shapeOf(samples.filter(Array.isArray).flat()) : undefined,
  };
}

function toSchema({ types, fields, items }) {
  if (!types.length) return {};
  const schema = { type: types.length === 1 ? types[0] : types };
  if (types.includes('object')) {
    schema.properties = Object.fromEntries(fields.map(field => [field.name, toSchema(field.shape)]));
    schema.required = fields.filter(field => field.required).map(field => field.name);
  }
  if (items) schema.items = toSchema(items);
  return schema;
}

export const jsonToSchema = text => JSON.stringify({
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  ...toSchema(shapeOf([parseJson(text)])),
}, null, 2);

export function jsonToTypescript(text) {
  const used = new Set(['Record']);
  const declarations = [];

  function uniqueName(key) {
    const base = words(key).map(capital).join('').replace(/^(?=\P{L}|$)/u, 'Type');
    let name = base;
    for (let i = 2; used.has(name); i++) name = base + i;
    used.add(name);
    return name;
  }

  function typeFor({ types, fields, items }, key) {
    if (!types.length) return 'unknown';
    return types.map(type => {
      if (type === 'integer') return 'number';
      if (type === 'array') {
        const item = typeFor(items, `${key} item`);
        return item.includes(' | ') ? `(${item})[]` : `${item}[]`;
      }
      if (type !== 'object') return type;
      if (!fields.length) return 'Record<string, unknown>';
      const name = uniqueName(key);
      const place = declarations.push('') - 1; // keeps parents above their children
      const lines = fields.map(field => {
        const property = /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(field.name) ? field.name : JSON.stringify(field.name);
        return `  ${property}${field.required ? '' : '?'}: ${typeFor(field.shape, field.name)};`;
      });
      declarations[place] = `export interface ${name} {\n${lines.join('\n')}\n}`;
      return name;
    }).join(' | ');
  }

  const shape = shapeOf([parseJson(text)]);
  if (shape.types[0] === 'object' && shape.fields.length) typeFor(shape, 'root');
  else {
    used.add('Root');
    declarations.push(`export type Root = ${typeFor(shape, 'root')};`);
  }
  return declarations.join('\n\n');
}
