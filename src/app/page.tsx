// Interim home page: the search box (FP-1.3). FP-1.5 builds the full page from the mockup.
import { LocationPicker } from "@/components/location-picker/location-picker";
import { strings } from "@/lib/strings";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">{strings.app.name}</h1>
      <LocationPicker />
    </main>
  );
}
