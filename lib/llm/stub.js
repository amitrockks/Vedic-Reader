// Offline stand-in for a model, for local development and automated tests only (MODEL_PROVIDER=stub).
export const defaultModels = { extract: "stub", read: "stub" };

export async function extractJson() {
  throw new Error("The stub provider cannot read chart images.");
}

export async function* streamText({ system = [] }) {
  const part = system.join("\n");
  const headings = [...part.matchAll(/"## (\d+)\. ([^"]+)"/g)].map((m) => `## ${m[1]}. ${m[2]}\n\nStub text for ${m[2]}.`);
  yield headings.length ? headings.join("\n\n") : "Stub answer.";
}
