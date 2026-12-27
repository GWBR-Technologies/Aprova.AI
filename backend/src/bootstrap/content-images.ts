import type { ContentImagePort } from '../application/ports/content-image.port.ts';
import { unconfiguredContentImages } from '../infrastructure/storage/unconfigured.content-image.adapter.ts';

export function contentImages(): ContentImagePort {
  return unconfiguredContentImages();
}
