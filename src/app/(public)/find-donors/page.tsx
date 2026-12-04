import type { Metadata } from "next";
import { DonorFinder } from "@/components/public/donor-finder";
import { str } from "@/components/ui/pagination";
import { parseBloodGroup } from "@/lib/domain/blood";
import { COMPATIBILITY_DISCLAIMER } from "@/lib/domain/compatibility";
import { publicCities } from "@/server/services/public-search";

export const metadata: Metadata = {
  title: "Find blood donors",
  description: "Search for available, eligible voluntary blood donors who have agreed to be contacted.",
};

export default async function FindDonorsPage({ searchParams }: PageProps<"/find-donors">) {
  const sp = await searchParams;
  const initialGroup = parseBloodGroup(str(sp.group) ?? "") ?? "";
  const cities = await publicCities();

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Find blood donors</h1>
      <p className="mt-2 text-ink-muted">
        Choose the blood group the patient needs and where you are. We only show donors who are available, currently
        eligible to donate, and who agreed to be contacted.
      </p>
      <DonorFinder initialGroup={initialGroup} cities={cities} disclaimer={COMPATIBILITY_DISCLAIMER} />
    </div>
  );
}
