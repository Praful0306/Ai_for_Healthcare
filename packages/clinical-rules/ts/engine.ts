import type {
  Lang,
  ObservationCode,
  RiskLevel,
  TriageConditionMatch,
  TriageInput,
  TriageResult,
  Urgency,
} from "../../contracts/src/types";
import rawRules from "../rules.json";

export type LocalizedText = Record<Lang, string>;
export type LocalizedStringList = Record<Lang, string[]>;
export type Comparator = ">=" | ">" | "<=" | "<" | "==" | "!=";

export type DslNode =
  | { all: DslNode[] }
  | { any: DslNode[] }
  | { not: DslNode }
  | { symptom: string }
  | { symptom_any: string[] }
  | { vital: ObservationCode; op: Comparator; value: number }
  | {
      patient: "is_pregnant" | "age_years" | "sex" | "gestation_weeks" | "symptom_duration_days";
      op: Comparator;
      value: boolean | number | string;
    };

export interface ThresholdBand {
  low?: number;
  high?: number;
  call_108?: boolean;
}

export interface VitalRangeRule {
  unit: string;
  normal: { min?: number; max?: number };
  medium?: ThresholdBand;
  high?: ThresholdBand;
  critical?: ThresholdBand;
}

export interface RedFlagRule {
  id: string;
  rule: DslNode;
  risk: "HIGH" | "EMERGENCY";
  call_108: boolean;
  urgency: "URGENT" | "EMERGENCY";
  reason_category: string;
  advice_key: string;
  title: LocalizedText;
  advice: LocalizedText;
  asha_actions: LocalizedStringList;
}

export interface VitalBoost {
  code: ObservationCode;
  op: Comparator;
  value: number;
  boost: number;
}

export interface ConditionEscalation {
  when: DslNode;
  risk: RiskLevel;
  call_108: boolean;
  advice?: LocalizedText;
}

export interface ConditionRule {
  id: string;
  name: LocalizedText;
  base_risk: RiskLevel;
  urgency: Urgency;
  refer: boolean;
  reason_category: string;
  when?: DslNode;
  min_score: number;
  symptom_weights: Record<string, number | undefined>;
  vital_boosts: VitalBoost[];
  escalations: ConditionEscalation[];
  advice_key: string;
  advice: LocalizedText;
  asha_actions: LocalizedStringList;
  asha_kit_medicines: LocalizedStringList;
  self_care: LocalizedStringList;
  differentials: string[];
}

export interface DefaultAdviceEntry {
  advice_key: string;
  advice: LocalizedText;
  asha_actions: LocalizedStringList;
  self_care: LocalizedStringList;
}

export interface PregnancyHighRiskRule {
  id: string;
  rule: DslNode;
  risk: RiskLevel;
  label: LocalizedText;
}

export interface SymptomMeta {
  category: string;
  labels: LocalizedText;
  synonyms: LocalizedStringList;
}

export interface ClinicalRuleset {
  version: string;
  disclaimer: LocalizedText;
  symptoms: Record<string, SymptomMeta>;
  vital_ranges: Record<string, VitalRangeRule>;
  red_flags: RedFlagRule[];
  conditions: ConditionRule[];
  default_advice: Record<RiskLevel, DefaultAdviceEntry>;
  anc_schedule: Array<{
    visit_number: number;
    min_weeks: number;
    max_weeks: number;
    label: LocalizedText;
    checks: LocalizedStringList;
  }>;
  pregnancy_high_risk_rules: PregnancyHighRiskRule[];
  uip_schedule: Array<{
    id: string;
    age_weeks: number;
    age_label: LocalizedText;
    vaccines: string[];
  }>;
  referral_categories: Record<string, LocalizedText>;
}

export const rules: ClinicalRuleset = rawRules as ClinicalRuleset;

const RISK_RANK: Record<RiskLevel, number> = {
  LOW: 0,
  MEDIUM: 1,
  HIGH: 2,
  EMERGENCY: 3,
};

function maxRisk(a: RiskLevel, b: RiskLevel): RiskLevel {
  return RISK_RANK[b] > RISK_RANK[a] ? b : a;
}

function resolveLang(lang?: string): Lang {
  if (lang === "kn" || lang === "hi" || lang === "en") {
    return lang;
  }
  return "en";
}

function compareNumeric(actual: number, op: Comparator, expected: number): boolean {
  switch (op) {
    case ">=":
      return actual >= expected;
    case ">":
      return actual > expected;
    case "<=":
      return actual <= expected;
    case "<":
      return actual < expected;
    case "==":
      return actual === expected;
    case "!=":
      return actual !== expected;
  }
}

function evalPatientLeaf(
  field: "is_pregnant" | "age_years" | "sex" | "gestation_weeks" | "symptom_duration_days",
  op: Comparator,
  expected: boolean | number | string,
  inp: TriageInput
): boolean {
  if (field === "is_pregnant") {
    const actual = Boolean(inp.is_pregnant);
    const target = Boolean(expected);
    if (op === "==") return actual === target;
    if (op === "!=") return actual !== target;
    return false;
  }
  if (field === "sex") {
    const actual = inp.sex ?? null;
    if (actual === null) return false;
    if (op === "==") return actual === String(expected);
    if (op === "!=") return actual !== String(expected);
    return false;
  }
  const actual = inp[field];
  if (typeof actual !== "number" || Number.isNaN(actual) || typeof expected !== "number") {
    return false;
  }
  return compareNumeric(actual, op, expected);
}

function evalDsl(node: DslNode, inp: TriageInput, symptomSet: Set<string>): boolean {
  if ("all" in node) {
    return node.all.every((child) => evalDsl(child, inp, symptomSet));
  }
  if ("any" in node) {
    return node.any.some((child) => evalDsl(child, inp, symptomSet));
  }
  if ("not" in node) {
    return !evalDsl(node.not, inp, symptomSet);
  }
  if ("symptom" in node) {
    return symptomSet.has(node.symptom);
  }
  if ("symptom_any" in node) {
    return node.symptom_any.some((s) => symptomSet.has(s));
  }
  if ("vital" in node) {
    const val = inp.vitals?.[node.vital];
    if (typeof val !== "number" || Number.isNaN(val)) {
      return false;
    }
    return compareNumeric(val, node.op, node.value);
  }
  return evalPatientLeaf(node.patient, node.op, node.value, inp);
}

function matchesBand(val: number, band?: ThresholdBand): boolean {
  if (!band) return false;
  if (band.low !== undefined && val < band.low) return true;
  if (band.high !== undefined && val >= band.high) return true;
  return false;
}

function uniqueStrings(lists: string[][]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const item of list) {
      if (!seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
  }
  return out;
}

export function rulesVersion(): string {
  return rules.version;
}

export function evaluateTriage(inp: TriageInput): TriageResult {
  const lang = resolveLang(inp.language);
  const symptomSet = new Set<string>(inp.symptoms ?? []);

  let risk: RiskLevel = "LOW";
  let call108 = false;

  // 1. Evaluate red flags
  const firedRedFlags: RedFlagRule[] = [];
  for (const rf of rules.red_flags) {
    if (evalDsl(rf.rule, inp, symptomSet)) {
      firedRedFlags.push(rf);
      risk = maxRisk(risk, rf.risk);
      if (rf.call_108) {
        call108 = true;
      }
    }
  }

  // 2. Evaluate vital ranges
  for (const [code, range] of Object.entries(rules.vital_ranges)) {
    const val = inp.vitals?.[code as ObservationCode];
    if (typeof val !== "number" || Number.isNaN(val)) {
      continue;
    }
    if (matchesBand(val, range.critical)) {
      risk = maxRisk(risk, "EMERGENCY");
      if (range.critical?.call_108) {
        call108 = true;
      }
    } else if (matchesBand(val, range.high)) {
      risk = maxRisk(risk, "HIGH");
    } else if (matchesBand(val, range.medium)) {
      risk = maxRisk(risk, "MEDIUM");
    }
  }

  // 3. Evaluate pregnancy high-risk rules
  for (const hr of rules.pregnancy_high_risk_rules) {
    if (evalDsl(hr.rule, inp, symptomSet)) {
      risk = maxRisk(risk, hr.risk);
    }
  }

  // 4. Evaluate 12 ICMR conditions
  const matchedEntries: Array<{ condition: ConditionRule; match: TriageConditionMatch }> = [];
  for (const cond of rules.conditions) {
    if (cond.when && !evalDsl(cond.when, inp, symptomSet)) {
      continue;
    }

    let score = 0;
    const matchedSymptoms: string[] = [];
    for (const [sym, weight] of Object.entries(cond.symptom_weights)) {
      if (typeof weight === "number" && symptomSet.has(sym)) {
        score += weight;
        matchedSymptoms.push(sym);
      }
    }

    const matchedVitals: string[] = [];
    for (const vb of cond.vital_boosts) {
      const val = inp.vitals?.[vb.code];
      if (typeof val === "number" && !Number.isNaN(val) && compareNumeric(val, vb.op, vb.value)) {
        score += vb.boost;
        if (!matchedVitals.includes(vb.code)) {
          matchedVitals.push(vb.code);
        }
      }
    }

    score = Math.round(score * 100) / 100;
    if (score >= cond.min_score) {
      risk = maxRisk(risk, cond.base_risk);
      for (const esc of cond.escalations) {
        if (evalDsl(esc.when, inp, symptomSet)) {
          risk = maxRisk(risk, esc.risk);
          if (esc.call_108) {
            call108 = true;
          }
        }
      }

      matchedEntries.push({
        condition: cond,
        match: {
          condition_id: cond.id,
          name: cond.name[lang],
          score,
          matched_symptoms: matchedSymptoms,
          matched_vitals: matchedVitals,
        },
      });
    }
  }

  matchedEntries.sort(
    (a, b) =>
      b.match.score - a.match.score || a.match.condition_id.localeCompare(b.match.condition_id)
  );

  // 5. Finalize risk, urgency, refer, and call_108
  if (risk === "EMERGENCY") {
    call108 = true;
  }
  const refer = risk === "HIGH" || risk === "EMERGENCY";
  const recommended_urgency: Urgency =
    risk === "EMERGENCY" ? "EMERGENCY" : risk === "HIGH" ? "URGENT" : "ROUTINE";

  // 6. Select primary advice and aggregate action lists
  let adviceKey: string;
  let adviceText: string;

  if (firedRedFlags.length > 0) {
    const emergencyRf = firedRedFlags.find((rf) => rf.risk === "EMERGENCY");
    const primaryRf = emergencyRf ?? firedRedFlags[0]!;
    adviceKey = primaryRf.advice_key;
    adviceText = primaryRf.advice[lang];
  } else if (matchedEntries.length > 0) {
    const primaryCond = matchedEntries[0]!.condition;
    adviceKey = primaryCond.advice_key;
    adviceText = primaryCond.advice[lang];
  } else {
    const fallback = rules.default_advice[risk];
    adviceKey = fallback.advice_key;
    adviceText = fallback.advice[lang];
  }

  const collectedAshaActions = uniqueStrings([
    ...firedRedFlags.map((rf) => rf.asha_actions[lang]),
    ...matchedEntries.map((entry) => entry.condition.asha_actions[lang]),
  ]);
  const ashaActions =
    collectedAshaActions.length > 0
      ? collectedAshaActions
      : [...rules.default_advice[risk].asha_actions[lang]];

  const ashaKitMedicines = uniqueStrings(
    matchedEntries.map((entry) => entry.condition.asha_kit_medicines[lang])
  );

  const collectedSelfCare = uniqueStrings(
    matchedEntries.map((entry) => entry.condition.self_care[lang])
  );
  const selfCare =
    collectedSelfCare.length > 0
      ? collectedSelfCare
      : [...rules.default_advice[risk].self_care[lang]];

  return {
    rules_version: rules.version,
    risk,
    refer,
    recommended_urgency,
    red_flags: firedRedFlags.map((rf) => rf.id),
    conditions: matchedEntries.map((entry) => entry.match),
    advice_key: adviceKey,
    advice_text: adviceText,
    asha_actions: ashaActions,
    asha_kit_medicines: ashaKitMedicines,
    self_care: selfCare,
    call_108: call108,
    disclaimer: rules.disclaimer[lang],
    llm_explanation: null,
  };
}
