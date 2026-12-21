import { PageHeader } from "@/components/layout/PageHeader";
import { ListingBrowser } from "@/components/listings/ListingBrowser";

export default function ConsumerBrowse() {
  return (<><PageHeader title="Discounted surplus food" sub="Good food at a lower price, listed by local businesses. Reserve it and pick it up." /><ListingBrowser mode="consumer" /></>);
}
