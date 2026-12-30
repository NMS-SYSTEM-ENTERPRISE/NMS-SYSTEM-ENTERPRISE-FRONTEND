'use client';

import { ServerChecks } from '../monitor/server-checks';

const FileDirectorySettings = () => (
  <ServerChecks
    kinds={['file', 'directory']}
    title="File/Directory Settings"
    description="Warns when a file or directory of the NMS server is missing, too large, too old or changed. Its content is never read."
    note="Files of other servers cannot be watched: the NMS would need a login on them over SSH."
    itemType="File/Directory Monitor"
    targetLabel="Path"
    searchPlaceholder="Search paths..."
  />
);

export default FileDirectorySettings;
