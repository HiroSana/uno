import { createApiHandler } from '../../src/server/api.ts';
import { BlobRoomStore } from '../../src/server/blob-store.ts';

export default {
  fetch(request: Request): Promise<Response> {
    return createApiHandler(new BlobRoomStore())(request);
  },
};
