export async function fetchStartupResource(url: string, options: RequestInit): Promise<Response> {
  try {
    return await fetch(url, options);
  } catch (error) {
    if (!(error instanceof TypeError) || options.signal?.aborted) throw error;
    return fetch(url, options);
  }
}
