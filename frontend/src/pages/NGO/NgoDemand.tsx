import { DemandOutlook } from "@/components/insights/DemandOutlook";
import { ModelStatusPanel } from "@/components/insights/ModelStatusPanel";
import { PageHeader } from "@/components/layout/PageHeader";

export default function NgoDemand() {
  return (
    <>
      <PageHeader title="Demand outlook" sub="What people near you are likely to request over the next week. Uses your city from the Organisation page." />
      <DemandOutlook />
      <ModelStatusPanel />
    </>
  );
}
