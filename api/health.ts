import { handleHealth, type ApiRequest, type ApiResponse } from '../server/posHandlers.ts';

export default function handler(req: ApiRequest, res: ApiResponse) {
  handleHealth(req, res);
}
