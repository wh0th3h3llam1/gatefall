// GET /api/lab/results?source=real|sim|dev → LabResults (contracts §9; dev is M7, read only). Zod-validated on the way out.
import { LabResultsResponseSchema, LabSourceSchema } from '@/contracts/api';
import { json } from '@/server/http';
import { loadLabResults } from '@/server/lab';

export async function GET(req: Request) {
  const source = LabSourceSchema.safeParse(new URL(req.url).searchParams.get('source'));
  if (!source.success) {
    return json({ error: { code: 'CONFIG', message: 'Query parameter "source" must be "real", "sim" or "dev".' } }, 400);
  }
  const { status, body } = await loadLabResults(source.data);
  const out = LabResultsResponseSchema.safeParse(body);
  if (!out.success) {
    console.error('[results] envelope failed LabResultsResponseSchema', source.data, out.error.issues.slice(0, 3));
    return json({ ...body, results: null, error: { code: 'UPSTREAM', message: 'Upstream response did not match the expected shape.' } }, 502);
  }
  return json(out.data, status);
}
