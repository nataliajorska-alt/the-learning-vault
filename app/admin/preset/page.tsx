import { Suspense } from "react";
import { PresetClient } from "./PresetClient";

export default function PresetPage() {
  return (
    <Suspense>
      <PresetClient />
    </Suspense>
  );
}
