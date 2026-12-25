import { Suspense } from "react";
import { ErrorsQuizRunner } from "./ErrorsQuizRunner";

export default function ErrorsQuizPage() {
  return (
    <Suspense>
      <ErrorsQuizRunner />
    </Suspense>
  );
}
