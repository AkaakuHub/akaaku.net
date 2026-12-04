export async function fetchStartupResource(
  url: string,
  options: RequestInit,
  started?: Promise<Response>,
): Promise<Response> {
  try {
    return await (started ?? fetch(url, options));
  } catch (error) {
    if (!(error instanceof TypeError) || options.signal?.aborted) throw error;
    return fetch(url, options);
  }
}
