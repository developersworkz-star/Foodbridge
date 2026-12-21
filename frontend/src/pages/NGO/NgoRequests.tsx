import { PageHeader } from "@/components/layout/PageHeader";
import { RequesterRequests } from "@/components/requests/RequesterRequests";

export default function NgoRequests() {
  return (<><PageHeader title="My requests" sub="Track each request and get pickup details once a donor approves." /><RequesterRequests browseTo="/app/ngo" noun="requests" /></>);
}
