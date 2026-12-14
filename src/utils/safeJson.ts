/**
 * Safe JSON parsing utility to prevent "SyntaxError: Unexpected end of JSON input"
 * or "Unexpected token < in JSON at position 0" during network refresh, modal closes,
 * empty 204 responses, or connection drops.
 */

export async function safeJsonParse<T = any>(res: Response | null | undefined): Promise<T | null> {
  if (!res) return null;
  try {
    // If status is 204 No Content or similar with empty body
    if (res.status === 204) {
      return null;
    }

    const text = await res.text();
    if (!text || !text.trim()) {
      return null;
    }

    const trimmed = text.trim();
    // Validate that the string looks like valid JSON before parsing
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      console.warn('safeJsonParse: Response body is not valid JSON format (e.g. HTML or plain text):', trimmed.slice(0, 100));
      return null;
    }

    return JSON.parse(trimmed) as T;
  } catch (err) {
    console.warn('safeJsonParse: Handled corrupted or empty response safely without crashing:', err);
    return null;
  }
}

/**
 * Safe fetch wrapper that handles network errors, aborts, and JSON parsing
 * with comprehensive error boundaries.
 */
export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  try {
    const res = await fetch(input, init);
    if (!res.ok) {
      // Try to read error message safely
      let errorMsg = `HTTP ${res.status}`;
      try {
        const errorData = await safeJsonParse(res);
        if (errorData && typeof errorData === 'object' && 'error' in errorData) {
          errorMsg = String(errorData.error);
        }
      } catch {
        // ignore secondary error
      }
      return { ok: false, status: res.status, data: null, error: errorMsg };
    }

    const data = await safeJsonParse<T>(res);
    return { ok: true, status: res.status, data };
  } catch (netErr: any) {
    const isAbort = netErr?.name === 'AbortError';
    if (!isAbort) {
      console.warn(`safeFetchJson: Request to ${typeof input === 'string' ? input : 'URL'} failed:`, netErr);
    }
    return {
      ok: false,
      status: 0,
      data: null,
      error: isAbort ? 'Request aborted' : (netErr?.message || 'Network error')
    };
  }
}
