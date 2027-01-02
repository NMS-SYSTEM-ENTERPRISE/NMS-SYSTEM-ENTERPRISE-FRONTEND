'use client';

import { LoadError } from '@/components/features/settings/shared/load-error';
import { useIsAdmin } from '@/hooks/settings/useIsAdmin';
import { getSnmpCatalogApi } from '@/networking/settings/monitor/snmp-catalog-apis';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CatalogForm } from './catalog-form';

/** The form for a new catalog entry, opened by its own address. Afterwards the catalog is shown. */
const CreateSNMPDeviceCatalog = () => {
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState('');
  const isAdmin = useIsAdmin();
  const router = useRouter();

  useEffect(() => {
    getSnmpCatalogApi()
      .then(({ data }) => setCatalog(data))
      .catch((error) => setLoadError(error?.detail || error?.message || 'Please try again.'));
  }, []);

  if (!isAdmin) return null; // the line above the page says why
  if (!catalog) return <LoadError text={loadError} />;

  const openCatalog = () => router.push('/settings/monitor/snmp-catalog');
  return (
    <CatalogForm
      entry={null}
      deviceTypes={catalog.device_types}
      deviceOids={catalog.device_oids}
      onSaved={openCatalog}
      onClose={openCatalog}
    />
  );
};

export default CreateSNMPDeviceCatalog;
