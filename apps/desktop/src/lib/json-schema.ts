/* A small JSON Schema validator, covering the keywords that the `.a2g` schema
   uses. A keyword it does not know is an error, never silently skipped: extend
   this file when the schema starts using a new one. */

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

const TYPES: Record<string, { noun: string; test: (v: unknown) => boolean }> = {
  object: { noun: "an object", test: isObject },
  array: { noun: "a list", test: Array.isArray },
  string: { noun: "text", test: (v) => typeof v === "string" },
  number: { noun: "a number", test: Number.isFinite }, // JSON's 1e999 reads as Infinity
  integer: { noun: "a whole number", test: Number.isInteger },
  boolean: { noun: "true or false", test: (v) => typeof v === "boolean" },
};

/** What is wrong with `value`, or null. Says where, as in
    "tracks[0].clips[2].start must be at least 0". */
export function schemaError(value: unknown, schema: Json, root = schema, path = ""): string | null {
  const here = path || "the file";
  const inside = (key: string) => (path ? `${path}.${key}` : key);
  const number = value as number;

  // First, because the other rules assume the type.
  const type = schema.type === undefined ? undefined : TYPES[schema.type as string];
  if (type && !type.test(value)) return `${here} must be ${type.noun}`;

  for (const [keyword, rule] of Object.entries(schema)) {
    let error: string | null = null;
    switch (keyword) {
      case "$ref": {
        const target = (rule as string).split("/").slice(1).reduce((s, key) => s[key] as Json, root);
        error = schemaError(value, target, root, path);
        break;
      }
      case "const":
        if (value !== rule) error = `${here} must be ${JSON.stringify(rule)}`;
        break;
      case "enum":
        if (!(rule as unknown[]).includes(value)) error = `${here} must be one of ${(rule as unknown[]).join(", ")}`;
        break;
      case "pattern":
        if (!new RegExp(rule as string).test(value as string)) error = `${here} is not in the expected form`;
        break;
      case "minLength":
        if ((value as string).length < (rule as number)) error = `${here} must not be empty`;
        break;
      case "minimum":
        if (number < (rule as number)) error = `${here} must be at least ${rule}`;
        break;
      case "maximum":
        if (number > (rule as number)) error = `${here} must be at most ${rule}`;
        break;
      case "exclusiveMinimum":
        if (number <= (rule as number)) error = `${here} must be more than ${rule}`;
        break;
      case "required": {
        const missing = (rule as string[]).find((key) => !Object.hasOwn(value as Json, key));
        if (missing) error = `${inside(missing)} is missing`;
        break;
      }
      case "properties":
        for (const [key, property] of Object.entries(rule as Record<string, Json>)) {
          if (Object.hasOwn(value as Json, key)) {
            error ??= schemaError((value as Json)[key], property, root, inside(key));
          }
        }
        break;
      case "additionalProperties": {
        if (rule !== false) throw new Error("Only additionalProperties: false is supported");
        const extra = Object.keys(value as Json).find((key) => !Object.hasOwn(schema.properties as Json, key));
        if (extra) error = `${inside(extra)} is not part of the format`;
        break;
      }
      case "items":
        for (const [i, item] of (value as unknown[]).entries()) {
          error ??= schemaError(item, rule as Json, root, `${path}[${i}]`);
        }
        break;
      case "$defs":
      case "$id":
      case "$schema":
      case "default":
      case "description":
      case "title":
        break; // these say nothing about validity
      case "type":
        if (!type) throw new Error(`Unsupported type: ${rule}`);
        break; // checked above
      default:
        throw new Error(`Unsupported schema keyword: ${keyword}`);
    }
    if (error) return error;
  }
  return null;
}
