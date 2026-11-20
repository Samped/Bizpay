import { redirect } from "next/navigation";

export default function PayeeRedirectPage() {
  redirect("/app/payees");
}
