import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function extractErrorMessage(err, fallback = 'An unexpected error occurred') {
  const apiErr = err?.response?.data?.error;
  if (apiErr?.details?.length) {
    return `${apiErr.message}: ${apiErr.details.map((d) => d.message).join(', ')}`;
  }
  return apiErr?.message || err?.message || fallback;
}
