
// Set `VITE_API_BASE_URL` (example: `https://your-backend.example.com/api`).
// Default:
// - Dev: `http://127.0.0.1:8000/api`
// Production builds require an explicit backend URL (Vercel is frontend-only).
const ENV_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const BASE_URL = (() => {
  const trimmed = ENV_BASE_URL?.trim();
  if (trimmed) return trimmed.replace(/\/+$/, '');
  if (import.meta.env.DEV) return 'http://127.0.0.1:8000/api';
  // On Vercel we can host the FastAPI backend as serverless functions under `/api`.
  return '/api';
})();

const fetchWithTimeout = async (url: string, options: any = {}, timeout = 3000) => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    throw error;
  }
};

const readJson = async (res: Response) => {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const requestJson = async (path: string, options: any = {}, timeout = 3000) => {
  if (!BASE_URL) {
    throw new Error('Backend is not configured. Set VITE_API_BASE_URL (example: https://your-backend.example.com/api).');
  }
  const res = await fetchWithTimeout(`${BASE_URL}${path}`, options, timeout);
  const data = await readJson(res);
  if (!res.ok) {
    const detail =
      (data && typeof data === 'object' && 'detail' in data && typeof (data as any).detail === 'string')
        ? (data as any).detail
        : (typeof data === 'string' && data.trim() ? data : `Request failed (${res.status})`);
    throw new Error(detail);
  }
  return data;
};

export const api = {
  getDashboard: async () => {
    try {
      return await requestJson(`/dashboard`);
    } catch (e) {
      return null;
    }
  },

  // Child risk (offline ML predictions - computed on backend only)
  getChildRisks: async () => {
    try {
      return await requestJson(`/risk/children`);
    } catch (e) {
      return null;
    }
  },
  getChildRisk: async (childId: string) => {
    try {
      return await requestJson(`/risk/child/${encodeURIComponent(childId)}`);
    } catch (e) {
      return null;
    }
  },
  getRiskAlerts: async () => {
    try {
      return await requestJson(`/risk/alerts`);
    } catch (e) {
      return null;
    }
  },
  getRiskMeta: async () => {
    try {
      return await requestJson(`/risk/meta`);
    } catch (e) {
      return null;
    }
  },

  // Payments (PayPal)
  getPayPalConfig: async () => {
    try {
      return await requestJson(`/paypal/config`);
    } catch (e) {
      return null;
    }
  },
  createPayPalOrder: async (payload: any) => {
    return requestJson(`/paypal/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }, 15000);
  },
  capturePayPalOrder: async (orderId: string, meta: any = {}) => {
    return requestJson(`/paypal/capture-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, ...meta }),
    }, 15000);
  },

  // Payments (Razorpay / UPI)
  getRazorpayConfig: async () => {
    try {
      return await requestJson(`/razorpay/config`);
    } catch (e) {
      return null;
    }
  },
  createRazorpayOrder: async (payload: any) => {
    return requestJson(`/razorpay/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }, 15000);
  },
  verifyRazorpayPayment: async (payload: any) => {
    return requestJson(`/razorpay/verify-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }, 15000);
  },
  
  // Children
  getChildren: async () => {
    return requestJson(`/children`);
  },
  addChild: async (child: any) => {
    return requestJson(`/children`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(child),
    });
  },
  updateChild: async (child: any) => {
    return requestJson(`/children/${child.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(child),
    });
  },
  deleteChild: async (id: string) => {
    return requestJson(`/children/${id}`, {
      method: 'DELETE',
    });
  },
  
  // Attendance
  getAttendance: async () => {
    return requestJson(`/attendance`);
  },
  addAttendance: async (record: any) => {
    return requestJson(`/attendance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
  },
  updateAttendance: async (record: any) => {
    return requestJson(`/attendance/${record.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
  },
  deleteAttendance: async (id: string) => {
    return requestJson(`/attendance/${id}`, {
      method: 'DELETE',
    });
  },

  // Staff
  getStaff: async () => {
    return requestJson(`/staff`);
  },
  addStaff: async (member: any) => {
    return requestJson(`/staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(member),
    });
  },
  updateStaff: async (member: any) => {
    return requestJson(`/staff/${member.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(member),
    });
  },
  deleteStaff: async (id: string) => {
    return requestJson(`/staff/${id}`, {
      method: 'DELETE',
    });
  },

  // Medical
  getMedical: async () => {
    return requestJson(`/medical`);
  },
  addMedical: async (record: any) => {
    return requestJson(`/medical`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
  },
  updateMedical: async (record: any) => {
    return requestJson(`/medical/${record.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
  },
  deleteMedical: async (id: string) => {
    return requestJson(`/medical/${id}`, {
      method: 'DELETE',
    });
  },
  
  // Resources
  getResources: async () => {
    return requestJson(`/resources`);
  },
  addResource: async (resItem: any) => {
    return requestJson(`/resources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(resItem),
    });
  },
  updateResource: async (resItem: any) => {
    return requestJson(`/resources/${resItem.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(resItem),
    });
  },
  deleteResource: async (id: string) => {
    return requestJson(`/resources/${id}`, {
      method: 'DELETE',
    });
  },
  
  // Requests
  addRequest: async (req: any) => {
    return requestJson(`/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
  },
  updateRequest: async (id: string, status: string) => {
    return requestJson(`/requests/${id}?status=${encodeURIComponent(status)}`, {
      method: 'PUT',
    });
  },
  deleteRequest: async (id: string) => {
    return requestJson(`/requests/${id}`, {
      method: 'DELETE',
    });
  },

  // Donations
  getDonations: async () => {
    return requestJson(`/donations`);
  },
  addDonation: async (donation: any) => {
    return requestJson(`/donations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(donation),
    });
  },
  deleteDonation: async (id: string) => {
    return requestJson(`/donations/${id}`, {
      method: 'DELETE',
    });
  },
};
