// JSON Schema subset used by the bundled schemas; unsupported keywords fail closed.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const schemaRoot = fileURLToPath(new URL('../schemas/', import.meta.url));
const supported = new Set(['$schema', '$id', 'title', 'description', 'type', 'properties',
  'required', 'additionalProperties', 'items', 'minItems', 'maxItems', 'uniqueItems',
  'minLength', 'maxLength', 'pattern', 'enum', 'const', 'minimum', 'maximum']);
export function checkSchema(value, schema, path = '$') {
  const errors = [];
  const fail = message => errors.push(`${path}: ${message}`);
  for (const key of Object.keys(schema)) if (!supported.has(key)) fail(`unsupported schema keyword ${key}`);
  if ('const' in schema && value !== schema.const) fail(`must equal ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) fail(`must be one of ${schema.enum.join(', ')}`);
  const types = { object: v => v !== null && typeof v === 'object' && !Array.isArray(v),
    array: Array.isArray, string: v => typeof v === 'string', boolean: v => typeof v === 'boolean',
    integer: Number.isInteger, number: v => typeof v === 'number' && Number.isFinite(v) };
  if (schema.type && (!types[schema.type] || !types[schema.type](value))) {
    fail(`expected ${schema.type}`); return errors;
  }
  if (schema.type === 'object') {
    for (const key of schema.required ?? []) if (!(key in value)) fail(`missing ${key}`);
    for (const [key, item] of Object.entries(value)) {
      const child = schema.properties?.[key];
      if (child) errors.push(...checkSchema(item, child, `${path}.${key}`));
      else if (schema.additionalProperties === false) fail(`unknown property ${key}`);
      else if (typeof schema.additionalProperties === 'object')
        errors.push(...checkSchema(item, schema.additionalProperties, `${path}.${key}`));
    }
  }
  if (Array.isArray(value)) {
    if (value.length < (schema.minItems ?? 0)) fail('too few items');
    if (value.length > (schema.maxItems ?? Infinity)) fail('too many items');
    if (schema.uniqueItems && new Set(value.map(v => JSON.stringify(v))).size !== value.length) fail('duplicate items');
    if (schema.items) value.forEach((v, i) => errors.push(...checkSchema(v, schema.items, `${path}[${i}]`)));
  }
  if (typeof value === 'string') {
    const length = [...value].length;
    if (length < (schema.minLength ?? 0)) fail('string too short');
    if (length > (schema.maxLength ?? Infinity)) fail('string too long');
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) fail(`does not match ${schema.pattern}`);
  }
  if (typeof value === 'number') {
    if (value < (schema.minimum ?? -Infinity)) fail('number too small');
    if (value > (schema.maximum ?? Infinity)) fail('number too large');
  }
  return errors;
}
export function validateShape(name, value) {
  const schema = JSON.parse(readFileSync(`${schemaRoot}${name}.schema.json`, 'utf8'));
  return checkSchema(value, schema).map(message => ({ code: 'SHAPE', file: name, message }));
}
