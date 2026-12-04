import { BloodComponent, BloodGroup, InventoryStatus } from "@/generated/prisma/enums";

export { BloodComponent, BloodGroup, InventoryStatus };

/** Display order used everywhere in the UI. */
export const BLOOD_GROUPS: readonly BloodGroup[] = [
  BloodGroup.A_POS,
  BloodGroup.A_NEG,
  BloodGroup.B_POS,
  BloodGroup.B_NEG,
  BloodGroup.AB_POS,
  BloodGroup.AB_NEG,
  BloodGroup.O_POS,
  BloodGroup.O_NEG,
] as const;

export const BLOOD_GROUP_LABEL: Record<BloodGroup, string> = {
  A_POS: "A+",
  A_NEG: "A-",
  B_POS: "B+",
  B_NEG: "B-",
  AB_POS: "AB+",
  AB_NEG: "AB-",
  O_POS: "O+",
  O_NEG: "O-",
};

const LABEL_TO_GROUP: Record<string, BloodGroup> = Object.fromEntries(
  Object.entries(BLOOD_GROUP_LABEL).map(([k, v]) => [v, k as BloodGroup]),
);

export function bloodGroupLabel(group: BloodGroup): string {
  return BLOOD_GROUP_LABEL[group];
}

/** Accepts either an enum key ("A_POS") or a label ("A+"); returns null when invalid. */
export function parseBloodGroup(value: unknown): BloodGroup | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toUpperCase();
  if ((BLOOD_GROUPS as readonly string[]).includes(v)) return v as BloodGroup;
  return LABEL_TO_GROUP[v] ?? null;
}

export const COMPONENTS: readonly BloodComponent[] = [
  BloodComponent.WHOLE_BLOOD,
  BloodComponent.RBC,
  BloodComponent.PLASMA,
  BloodComponent.PLATELETS,
] as const;

export const COMPONENT_LABEL: Record<BloodComponent, string> = {
  WHOLE_BLOOD: "Whole Blood",
  RBC: "Red Blood Cells (RBC)",
  PLASMA: "Plasma",
  PLATELETS: "Platelets",
};

export const COMPONENT_SHORT_LABEL: Record<BloodComponent, string> = {
  WHOLE_BLOOD: "Whole Blood",
  RBC: "RBC",
  PLASMA: "Plasma",
  PLATELETS: "Platelets",
};

export const INVENTORY_STATUSES: readonly InventoryStatus[] = [
  InventoryStatus.AVAILABLE,
  InventoryStatus.RESERVED,
  InventoryStatus.USED,
  InventoryStatus.EXPIRED,
  InventoryStatus.DISCARDED,
] as const;

export const STATUS_LABEL: Record<InventoryStatus, string> = {
  AVAILABLE: "Available",
  RESERVED: "Reserved",
  USED: "Used",
  EXPIRED: "Expired",
  DISCARDED: "Discarded",
};

/** Statuses that are physically "in stock" (counted in opening/closing stock). */
export const IN_STOCK_STATUSES: readonly InventoryStatus[] = [
  InventoryStatus.AVAILABLE,
  InventoryStatus.RESERVED,
];
