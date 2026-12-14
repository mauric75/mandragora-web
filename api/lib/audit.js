import { getSupabaseAdmin } from './supabase.js';
import { getClientIp } from './rate-limit.js';

export async function logAdminAction(role, action, resource, details, req) {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return;
    const { error } = await supabase.from('admin_logs').insert({
      user_role: role || 'admin',
      action,
      resource: resource || null,
      details: details || null,
      ip_address: getClientIp(req || {}),
    });
    if (error) console.error('Audit log error:', error.message);
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
}
