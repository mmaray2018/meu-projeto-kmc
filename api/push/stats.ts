import type { VercelLikeRequest, VercelLikeResponse } from '../_lib/http.js';
import { readSubscriptions } from '../_lib/push.js';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const subs = await readSubscriptions();
    const volunteerNames = Array.from(
      new Set(subs.map((s) => s.volunteerName).filter(Boolean))
    );
    res.status(200).json({
      totalDevices: subs.length,
      volunteerNames,
    });
  } catch {
    res.status(200).json({ totalDevices: 0, volunteerNames: [] });
  }
}
