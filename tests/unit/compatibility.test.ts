import { describe, expect, it } from "vitest";
import { BLOOD_GROUPS, bloodGroupLabel, parseBloodGroup, type BloodGroup } from "@/lib/domain/blood";
import { compatibleDonorGroups, matchTypeFor, RED_CELL_DONOR_TO_RECIPIENTS } from "@/lib/domain/compatibility";

const L = (groups: BloodGroup[]) => groups.map(bloodGroupLabel);

describe("red-cell compatibility (recipient perspective)", () => {
  const expected: Record<string, string[]> = {
    "A+": ["A+", "A-", "O+", "O-"],
    "A-": ["A-", "O-"],
    "B+": ["B+", "B-", "O+", "O-"],
    "B-": ["B-", "O-"],
    "AB+": ["AB+", "AB-", "A+", "A-", "B+", "B-", "O+", "O-"],
    "AB-": ["AB-", "A-", "B-", "O-"],
    "O+": ["O+", "O-"],
    "O-": ["O-"],
  };

  for (const recipient of BLOOD_GROUPS) {
    const label = bloodGroupLabel(recipient);
    it(`${label}: exact match first, then compatible groups`, () => {
      const donors = L(compatibleDonorGroups(recipient));
      expect(donors[0]).toBe(label);
      expect(new Set(donors)).toEqual(new Set(expected[label]));
      expect(donors).toHaveLength(expected[label].length);
    });
  }

  it("A+ example from the specification: A+ then A-, O+, O-", () => {
    expect(L(compatibleDonorGroups("A_POS"))).toEqual(["A+", "A-", "O+", "O-"]);
  });

  it("rejects incompatible donors", () => {
    expect(matchTypeFor("A_POS", "B_POS")).toBeNull();
    expect(matchTypeFor("O_NEG", "O_POS")).toBeNull();
    expect(matchTypeFor("A_NEG", "A_POS")).toBeNull();
    expect(matchTypeFor("AB_NEG", "AB_POS")).toBeNull();
  });

  it("labels exact vs compatible", () => {
    expect(matchTypeFor("AB_POS", "AB_POS")).toBe("EXACT");
    expect(matchTypeFor("AB_POS", "O_NEG")).toBe("COMPATIBLE");
  });

  it("matrix is consistent with the donor → recipient table", () => {
    for (const donor of BLOOD_GROUPS) {
      for (const recipient of BLOOD_GROUPS) {
        const inMatrix = RED_CELL_DONOR_TO_RECIPIENTS[donor].includes(recipient);
        expect(compatibleDonorGroups(recipient).includes(donor)).toBe(inMatrix);
      }
    }
    expect(RED_CELL_DONOR_TO_RECIPIENTS.O_NEG).toHaveLength(8);
    expect(RED_CELL_DONOR_TO_RECIPIENTS.AB_POS).toEqual(["AB_POS"]);
  });
});

describe("parseBloodGroup", () => {
  it("accepts labels and enum keys; rejects anything else", () => {
    expect(parseBloodGroup("A+")).toBe("A_POS");
    expect(parseBloodGroup("ab-")).toBe("AB_NEG");
    expect(parseBloodGroup("O_NEG")).toBe("O_NEG");
    expect(parseBloodGroup("C+")).toBeNull();
    expect(parseBloodGroup("A")).toBeNull();
    expect(parseBloodGroup(42)).toBeNull();
  });
});
