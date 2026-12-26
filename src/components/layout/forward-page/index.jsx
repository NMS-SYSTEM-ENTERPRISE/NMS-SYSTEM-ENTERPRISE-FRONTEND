'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** An old address that opens another page. Not redirect(): the layout shows a page only after the role is known,
 *  and Next.js cannot redirect any more by then. */
export const ForwardPage = ({ to }) => {
  const router = useRouter();

  useEffect(() => router.replace(to), [router, to]);

  return null;
};
