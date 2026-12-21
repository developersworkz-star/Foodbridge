import { PageHeader, VerificationGate } from "@/components/layout/PageHeader";
import { ListingBrowser } from "@/components/listings/ListingBrowser";
import { useAuth } from "@/context/AuthContext";

export default function NgoBrowse() {
  const { profile } = useAuth();
  return (
    <>
      <PageHeader title="Find food" sub="Free and discounted surplus from verified donors. Soonest-expiring first." />
      <VerificationGate verified={!!profile?.verified}><ListingBrowser mode="ngo" /></VerificationGate>
    </>
  );
}
