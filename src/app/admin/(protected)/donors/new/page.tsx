import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/primitives";
import { DonorForm } from "@/components/admin/donor-form";
import { requireActorOrRedirect } from "@/server/auth/dal";

export const metadata: Metadata = { title: "Register donor" };

export default async function NewDonorPage() {
  const actor = await requireActorOrRedirect();
  return (
    <>
      <PageHeader
        title="Register donor"
        breadcrumbs={[{ label: "Donors", href: "/admin/donors" }, { label: "Register" }]}
        description="Fields marked * are required. Public contact consent is off by default and must be explicitly given by the donor."
      />
      <DonorForm isAdmin={actor.role === "ADMIN"} />
    </>
  );
}
