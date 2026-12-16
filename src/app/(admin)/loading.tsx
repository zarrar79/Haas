import { PageLoader } from "@/components/ui/loader";

/** Route-level fallback while the next admin page segment resolves. */
export default function AdminLoading() {
  return <PageLoader label="Loading page…" variant="dashboard" />;
}
