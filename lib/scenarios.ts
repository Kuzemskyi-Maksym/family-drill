import bankSecurity from "@/content/scenarios/bank-security.json";
import relativeTrouble from "@/content/scenarios/relative-trouble.json";
import { scenarioSchema, type Scenario } from "./scenario";

export const scenarios: Scenario[] = [bankSecurity, relativeTrouble].map((s) => scenarioSchema.parse(s));
