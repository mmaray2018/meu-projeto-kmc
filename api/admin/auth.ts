import { handleAdminAuthRequest } from '../_lib/adminAuth.js';
import type { VercelLikeRequest, VercelLikeResponse } from '../_lib/http.js';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  await handleAdminAuthRequest(req, res);
}
