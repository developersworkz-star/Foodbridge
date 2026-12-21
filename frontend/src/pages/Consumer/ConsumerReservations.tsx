import { PageHeader } from "@/components/layout/PageHeader";
import { RequesterRequests } from "@/components/requests/RequesterRequests";

export default function ConsumerReservations() {
  return (<><PageHeader title="Reservations" sub="Your reserved food, with pickup instructions." /><RequesterRequests browseTo="/app/consumer" noun="reservations" /></>);
}
