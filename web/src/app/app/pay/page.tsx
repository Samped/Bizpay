import { redirect } from "next/navigation";

/** Legacy invoice path — agreements are the escrow rail now. */
export default function PayRedirectPage() {
  redirect("/app/agreements");
}
