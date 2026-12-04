import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/primitives";
import { DonorForm } from "@/components/admin/donor-form";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { db } from "@/server/db";
import { utcToDateOnly } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Edit donor" };

export default async function EditDonorPage({ params }: PageProps<"/admin/donors/[id]/edit">) {
  const actor = await requireActorOrRedirect();
  const { id } = await params;
  const d = await db.donor.findUnique({ where: { id } });
  if (!d) notFound();
  if (d.archivedAt) redirect(`/admin/donors/${id}`);
  const initial = {
    id: d.id,
    fullName: d.fullName,
    publicDisplayName: d.publicDisplayName ?? "",
    bloodGroup: d.bloodGroup,
    gender: d.gender ?? "",
    dateOfBirth: utcToDateOnly(d.dateOfBirth),
    phone: d.phone,
    whatsapp: d.whatsapp ?? "",
    email: d.email ?? "",
    city: d.city,
    area: d.area,
    address: d.address ?? "",
    latitude: d.latitude?.toString() ?? "",
    longitude: d.longitude?.toString() ?? "",
    medicalNotes: d.medicalNotes ?? "",
    isAvailable: d.isAvailable ? "on" : "",
    publicConsent: d.publicConsent ? "on" : "",
  };
  return (
    <>
      <PageHeader
        title={`Edit ${d.fullName}`}
        breadcrumbs={[{ label: "Donors", href: "/admin/donors" }, { label: d.fullName, href: `/admin/donors/${d.id}` }, { label: "Edit" }]}
      />
      <DonorForm initial={initial} isAdmin={actor.role === "ADMIN"} />
    </>
  );
}
