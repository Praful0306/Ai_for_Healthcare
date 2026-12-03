import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import { describe, expect, it } from "vitest";
import { SYMPTOM_CODES, type TriageInput } from "../../contracts/src/types";
import { evaluateTriage, rules, rulesVersion } from "../index";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(__dirname, "..");

interface GoldenVector {
  id: string;
  description: string;
  input: TriageInput;
  expected: {
    risk: "LOW" | "MEDIUM" | "HIGH" | "EMERGENCY";
    refer: boolean;
    recommended_urgency: "EMERGENCY" | "URGENT" | "ROUTINE";
    call_108: boolean;
    red_flags: string[];
    top_condition?: string;
    conditions_include?: string[];
    advice_key?: string;
    script_regex?: string;
  };
}

interface GoldenFile {
  version: string;
  vectors: GoldenVector[];
}

const schemaJson = JSON.parse(readFileSync(resolve(pkgRoot, "schema.json"), "utf8")) as Record<
  string,
  unknown
>;
const rulesJson = JSON.parse(readFileSync(resolve(pkgRoot, "rules.json"), "utf8")) as Record<
  string,
  unknown
>;
const goldenFile = JSON.parse(
  readFileSync(resolve(pkgRoot, "vectors/golden.json"), "utf8")
) as GoldenFile;

const REQUIRED_CONDITIONS = [
  "malaria",
  "dengue",
  "typhoid",
  "tuberculosis",
  "pneumonia",
  "diarrhoea",
  "anaemia",
  "hypertension",
  "diabetes",
  "maternal_danger",
  "jaundice_hepatitis",
  "snakebite",
] as const;

describe("clinical-rules schema and metadata", () => {
  it("validates rules.json against schema.json", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const validate = ajv.compile(schemaJson);
    const valid = validate(rulesJson);
    expect(validate.errors).toBeNull();
    expect(valid).toBe(true);
  });

  it("exports matching rulesVersion and rules object", () => {
    expect(rulesVersion()).toBe("2026.12.0");
    expect(rules.version).toBe("2026.12.0");
  });

  it("contains all 43 SYMPTOM_CODES from contracts", () => {
    const ruleSymptomKeys = Object.keys(rules.symptoms).sort();
    const contractSymptomKeys = [...SYMPTOM_CODES].sort();
    expect(ruleSymptomKeys).toEqual(contractSymptomKeys);
    expect(ruleSymptomKeys).toHaveLength(43);
  });

  it("contains all 12 ICMR conditions", () => {
    const conditionIds = rules.conditions.map((c) => c.id);
    for (const id of REQUIRED_CONDITIONS) {
      expect(conditionIds).toContain(id);
    }
  });

  it("has at least 60 golden test vectors", () => {
    expect(goldenFile.vectors.length).toBeGreaterThanOrEqual(60);
  });
});

describe("golden vectors parity suite", () => {
  it.each(goldenFile.vectors)("$id: $description", (vec) => {
    const inputCopy = structuredClone(vec.input);
    const result = evaluateTriage(vec.input);

    // Input must never be mutated
    expect(vec.input).toEqual(inputCopy);

    expect(result.rules_version).toBe("2026.12.0");
    expect(result.risk).toBe(vec.expected.risk);
    expect(result.refer).toBe(vec.expected.refer);
    expect(result.recommended_urgency).toBe(vec.expected.recommended_urgency);
    expect(result.call_108).toBe(vec.expected.call_108);
    expect(result.red_flags).toEqual(vec.expected.red_flags);
    expect(result.advice_text.length).toBeGreaterThan(0);
    expect(result.disclaimer.length).toBeGreaterThan(0);
    expect(result.llm_explanation).toBeNull();

    if (vec.expected.top_condition) {
      expect(result.conditions.length).toBeGreaterThan(0);
      expect(result.conditions[0]?.condition_id).toBe(vec.expected.top_condition);
    }

    if (vec.expected.conditions_include) {
      const matchedIds = result.conditions.map((c) => c.condition_id);
      for (const expectedId of vec.expected.conditions_include) {
        expect(matchedIds).toContain(expectedId);
      }
      if (vec.expected.conditions_include.length === 0) {
        expect(matchedIds).toEqual([]);
      }
    }

    if (vec.expected.advice_key) {
      expect(result.advice_key).toBe(vec.expected.advice_key);
    }

    if (vec.expected.script_regex) {
      const re = new RegExp(vec.expected.script_regex);
      expect(re.test(result.advice_text)).toBe(true);
      expect(re.test(result.disclaimer)).toBe(true);
    }
  });
});
