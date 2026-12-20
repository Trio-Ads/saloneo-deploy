import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';

// Create axios instance
const api: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // Handle 401 errors — skip if already retried OR if it's the refresh endpoint itself
    // (to avoid infinite refresh loop)
    // A 401 without any stored token is an unauthenticated visitor (login/public
    // page), not an expired session — redirecting would reload the page in a loop.
    const hadToken = !!localStorage.getItem('token');
    if (
      error.response?.status === 401 &&
      hadToken &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('refreshToken');
        if (!refreshToken) {
          // No refresh token available — redirect to login immediately
          localStorage.removeItem('token');
          window.location.href = '/auth/login';
          return Promise.reject(error);
        }

        const response = await api.post('/auth/refresh', { refreshToken });
        const { token, refreshToken: newRefreshToken } = response.data;

        localStorage.setItem('token', token);
        localStorage.setItem('refreshToken', newRefreshToken);

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${token}`;
        }

        return api(originalRequest);
      } catch (refreshError) {
        // Refresh failed — clear tokens and redirect to login
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        window.location.href = '/auth/login';
        return Promise.reject(refreshError);
      }
    }

    // A staff login reaching an owner-only action: say so instead of failing silently (reads fail quietly in their page)
    const data = error.response?.data as { code?: string } | undefined;
    if (error.response?.status === 403 && data?.code === 'STAFF_FORBIDDEN' && originalRequest?.method !== 'get') {
      const [{ useToastStore }, { default: i18n }] = await Promise.all([import('../components/Toast'), import('i18next')]);
      useToastStore.getState().showToast(i18n.t('team:staff.forbidden'), 'warning');
    }

    return Promise.reject(error);
  }
);

export default api;

// API endpoints
export const authAPI = {
  register: (data: {
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
    establishmentName: string;
    phone?: string;
    address?: string;
  }) => api.post('/auth/register', data),

  login: (data: { email: string; password: string }) => 
    api.post('/auth/login', data),

  logout: () => api.post('/auth/logout'),

  /** Any role: owner/supplier closed now and purged after 30 days, staff login deleted at once. */
  deleteAccount: (password: string) => api.delete('/auth/account', { data: { password } }),

  getCurrentUser: () => api.get('/auth/me'),

  forgotPassword: (email: string) => 
    api.post('/auth/forgot-password', { email }),

  resetPassword: (token: string, password: string) => 
    api.post(`/auth/reset-password/${token}`, { password }),

  verifyEmail: (token: string) => 
    api.get(`/auth/verify-email/${token}`),

  getInvitation: (token: string) => api.get(`/auth/invitation/${token}`),
  acceptInvitation: (token: string, data: { firstName: string; lastName: string; password: string }) =>
    api.post(`/auth/invitation/${token}`, data),
};

/** Staff space (staff logins only) */
export const staffAPI = {
  me: () => api.get('/staff/me'),
  updateMe: (data: { firstName?: string; lastName?: string; phone?: string }) => api.put('/staff/me', data),
  updatePassword: (data: { currentPassword: string; newPassword: string }) => api.put('/staff/me/password', data),
  stats: () => api.get('/staff/me/stats'),
  leaves: () => api.get('/staff/leaves'),
  requestLeave: (data: any) => api.post('/staff/leaves', data),
  cancelLeave: (id: string) => api.delete(`/staff/leaves/${id}`),
  markSeen: () => api.post('/staff/leaves/seen'),
  uploadAvatar: (teamMemberId: string, file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    return api.post(`/upload/team/${teamMemberId}/avatar`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  /** Leave certificate: stored privately, readable only by the owner and this member */
  uploadAttachment: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/leave-attachments', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  openAttachment: (id: string) => api.get(`/leave-attachments/${id}`, { responseType: 'blob' }),
};

/** Owner side of staff logins and leave */
export const teamAccessAPI = {
  invite: (memberId: string, email?: string) => api.post(`/team/${memberId}/access`, { email }),
  revoke: (memberId: string) => api.delete(`/team/${memberId}/access`),
  leaves: (params?: { status?: string; teamMemberId?: string }) => api.get('/team/leaves', { params }),
  decide: (id: string, decision: 'approve' | 'refuse', comment?: string) => api.post(`/team/leaves/${id}/decision`, { decision, comment }),
  conflicts: (id: string) => api.get(`/team/leaves/${id}/conflicts`),
  hr: (memberId: string) => api.get(`/team/${memberId}/hr`),
  updateHr: (memberId: string, data: any) => api.put(`/team/${memberId}/hr`, data),
};

// shortcut: these lists have no paging UI and the server defaults to 10 rows, so ask for all of them; add real paging when a salon nears this many clients
const ALL_ROWS = 1000;

export const clientsAPI = {
  getAll: (params?: any) => api.get('/clients', { params: { limit: ALL_ROWS, ...params } }),
  getById: (id: string) => api.get(`/clients/${id}`),
  create: (data: any) => api.post('/clients', data),
  update: (id: string, data: any) => api.put(`/clients/${id}`, data),
  delete: (id: string) => api.delete(`/clients/${id}`),
  search: (query: string) => api.get('/clients/search', { params: { q: query } }),
};

export const servicesAPI = {
  getAll: (params?: any) => api.get('/services', { params: { limit: ALL_ROWS, ...params } }),
  getById: (id: string) => api.get(`/services/${id}`),
  create: (data: any) => api.post('/services', data),
  update: (id: string, data: any) => api.put(`/services/${id}`, data),
  delete: (id: string) => api.delete(`/services/${id}`),
  getCategories: () => api.get('/services/categories'),
};

export const productsAPI = {
  getAll: (params?: any) => api.get('/products', { params }),
  getById: (id: string) => api.get(`/products/${id}`),
  create: (data: any) => api.post('/products', data),
  update: (id: string, data: any) => api.put(`/products/${id}`, data),
  delete: (id: string) => api.delete(`/products/${id}`),
  updateQuantity: (id: string, quantityChange: number) => 
    api.patch(`/products/${id}/quantity`, { quantityChange }),
  getStats: () => api.get('/products/stats'),
};

export const appointmentsAPI = {
  getAll: (params?: any) => api.get('/appointments', { params }),
  getById: (id: string) => api.get(`/appointments/${id}`),
  create: (data: any) => api.post('/appointments', data),
  update: (id: string, data: any) => api.put(`/appointments/${id}`, data),
  delete: (id: string) => api.delete(`/appointments/${id}`),
  updateStatus: (id: string, status: string) => 
    api.patch(`/appointments/${id}/status`, { status }),
};

export const teamAPI = {
  getAll: (params?: any) => api.get('/team', { params: { limit: ALL_ROWS, ...params } }),
  getById: (id: string) => api.get(`/team/${id}`),
  create: (data: any) => api.post('/team', data),
  update: (id: string, data: any) => api.put(`/team/${id}`, data),
  delete: (id: string) => api.delete(`/team/${id}`),
  getSchedule: (id: string, date: string) => 
    api.get(`/team/${id}/schedule`, { params: { date } }),
  updateSchedule: (id: string, schedule: any) => 
    api.put(`/team/${id}/schedule`, schedule),
};

export const profileAPI = {
  get: () => api.get('/profile'),
  update: (data: any) => api.put('/profile', data),
  updatePassword: (data: { currentPassword: string; newPassword: string }) => 
    api.put('/profile/password', data),
  uploadLogo: (file: File) => {
    const formData = new FormData();
    formData.append('logo', file);
    return api.post('/profile/logo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

export const subscriptionAPI = {
  getCurrent: () => api.get('/subscription'),
  getPlans: () => api.get('/subscription/plans'),
  subscribe: (planId: string, paymentMethod: string) => 
    api.post('/subscription/subscribe', { planId, paymentMethod }),
  cancel: () => api.post('/subscription/cancel'),
  getInvoices: () => api.get('/subscription/invoices'),
};

export const publicAPI = {
  getSalonInfo: (salonId: string) => api.get(`/public/salon/${salonId}`),
  getServices: (salonId: string) => api.get(`/public/salon/${salonId}/services`),
  getTeamMembers: (salonId: string) => api.get(`/public/salon/${salonId}/team`),
  bookAppointment: (salonId: string, data: any) => 
    api.post(`/public/salon/${salonId}/book`, data),
  // Nouvelle API pour la réservation par slug
  createBooking: (slug: string, data: any) => 
    api.post(`/public/appointments/${slug}`, data),
  // Récupérer un rendez-vous par token de modification
  getAppointmentByModificationToken: (token: string) => 
    api.get(`/public/appointment/${token}`),
  // Modifier un rendez-vous via token de modification
  modifyAppointmentByModificationToken: (token: string, data: { date?: string; startTime?: string; stylistId?: string; reason?: string }) =>
    api.patch(`/public/appointment/${token}`, data),
  // Annuler un rendez-vous via token de modification
  cancelAppointmentByModificationToken: (token: string, data: { reason?: string; acknowledgeRetention?: boolean }) =>
    api.post(`/public/appointment/${token}/cancel`, data),
  // Online deposit: the SATIM return page asks the server (which asks SATIM) where the payment stands
  confirmDeposit: (id: string, slug: string) => api.post(`/public/deposits/${id}/confirm`, { slug }),
  retryDeposit: (id: string, slug: string, lang: string) => api.post<{ formUrl: string }>(`/public/deposits/${id}/retry`, { slug, lang }),
  getAppointment: (code: string, email: string) => 
    api.get('/public/appointment', { params: { code, email } }),
  cancelAppointment: (code: string, email: string) => 
    api.post('/public/appointment/cancel', { code, email }),
};

// Online deposits: salon balance/payout details, and the admin payout tools
export const depositsAPI = {
  get: () => api.get('/deposits'),
  savePayoutInfo: (data: { legalName: string; method: 'ccp' | 'bank'; rib: string }) => api.put('/deposits/payout-info', data),
  adminBalances: () => api.get('/admin/deposits/balances'),
  adminCsv: () => api.get('/admin/deposits/balances.csv', { responseType: 'blob' }),
  adminPayout: (data: { userId: string; amount: number; paidAt: string; reference: string }) => api.post('/admin/deposits/payouts', data),
  adminSettings: (commissionPercent: number) => api.put('/admin/deposits/settings', { commissionPercent }),
  adminRetryRefund: (id: string) => api.post(`/admin/deposits/${id}/refund`),
  adminMarkRefunded: (id: string, note: string) => api.post(`/admin/deposits/${id}/mark-refunded`, { note }),
};

// Affiliation API
export const affiliationAPI = {
  getAffiliationData: () => api.get('/affiliation/stats'),
  activateAffiliation: () => api.post('/affiliation/activate'),
  updateAffiliationSettings: (settings: any) => api.put('/affiliation/settings', settings),
  getCommissions: (filters?: any) => api.get('/affiliation/commissions', { params: filters }),
  getMarketingMaterials: () => api.get('/affiliation/marketing-materials'),
  generateAffiliateLink: (campaign?: string) => 
    api.post('/affiliation/generate-link', { campaign }),
  trackClick: (affiliateCode: string) => 
    api.post(`/affiliation/track-click/${affiliateCode}`),
  requestPayout: (amount: number) => 
    api.post('/affiliation/payout-request', { amount }),
};

// File upload helper
export const uploadFile = async (file: File, endpoint: string): Promise<string> => {
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await api.post(endpoint, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  
  return response.data.url;
};
