import { handleCheckout, type ApiRequest, type ApiResponse } from '../../server/posHandlers.ts';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  await handleCheckout(req, res);
}
