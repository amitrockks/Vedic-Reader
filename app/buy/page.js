import { redirect } from "next/navigation";

// The buy page moved to /store. Old links, bookmarks and error messages still land in the right place.
export default function Buy() {
  redirect("/store");
}
