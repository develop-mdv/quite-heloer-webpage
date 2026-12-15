import type { MetadataRoute } from 'next';
import { absolute, availableRoutes } from '@/lib/site';
export const dynamic = 'force-static';
export default function sitemap(): MetadataRoute.Sitemap {
 return [{url:absolute()}, ...availableRoutes.map(path=>({url:absolute(path+'/')}))];
}
