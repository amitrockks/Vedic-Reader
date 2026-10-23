/** A setup problem (missing key, unknown provider) whose message is safe and useful to show. */
export function configError(message) {
  const err = new Error(message);
  err.status = 500;
  err.expose = true;
  return err;
}
