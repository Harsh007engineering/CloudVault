import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const getFileDownloadUrl = (fileId, inline = false) => {
  return `${API_BASE_URL}/files/${fileId}/download${inline ? '?inline=true' : ''}`;
};

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'CloudVault',
  },
});

api.interceptors.request.use(async (config) => {
  if (
    /^\/auth\/(login|signup|forgot-password|verify-recovery-code|reset-password)$/.test(config.url) &&
    import.meta.env.VITE_TURNSTILE_SITE_KEY
  ) {
    config.data.turnstile = await (await import('./turnstile')).challenge();
  }
  return config;
});
// Response interceptor for consistent error handling
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (
      [401, 403].includes(error.response?.status) &&
      !['/auth/me', '/auth/login'].includes(error.config?.url) &&
      error.response.data?.message?.match(
        /session expired|authentication required|account has been disabled/i
      )
    ) {
      window.location.replace('/login');
    }
    const customError = {
      message: error.response?.data?.message || error.message || 'An unexpected error occurred',
      statusCode: error.response?.status || 500,
      errors: error.response?.data?.errors || null,
    };
    return Promise.reject(customError);
  }
);

export default api;
